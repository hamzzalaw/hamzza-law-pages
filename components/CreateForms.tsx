'use client';

// POST /api/cases and POST /api/clients. Mounted on /cases/new and /clients/new;
// each pushes the router to the record the endpoint returns. A duplicate case key
// (number + year + court + category) comes back as a conflict carrying the clashing
// case, so it renders as a card with a link to that case and an override + reason.
//
// الفورمين بيستخدموا useSmartForm: تحقق لحظي برسائل عربية بتسمّي الحقل،
// مسودة محفوظة تلقائيًا، وتحذير قبل الخروج وفيه تعديلات.

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError, errorText } from '@/lib/api';
import { DateField } from '@/components/DateField';
import { DraftNote, rules, useLeaveGuard, useSmartForm } from '@/components/smartForm';

type Ref = { courts: Array<{ id: string; name: string }>; categories: Array<{ id: string; nameAr: string }> };
type ClientOption = { id: string; fullName: string; fileNumber?: string | null };
type LawyerOption = { id: string; name: string };

const DEGREES = ['أول درجة', 'استئناف', 'نقض', 'تنفيذ'];

export function Err({ id, msg }: { id: string; msg: string | null }) {
  if (!msg) return null;
  return (
    <span id={id} className="mt-1 block text-[11.5px] font-semibold text-danger">
      {msg}
    </span>
  );
}

export function ClientCreateForm({ onDone }: { onDone?: (id: string) => void }) {
  const initial = useMemo(
    () => ({
      fullName: '',
      clientType: 'INDIVIDUAL',
      primaryPhone: '',
      secondaryPhone: '',
      email: '',
      nationalId: '',
      governorate: '',
      address: '',
      notes: '',
    }),
    []
  );

  const f = useSmartForm('client-new', initial, {
    fullName: [rules.required('الاسم بالكامل'), rules.minLen('الاسم بالكامل', 3)],
    primaryPhone: [rules.required('التليفون'), rules.phone('التليفون')],
    secondaryPhone: [rules.phone('تليفون آخر')],
    email: [rules.email('البريد')],
    nationalId: [rules.digits('الرقم القومي', 14)],
  });
  const { dialog } = useLeaveGuard(f.dirty);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    f.setSubmitted(true);
    if (!f.valid) {
      // الرسالة بتسمّي الحقول الناقصة بالاسم — «راجع الحقول المعلَّمة بالأحمر» لوحدها
      // سابت المستخدم بيدوّر على حقل مش متعلّم (عيب جولة القبول ٢٢ ديسمبر).
      setError(`راجع: ${Object.values(f.errors).join(' · ')}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string }>('/clients', {
        body: {
          fullName: f.values.fullName.trim(),
          clientType: f.values.clientType,
          primaryPhone: f.values.primaryPhone || null,
          secondaryPhone: f.values.secondaryPhone || null,
          email: f.values.email || null,
          nationalId: f.values.nationalId || null,
          governorate: f.values.governorate || null,
          address: f.values.address || null,
          notes: f.values.notes || null,
        },
      });
      f.clearDraft();
      onDone?.(res.id);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-3 md:grid-cols-3">
        <label className="block md:col-span-2">
          <span className="label">الاسم بالكامل *</span>
          <input {...f.bind('fullName')} className="input" />
          <Err id="err-fullName" msg={f.errorFor('fullName')} />
        </label>
        <label className="block">
          <span className="label">النوع</span>
          <select {...f.bind('clientType')} className="input">
            <option value="INDIVIDUAL">فرد</option>
            <option value="COMPANY">شركة</option>
            <option value="ORGANIZATION">مؤسسة</option>
          </select>
        </label>
        <label className="block">
          <span className="label">التليفون</span>
          <input {...f.bind('primaryPhone')} className="input" dir="ltr" inputMode="tel" />
          <Err id="err-primaryPhone" msg={f.errorFor('primaryPhone')} />
        </label>
        <label className="block">
          <span className="label">تليفون آخر</span>
          <input {...f.bind('secondaryPhone')} className="input" dir="ltr" inputMode="tel" />
          <Err id="err-secondaryPhone" msg={f.errorFor('secondaryPhone')} />
        </label>
        <label className="block">
          <span className="label">البريد</span>
          <input {...f.bind('email')} className="input" dir="ltr" inputMode="email" />
          <Err id="err-email" msg={f.errorFor('email')} />
        </label>
        <label className="block">
          <span className="label">الرقم القومي</span>
          <input {...f.bind('nationalId')} className="input" dir="ltr" inputMode="numeric" />
          <Err id="err-nationalId" msg={f.errorFor('nationalId')} />
        </label>
        <label className="block">
          <span className="label">المحافظة</span>
          <input {...f.bind('governorate')} className="input" />
        </label>
        <label className="block">
          <span className="label">العنوان</span>
          <input {...f.bind('address')} className="input" />
        </label>
        <label className="block md:col-span-3">
          <span className="label">ملاحظات</span>
          <textarea {...f.bind('notes')} rows={2} className="input" />
        </label>
        {error ? <div role="alert" className="md:col-span-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
        <div className="md:col-span-3">
          <DraftNote savedAt={f.savedAt} restored={f.restored} onDiscard={f.discardDraft} />
        </div>
        <button className="btn-primary md:col-span-3" type="submit" disabled={busy}>
          {busy ? 'جارٍ الحفظ…' : 'حفظ الموكل'}
        </button>
      </form>
      {dialog}
    </>
  );
}

export function CaseCreateForm() {
  const router = useRouter();
  const [ref, setRef] = useState<Ref>({ courts: [], categories: [] });
  const [clients, setClients] = useState<ClientOption[]>([]);
  // الخادم بيرفض أي قضية من غير محامي مسؤول (٤٠٠) ومش بيحط المنشئ تلقائيًا،
  // فالقايمة دي شرط للحفظ مش تحسين. لو رجعت فاضية أو فشلت، الحفظ بيتقفل بسبب.
  const [lawyers, setLawyers] = useState<LawyerOption[]>([]);
  const [lawyersErr, setLawyersErr] = useState<string | null>(null);
  const [listsErr, setListsErr] = useState<string | null>(null);
  // رسالة الخادم بتروح على الحقل نفسه، مش على البانر العام.
  const [lawyerError, setLawyerError] = useState<string | null>(null);
  const [opponents, setOpponents] = useState<string[]>(['']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ message: string; caseId?: string; internalNumber?: string; clients?: string[] } | null>(null);
  const [override, setOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  const initial = useMemo(
    () => ({
      caseNumber: '',
      caseYear: String(new Date().getFullYear()),
      categoryId: '',
      degree: '',
      courtId: '',
      courtroom: '',
      subject: '',
      claims: '',
      claimAmount: '',
      registeredAt: '',
      nextRequiredAction: '',
      notes: '',
      clientId: '',
      responsibleLawyerId: '',
    }),
    []
  );

  const f = useSmartForm('case-new', initial, {
    caseNumber: [rules.required('رقم القضية'), rules.digits('رقم القضية')],
    caseYear: [rules.required('السنة'), rules.year('السنة')],
    categoryId: [rules.required('التصنيف')],
    clientId: [rules.required('الموكل')],
    responsibleLawyerId: [rules.required('المحامي المسؤول')],
    subject: [rules.required('الموضوع'), rules.minLen('الموضوع', 3)],
    claimAmount: [rules.amount('قيمة المطالبة')],
    registeredAt: [rules.required('تاريخ القيد')],
  });
  const { dialog } = useLeaveGuard(f.dirty);

  useEffect(() => {
    // نفس قاعدة المحامين: قايمة فاضية بعد فشل طلب ≠ «مفيش محاكم/تصنيفات/موكلين».
    // من غير اللافتة دي المستخدم بيدوّر على محكمة مش موجودة ويفتكرها اتشالت.
    api<Ref>('/reference/bootstrap')
      .then((r) => setRef({ courts: r?.courts ?? [], categories: r?.categories ?? [] }))
      .catch(() => {
        setRef({ courts: [], categories: [] });
        setListsErr('تعذّر تحميل المحاكم والتصنيفات — القوايم فاضية عشان الطلب فشل، مش عشان مفيش بيانات.');
      });
    api<{ items: ClientOption[] }>('/clients')
      .then((r) => setClients(r?.items ?? []))
      .catch(() => {
        setClients([]);
        setListsErr('تعذّر تحميل قايمة الموكلين — مش هينفع تسجّل قضية بموكل دلوقتي. اقفل وجرّب تاني.');
      });
    // نفس مصدر الأجندة: /users هو اللي فيه المحامون. الفلتر على الدور والنشاط،
    // والقايمة الفاضية بتتقري كـ«مفيش محامي متاح» مش كـ«اختياري».
    // api() مش apiSafe: apiSafe بيرجّع null بدل ما يرمي، فالـcatch تحت مكانه ما بيتنفّذش
    // أبداً — والفشل كان بيتقري «قايمة محامين فاضية»، وهي جملة بتقول للمستخدم إن الخادم
    // ردّ بقايمة فاضية وهو مردّش خالص.
    api<Array<{ id: string; fullNameAr?: string; name?: string; roles?: string[]; isActive?: boolean }>>('/users?limit=500')
      .then((list) => {
        const rows = Array.isArray(list) ? list : [];
        const active = rows.filter((u) => u.isActive !== false && (u.roles ?? []).some((r) => r === 'LAWYER' || r === 'ADMIN'));
        setLawyers(active.map((u) => ({ id: u.id, name: u.fullNameAr ?? u.name ?? '' })));
        setLawyersErr(active.length === 0 ? 'الخادم رجّع قايمة محامين فاضية — من غير محامي مسؤول القضية مش هتتسجّل.' : null);
      })
      .catch((e) => {
        setLawyers([]);
        setLawyersErr(errorText(e));
      });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    f.setSubmitted(true);
    setError(null);
    setLawyerError(null);
    if (!f.valid) {
      setError(`راجع: ${Object.values(f.errors).join(' · ')}`);
      return;
    }
    setBusy(true);
    const client = clients.find((c) => c.id === f.values.clientId);
    if (!client) {
      setError('الموكل المختار مش موجود في القائمة. اختره من جديد.');
      setBusy(false);
      return;
    }
    try {
      const res = await api<{ id: string }>('/cases', {
        body: {
          overrideDuplicate: override,
          overrideReason: override ? overrideReason : null,
          caseNumber: f.values.caseNumber,
          caseYear: Number(f.values.caseYear),
          categoryId: f.values.categoryId,
          responsibleLawyerId: f.values.responsibleLawyerId,
          degree: f.values.degree || null,
          courtId: f.values.courtId || null,
          courtroom: f.values.courtroom || null,
          subject: f.values.subject,
          claims: f.values.claims || null,
          claimAmount: f.values.claimAmount || null,
          registeredAt: f.values.registeredAt || null,
          nextRequiredAction: f.values.nextRequiredAction || null,
          notes: f.values.notes || null,
          parties: [
            { clientId: client.id, name: client.fullName, role: 'CLIENT', isPrimary: true },
            ...opponents.filter((n) => n.trim()).map((name) => ({ name, role: 'OPPONENT' })),
          ],
        },
      });
      f.clearDraft();
      router.push(`/cases/view?id=${res.id}`);
    } catch (err) {
      // A duplicate case number is a decision, not an error: show the clashing
      // case and let the secretary confirm with a reason.
      if (err instanceof ApiError && err.body?.duplicateCaseId) {
        setDuplicate({
          message: err.body.message ?? 'يوجد قضية بنفس الرقم',
          caseId: err.body.duplicateCaseId,
          internalNumber: err.body.duplicateInternalNumber,
          clients: err.body.duplicateClients ?? [],
        });
        setError(null);
      } else if (err instanceof ApiError && err.status === 400 && /محامي|lawyer/i.test(String(err.body?.message ?? ''))) {
        // الخادم بيرفض المحامي المسؤول: الرسالة بتاعته تحت الحقل، مش خطأ عام.
        setLawyerError(String(err.body?.message ?? 'المحامي المسؤول غير صالح'));
      } else {
        setError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-3 md:grid-cols-3">
        <label className="block">
          <span className="label">رقم القضية *</span>
          <input {...f.bind('caseNumber')} className="input" dir="ltr" inputMode="numeric" />
          <Err id="err-caseNumber" msg={f.errorFor('caseNumber')} />
        </label>
        <label className="block">
          <span className="label">السنة *</span>
          <input {...f.bind('caseYear')} className="input" dir="ltr" inputMode="numeric" />
          <Err id="err-caseYear" msg={f.errorFor('caseYear')} />
        </label>
        <label className="block">
          <span className="label">التصنيف *</span>
          <select {...f.bind('categoryId')} className="input">
            <option value="">اختر</option>
            {ref.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.nameAr}</option>
            ))}
          </select>
          <Err id="err-categoryId" msg={f.errorFor('categoryId')} />
        </label>
        <label className="block md:col-span-2">
          <span className="label">الموضوع *</span>
          <input {...f.bind('subject')} className="input" />
          <Err id="err-subject" msg={f.errorFor('subject')} />
        </label>
        <label className="block">
          <span className="label">درجة التقاضي</span>
          <select {...f.bind('degree')} className="input">
            <option value="">—</option>
            {DEGREES.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">الموكل *</span>
          <select {...f.bind('clientId')} className="input">
            <option value="">اختر موكلًا</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>{c.fullName}</option>
            ))}
          </select>
          <Err id="err-clientId" msg={f.errorFor('clientId')} />
        </label>
        <label className="block">
          <span className="label">المحامي المسؤول *</span>
          <select
            {...f.bind('responsibleLawyerId')}
            onChange={(e) => { setLawyerError(null); f.setValues({ ...f.values, responsibleLawyerId: e.target.value }); }}
            className="input"
          >
            <option value="">اختر محاميًا</option>
            {lawyers.map((u) => (
              <option key={u.id} value={u.id}>{u.name || u.id}</option>
            ))}
          </select>
          <Err id="err-responsibleLawyerId" msg={f.errorFor('responsibleLawyerId')} />
          {lawyerError ? <span role="alert" className="mt-1 block text-[11px] font-semibold text-danger">{lawyerError}</span> : null}
          {/* الرسالة الحمرا بتظهر بعد محاولة الحفظ بس — مش على حقل لسه محدش لمسه. */}
          <span className="mt-1 block text-[11px] text-[var(--text-subtle)]">القضية من غير مسؤول = مفيش تذكيرات، فالخادم بيرفضها.</span>
        </label>
        <label className="block">
          <span className="label">المحكمة</span>
          <select {...f.bind('courtId')} className="input">
            <option value="">—</option>
            {ref.courts.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">قاعة الجلسة</span>
          <input {...f.bind('courtroom')} className="input" />
        </label>
        <label className="block">
          <span className="label">قيمة المطالبة</span>
          <input {...f.bind('claimAmount')} type="number" className="input" dir="ltr" inputMode="decimal" />
          <Err id="err-claimAmount" msg={f.errorFor('claimAmount')} />
        </label>
        <label className="block">
          <span className="label">تاريخ القيد *</span>
          <DateField value={f.values.registeredAt} onChange={(v) => f.setValues({ ...f.values, registeredAt: v })} label="تاريخ القيد" />
          <Err id="err-registeredAt" msg={f.errorFor('registeredAt')} />
        </label>
        <label className="block md:col-span-3">
          <span className="label">الطلبات</span>
          <textarea {...f.bind('claims')} rows={2} className="input" />
        </label>
        <div className="md:col-span-3">
          <span className="label">الخصوم</span>
          {opponents.map((name, i) => (
            <div key={i} className="mb-2 flex gap-2">
              <input value={name} onChange={(e) => setOpponents((o) => o.map((x, j) => (j === i ? e.target.value : x)))} className="input" placeholder="اسم الخصم" />
              <button type="button" onClick={() => setOpponents((o) => o.filter((_, j) => j !== i))} className="btn-ghost">حذف</button>
            </div>
          ))}
          <button type="button" onClick={() => setOpponents((o) => [...o, ''])} className="btn-ghost">+ خصم آخر</button>
        </div>
        <label className="block md:col-span-3">
          <span className="label">المطلوب قبل الجلسة</span>
          <input {...f.bind('nextRequiredAction')} className="input" />
        </label>
        <label className="block md:col-span-3">
          <span className="label">ملاحظات</span>
          <textarea {...f.bind('notes')} rows={2} className="input" />
        </label>
        {duplicate ? (
          <div className="md:col-span-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3 text-sm">
            <div className="font-semibold text-[var(--warning-ink)]">{duplicate.message}</div>
            <div className="mt-1 text-xs text-[var(--warning-ink)]">
              {duplicate.internalNumber ? <>رقم الملف الداخلي للقضية القائمة: {duplicate.internalNumber} — </> : null}
              {duplicate.clients && duplicate.clients.length > 0 ? <>موكلوها: {duplicate.clients.join('، ')}</> : null}
            </div>
            {duplicate.caseId ? (
              <Link href={`/cases/view?id=${duplicate.caseId}`} className="mt-2 inline-block text-xs font-semibold text-gold">افتح القضية القائمة ←</Link>
            ) : null}
            <label className="mt-3 flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
              دي قضية مختلفة — أكّد الاستمرار
            </label>
            {override ? (
              <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="input mt-2" placeholder="سبب التسجيل رغم التكرار *" />
            ) : null}
          </div>
        ) : null}
        {listsErr ? <div className="md:col-span-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">{listsErr}</div> : null}
        {lawyersErr ? <div className="md:col-span-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">{lawyersErr}</div> : null}
        {error ? <div role="alert" className="md:col-span-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
        <div className="md:col-span-3">
          <DraftNote savedAt={f.savedAt} restored={f.restored} onDiscard={f.discardDraft} />
        </div>
        <button className="btn-primary md:col-span-3" type="submit" disabled={busy || !f.values.responsibleLawyerId || (!!duplicate && override && !overrideReason.trim())}>
          {busy ? 'جارٍ الحفظ…' : duplicate && override ? 'تسجيل القضية رغم التكرار' : 'تسجيل القضية'}
        </button>
      </form>
      {dialog}
    </>
  );
}
