'use client';

// Editing a case that is already saved. The API takes a PATCH with the same field
// names the create form posts, ignores unknown keys, and answers «مفيش بيانات تتعدّل»
// when nothing it knows about was sent — so the form diffs first, sends only what
// changed, then reads the case back and reports what actually landed instead of
// assuming the save did what it was asked.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/components/auth';
import { can } from '@/lib/permissions';
import { useLeaveGuard } from '@/components/smartForm';
import { DateField } from '@/components/DateField';
import { Spinner } from '@/components/ui';

type Ref = { courts: Array<{ id: string; name: string }>; categories: Array<{ id: string; nameAr: string }> };

type PartyRow = {
  id?: string;
  clientId?: string | null;
  name: string;
  role: 'CLIENT' | 'OPPONENT';
  legalCapacity?: string | null;
  isPrimary?: boolean;
};

type CaseRow = {
  id: string;
  parties?: PartyRow[];
  internalNumber?: string | null;
  caseNumber?: string | number | null;
  caseYear?: number | null;
  categoryId?: string | null;
  degree?: string | null;
  courtId?: string | null;
  courtBuilding?: string | null;
  courtAddress?: string | null;
  courtMapUrl?: string | null;
  courtroom?: string | null;
  subject?: string | null;
  claims?: string | null;
  claimAmount?: string | number | null;
  registeredAt?: string | null;
  latestAction?: string | null;
  nextRequiredAction?: string | null;
  notes?: string | null;
  status?: string | null;
  statusLabel?: string | null;
  responsibleLawyerId?: string | null;
  responsibleLawyerName?: string | null;
  clientName?: string | null;
  courtName?: string | null;
  archivedAt?: string | null;
};

const DEGREES = ['أول درجة', 'استئناف', 'نقض', 'تنفيذ'];

const FIELDS: Array<{ key: keyof Form; label: string }> = [
  { key: 'caseNumber', label: 'رقم القضية' },
  { key: 'caseYear', label: 'السنة' },
  { key: 'categoryId', label: 'التصنيف' },
  { key: 'degree', label: 'درجة التقاضي' },
  { key: 'courtId', label: 'المحكمة' },
  { key: 'responsibleLawyerId', label: 'المحامي المسؤول' },
  { key: 'courtBuilding', label: 'المبنى' },
  { key: 'courtAddress', label: 'عنوان المحكمة' },
  { key: 'courtMapUrl', label: 'رابط موقع المحكمة' },
  { key: 'courtroom', label: 'قاعة الجلسة' },
  { key: 'subject', label: 'الموضوع' },
  { key: 'claims', label: 'الطلبات' },
  { key: 'claimAmount', label: 'قيمة المطالبة' },
  { key: 'registeredAt', label: 'تاريخ القيد' },
  { key: 'latestAction', label: 'آخر إجراء' },
  { key: 'nextRequiredAction', label: 'المطلوب قبل الجلسة' },
  { key: 'notes', label: 'ملاحظات' },
];

type Form = {
  caseNumber: string;
  caseYear: string;
  categoryId: string;
  degree: string;
  courtId: string;
  responsibleLawyerId: string;
  courtBuilding: string;
  courtAddress: string;
  courtMapUrl: string;
  courtroom: string;
  subject: string;
  claims: string;
  claimAmount: string;
  registeredAt: string;
  latestAction: string;
  nextRequiredAction: string;
  notes: string;
};

function toForm(c: CaseRow): Form {
  return {
    caseNumber: c.caseNumber === null || c.caseNumber === undefined ? '' : String(c.caseNumber),
    caseYear: c.caseYear ? String(c.caseYear) : '',
    categoryId: c.categoryId ?? '',
    degree: c.degree ?? '',
    courtId: c.courtId ?? '',
    responsibleLawyerId: c.responsibleLawyerId ?? '',
    courtBuilding: c.courtBuilding ?? '',
    courtAddress: c.courtAddress ?? '',
    courtMapUrl: c.courtMapUrl ?? '',
    courtroom: c.courtroom ?? '',
    subject: c.subject ?? '',
    claims: c.claims ?? '',
    claimAmount: c.claimAmount === null || c.claimAmount === undefined ? '' : String(c.claimAmount),
    registeredAt: (c.registeredAt ?? '').slice(0, 10),
    latestAction: c.latestAction ?? '',
    nextRequiredAction: c.nextRequiredAction ?? '',
    notes: c.notes ?? '',
  };
}

export function CaseEditForm({ caseId }: { caseId: string }) {
  const [original, setOriginal] = useState<CaseRow | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [ref, setRef] = useState<Ref>({ courts: [], categories: [] });
  const [lawyers, setLawyers] = useState<Array<{ id: string; name: string }>>([]);
  // أطراف القضية بتتبعت للمخزن كمجموعة كاملة (مش دمج)، فبنعدّلها هنا في نفس الفورم
  // وبنبعت المجموعة كلها في حفظ واحد — مفيش حفظ تاني ولا نسخة قديمة.
  const [clientId, setClientId] = useState('');
  const [opponents, setOpponents] = useState<string[]>([]);
  const [clients, setClients] = useState<Array<{ id: string; fullName: string }>>([]);
  const [clientsFailed, setClientsFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [refsFailed, setRefsFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // الحقول الناقصة بالاسم، عشان الرسالة تسمّيها بدل «راجع الحقول».
  const [missing, setMissing] = useState<string[]>([]);
  // التعديل محروس بـcase:update على الخادم — بنقفل الزرار بنفس المفتاح بدل ما نسيبه ياخد ٤٠٣.
  const { me } = useAuth();
  const canEdit = can(me?.permissions, 'case:update');
  // خروج وفيه تعديلات مش محفوظة = شغل بيضيع بصمت. نفس حارس فورم الإنشاء.
  const clientId0 = original?.parties?.find((p) => p.role === 'CLIENT' && p.clientId)?.clientId ?? '';
  const opponents0 = (original?.parties ?? []).filter((p) => p.role === 'OPPONENT').map((p) => p.name ?? '');
  const partiesDirty =
    !!original &&
    (clientId !== clientId0 || JSON.stringify(opponents.map((n) => n.trim()).filter(Boolean)) !== JSON.stringify(opponents0));
  const dirty = !!form && !!original && (JSON.stringify(form) !== JSON.stringify(toForm(original)) || partiesDirty);
  const { dialog } = useLeaveGuard(dirty);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api<{ case?: CaseRow }>(`/cases/${caseId}`);
        const row = res.case ?? (res as unknown as CaseRow);
        if (!alive) return;
        setOriginal(row);
        setForm(toForm(row));
        const ps = row.parties ?? [];
        setClientId(ps.find((p) => p.role === 'CLIENT' && p.clientId)?.clientId ?? '');
        setOpponents(ps.filter((p) => p.role === 'OPPONENT').map((p) => p.name ?? ''));
      } catch (e) {
        if (alive) setError(errorText(e));
      }
      // فشل التحميل هنا بيخلي قوايم المحاكم/المحامين فاضية، والمستخدم يفتكر
      // إن المكتب مالوش محاكم أو إن مفيش محامين — بنقولها صريحة بدل الفراغ.
      let failed = false;
      const r = await api<Ref>('/reference/bootstrap').catch(() => {
        failed = true;
        return null as Ref | null;
      });
      if (alive) setRef({ courts: r?.courts ?? [], categories: r?.categories ?? [] });
      const users = await api<Array<{ id: string; fullNameAr?: string; name?: string; roles?: string[]; isActive?: boolean }>>('/users?limit=500').catch(() => {
        failed = true;
        return null;
      });
      const cls = await api<unknown>('/clients').catch(() => {
        failed = true;
        return null;
      });
      if (alive) {
        setClientsFailed(!Array.isArray(cls));
        const rows = Array.isArray(cls) ? (cls as Array<{ id: string; fullName: string }>) : [];
        setClients(rows.map((c) => ({ id: c.id, fullName: c.fullName })));
      }
      if (alive) setRefsFailed(failed);
      if (alive) {
        const rows = Array.isArray(users) ? users : [];
        setLawyers(
          rows
            .filter((u) => u.isActive !== false && (u.roles ?? []).some((x) => x === 'LAWYER' || x === 'ADMIN'))
            .map((u) => ({ id: u.id, name: u.fullNameAr ?? u.name ?? '' }))
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [caseId]);

  if (error && !form) return <div className="card card-pad text-sm text-danger">{error}</div>;
  if (!form || !original) return <div className="card"><Spinner /></div>;

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <Link href={`/cases/view/?id=${encodeURIComponent(caseId)}`} className="btn-ghost">
          ← رجوع للقضية
        </Link>
        <div className="card card-pad text-sm text-[var(--text)]">
          حسابك مش عليه صلاحية <span dir="ltr" className="font-semibold">case:update</span>، فمش هينفع تحفظ تعديل على
          القضية. البيانات زي ما هي على صفحة القضية.
        </div>
      </div>
    );
  }

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  function changedFields(): Array<keyof Form> {
    const base = toForm(original!);
    return (Object.keys(base) as Array<keyof Form>).filter((k) => base[k] !== form![k]);
  }

  // الحقول الإلزامية: اللي الخادم بيرفض من غيرها (رقم القضية · السنة · الموضوع · تاريخ القيد)
  // واللي الشاشة بتشترطها (التصنيف · المحامي المسؤول).
  const REQUIRED: Array<keyof Form> = ['caseNumber', 'caseYear', 'categoryId', 'subject', 'responsibleLawyerId', 'registeredAt'];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFlash(null);
    const empty = REQUIRED.filter((k) => !String(form?.[k] ?? '').trim());
    setMissing(empty.map(String));
    if (empty.length > 0) {
      setError(`مطلوب: ${empty.map((k) => FIELDS.find((f) => f.key === k)?.label ?? String(k)).join(' · ')}`);
      return;
    }
    const changed = changedFields();
    if (changed.length === 0 && !partiesDirty) {
      setFlash('مفيش تغييرات تحفظها.');
      return;
    }
    // الخادم بيرفض ٤٠٠ لو مفيش طرف CLIENT مربوط بـclientId — بنمنع الحفظ قبل ما نروح.
    if (partiesDirty && !clientId) {
      setError('لازم تختار الموكل من القايمة — القضية مش بتتحفظ من غير موكل مربوط.');
      return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = {};
      for (const k of changed) {
        const v = form![k];
        if (k === 'caseYear') body[k] = v ? Number(v) : null;
        else if (k === 'claimAmount') body[k] = v === '' ? null : v;
        else body[k] = v === '' ? null : v;
      }
      if (partiesDirty) {
        const chosen = clients.find((c) => c.id === clientId);
        body.parties = [
          { clientId, name: chosen?.fullName ?? '', role: 'CLIENT', isPrimary: true },
          ...opponents
            .map((n) => n.trim())
            .filter(Boolean)
            .map((name) => ({ name, role: 'OPPONENT' })),
        ];
      }
      await api(`/cases/${caseId}`, { method: 'PATCH', body });
      // Read it back: the server decides what it accepted, and the screen reports
      // that rather than the request it sent.
      const after = await api<{ case?: CaseRow }>(`/cases/${caseId}`);
      const row = after.case ?? (after as unknown as CaseRow);
      const landed = (Object.keys(toForm(original!)) as Array<keyof Form>).filter((k) => toForm(original!)[k] !== toForm(row)[k]);
      setOriginal(row);
      setForm(toForm(row));
      if (landed.length === 0) {
        setError('الطلب راح للخادم بس مفيش حقل اتغيّر — راجع الصلاحيات أو القيم.');
      } else {
        setFlash(`اتحفظ: ${landed.map((k) => FIELDS.find((f) => f.key === k)?.label ?? k).join('، ')}.`);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const changed = changedFields();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">تعديل القضية</h1>
          <p className="muted">
            قضية {original.caseNumber}/{original.caseYear}
            {original.clientName ? ` — ${original.clientName}` : ''}
            {original.internalNumber ? ` — ملف ${original.internalNumber}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/cases/view/?id=${encodeURIComponent(caseId)}`} className="btn-ghost">
            رجوع للقضية
          </Link>
          <button type="submit" form="case-edit" className="btn-gold" disabled={busy || (changed.length === 0 && !partiesDirty)}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}
          </button>
        </div>
      </div>

      {original.archivedAt ? (
        <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3 text-sm text-[var(--warning-ink)]">
          القضية دي في الأرشيف. التعديل مسموح، بس لازم ترجعها من «المحذوفة» لو عايز تشتغل عليها تاني.
        </div>
      ) : null}
      {refsFailed ? (
        <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3 text-sm text-[var(--warning-ink)]">
          تعذّر تحميل المحاكم أو المحامين — القوايم ناقصة عشان الطلب فشل، مش عشان مفيش بيانات. القيم الحالية للقضية محفوظة زي ما هي.
        </div>
      ) : null}
      {error ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}
      {flash ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">{flash}</div> : null}

      {/* noValidate: رسائل المتصفح الأصلية مش بتسمّي الحقل، و«تاريخ القيد» بينزل تحت الشاشة
          فالمستخدم كان بيتوقف على حقل مش متعلّم. الفحص بقى في submit وبيسمّي كل ناقص. */}
      <form id="case-edit" onSubmit={submit} noValidate className="card card-pad grid gap-3 md:grid-cols-3">
        <label className="block">
          <span className="label">رقم القضية *</span>
          <input value={form.caseNumber} onChange={set('caseNumber')} required className="input" dir="ltr" />
        </label>
        <label className="block">
          <span className="label">السنة *</span>
          <input value={form.caseYear} onChange={set('caseYear')} required className="input" dir="ltr" />
        </label>
        <label className="block">
          <span className="label">التصنيف *</span>
          <select value={form.categoryId} onChange={set('categoryId')} required className="input">
            <option value="">اختر</option>
            {ref.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameAr}
              </option>
            ))}
          </select>
        </label>
        <label className="block md:col-span-2">
          <span className="label">الموضوع *</span>
          <input value={form.subject} onChange={set('subject')} required className="input" />
        </label>
        <label className="block">
          <span className="label">درجة التقاضي</span>
          <select value={form.degree} onChange={set('degree')} className="input">
            <option value="">—</option>
            {DEGREES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <label className="block md:col-span-2">
          <span className="label">المحكمة</span>
          <select value={form.courtId} onChange={set('courtId')} className="input">
            <option value="">—</option>
            {ref.courts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">المحامي المسؤول *</span>
          <select value={form.responsibleLawyerId} onChange={set('responsibleLawyerId')} required className="input">
            <option value="">اختر محاميًا</option>
            {/* المسؤول الحالي بيتعرض حتى لو مش في القايمة، عشان التعديل ميمسحوش بالغلط. */}
            {original.responsibleLawyerId && !lawyers.some((l) => l.id === original.responsibleLawyerId) ? (
              <option value={original.responsibleLawyerId}>{original.responsibleLawyerName ?? original.responsibleLawyerId}</option>
            ) : null}
            {lawyers.map((u) => (
              <option key={u.id} value={u.id}>{u.name || u.id}</option>
            ))}
          </select>
          {!original.responsibleLawyerId ? (
            <span className="mt-1 block text-[11px] text-[var(--warning-ink)]">القضية دي مسجّلة بلا محامي مسؤول — اختار واحد قبل أي حفظ.</span>
          ) : null}
        </label>
        <label className="block">
          <span className="label">المبنى</span>
          <input value={form.courtBuilding} onChange={set('courtBuilding')} className="input" />
          <span className="mt-1 block text-[11px] text-[var(--text-subtle)]">بيظهر في صفحة القضية — مكانش ليه أي شاشة تعديل.</span>
        </label>
        <label className="block">
          <span className="label">قاعة الجلسة</span>
          <input value={form.courtroom} onChange={set('courtroom')} className="input" />
        </label>
        <label className="block md:col-span-2">
          <span className="label">عنوان المحكمة</span>
          <input value={form.courtAddress} onChange={set('courtAddress')} className="input" />
          <span className="mt-1 block text-[11px] text-[var(--text-subtle)]">بيظهر في بيانات المحكمة في صفحة القضية.</span>
        </label>
        <label className="block md:col-span-3">
          <span className="label">رابط موقع المحكمة</span>
          <input value={form.courtMapUrl} onChange={set('courtMapUrl')} className="input" dir="ltr" inputMode="url" placeholder="https://maps.google.com/…" />
        </label>
        <label className="block">
          <span className="label">قيمة المطالبة</span>
          <input value={form.claimAmount} onChange={set('claimAmount')} type="number" className="input" dir="ltr" />
        </label>
        <label className="block md:col-span-2">
          <span className="label">تاريخ القيد *</span>
          <DateField
            value={form.registeredAt}
            onChange={(v) => setForm((f) => (f ? { ...f, registeredAt: v } : f))}
            label="تاريخ القيد"
            required
          />
          {missing.includes('registeredAt') ? (
            <span className="mt-1 block text-[11.5px] font-semibold text-danger">تاريخ القيد مطلوب.</span>
          ) : null}
        </label>
        <label className="block md:col-span-3">
          <span className="label">الطلبات</span>
          <textarea value={form.claims} onChange={set('claims')} rows={2} className="input" />
        </label>
        <label className="block md:col-span-3">
          <span className="label">آخر إجراء</span>
          <input value={form.latestAction} onChange={set('latestAction')} className="input" />
          <span className="mt-1 block text-[11px] text-[var(--text-subtle)]">
            اللي حصل في القضية آخر مرة — بيتقبل في PATCH /api/cases/:id ومكانش ليه أي شاشة تعديل.
          </span>
        </label>
        <label className="block md:col-span-3">
          <span className="label">المطلوب قبل الجلسة</span>
          <input value={form.nextRequiredAction} onChange={set('nextRequiredAction')} className="input" />
        </label>
        <label className="block md:col-span-3">
          <span className="label">ملاحظات</span>
          <textarea value={form.notes} onChange={set('notes')} rows={2} className="input" />
        </label>

        <div className="md:col-span-3 rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="label mb-0">أطراف القضية</span>
            <span className="text-[11px] text-[var(--text-subtle)]">بتتحفظ مع باقي التعديلات في حفظ واحد</span>
          </div>
          <label className="block">
            <span className="text-xs text-[var(--text-subtle)]">الموكل *</span>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="input">
              <option value="">— اختر الموكل —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
              {/* الموكل الحالي مش في القايمة (قايمة فشلت أو الموكل مش نشط): بنعرضه زي ما هو
                  عشان مايتغيّرش غصب عن المكتب. */}
              {clientId && !clients.some((c) => c.id === clientId) ? <option value={clientId}>الموكل الحالي</option> : null}
            </select>
            {clientsFailed ? (
              <span className="mt-1 block text-[11px] font-semibold text-[var(--warning-ink)]">
                تعذّر تحميل قايمة الموكلين — القايمة ناقصة عشان الطلب فشل، مش عشان مفيش موكلين.
              </span>
            ) : null}
          </label>
          <div className="mt-3">
            <span className="text-xs text-[var(--text-subtle)]">الخصوم</span>
            {opponents.length === 0 ? <p className="muted mt-1 text-xs">مفيش خصوم مسجلين.</p> : null}
            {opponents.map((name, i) => (
              <div key={i} className="mt-1 flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setOpponents((o) => o.map((x, j) => (j === i ? e.target.value : x)))}
                  className="input"
                  placeholder="اسم الخصم"
                />
                <button type="button" className="btn-ghost" onClick={() => setOpponents((o) => o.filter((_, j) => j !== i))}>
                  حذف
                </button>
              </div>
            ))}
            <button type="button" className="btn-ghost mt-2" onClick={() => setOpponents((o) => [...o, ''])}>
              إضافة خصم
            </button>
          </div>
        </div>
        {changed.length > 0 ? (
          <div className="md:col-span-3 rounded-lg border border-[color-mix(in_srgb,var(--brand-navy)_15%,transparent)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]">
            هيتغير: {[...changed.map((k) => FIELDS.find((f) => f.key === k)?.label ?? k), ...(partiesDirty ? ['أطراف القضية'] : [])].join('، ')}
          </div>
        ) : null}
      </form>
      {dialog}
    </div>
  );
}
