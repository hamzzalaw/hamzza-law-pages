'use client';

// POST /api/cases and POST /api/clients. Mounted on /cases/new and /clients/new;
// each pushes the router to the record the endpoint returns. A duplicate case key
// (number + year + court + category) comes back as a conflict carrying the clashing
// case, so it renders as a card with a link to that case and an override + reason.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError, apiSafe, errorText } from '@/lib/api';

type Ref = { courts: Array<{ id: string; name: string }>; categories: Array<{ id: string; nameAr: string }> };
type ClientOption = { id: string; fullName: string; fileNumber?: string | null };

const DEGREES = ['أول درجة', 'استئناف', 'نقض', 'تنفيذ'];

export function ClientCreateForm({ onDone }: { onDone?: (id: string) => void }) {
  const [form, setForm] = useState({ fullName: '', clientType: 'INDIVIDUAL', primaryPhone: '', secondaryPhone: '', email: '', nationalId: '', governorate: '', address: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string }>('/clients', {
        body: {
          fullName: form.fullName.trim(),
          clientType: form.clientType,
          primaryPhone: form.primaryPhone || null,
          secondaryPhone: form.secondaryPhone || null,
          email: form.email || null,
          nationalId: form.nationalId || null,
          governorate: form.governorate || null,
          address: form.address || null,
          notes: form.notes || null,
        },
      });
      onDone?.(res.id);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-3">
      <label className="block md:col-span-2"><span className="label">الاسم بالكامل *</span>
        <input value={form.fullName} onChange={set('fullName')} required className="input" />
      </label>
      <label className="block"><span className="label">النوع</span>
        <select value={form.clientType} onChange={set('clientType')} className="input">
          <option value="INDIVIDUAL">فرد</option>
          <option value="COMPANY">شركة</option>
        </select>
      </label>
      <label className="block"><span className="label">التليفون</span><input value={form.primaryPhone} onChange={set('primaryPhone')} className="input" dir="ltr" /></label>
      <label className="block"><span className="label">تليفون آخر</span><input value={form.secondaryPhone} onChange={set('secondaryPhone')} className="input" dir="ltr" /></label>
      <label className="block"><span className="label">البريد</span><input value={form.email} onChange={set('email')} className="input" dir="ltr" /></label>
      <label className="block"><span className="label">الرقم القومي</span><input value={form.nationalId} onChange={set('nationalId')} className="input" dir="ltr" /></label>
      <label className="block"><span className="label">المحافظة</span><input value={form.governorate} onChange={set('governorate')} className="input" /></label>
      <label className="block"><span className="label">العنوان</span><input value={form.address} onChange={set('address')} className="input" /></label>
      <label className="block md:col-span-3"><span className="label">ملاحظات</span><textarea value={form.notes} onChange={set('notes')} rows={2} className="input" /></label>
      {error ? <div className="md:col-span-3 rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">{error}</div> : null}
      <button className="btn-primary md:col-span-3" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ الموكل'}</button>
    </form>
  );
}

export function CaseCreateForm() {
  const router = useRouter();
  const [ref, setRef] = useState<Ref>({ courts: [], categories: [] });
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [opponents, setOpponents] = useState<string[]>(['']);
  const [form, setForm] = useState({ caseNumber: '', caseYear: String(new Date().getFullYear()), categoryId: '', degree: '', courtId: '', courtroom: '', subject: '', claims: '', claimAmount: '', registeredAt: '', nextRequiredAction: '', notes: '' });
  const [clientId, setClientId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ message: string; caseId?: string; internalNumber?: string; clients?: string[] } | null>(null);
  const [override, setOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  useEffect(() => {
    apiSafe<Ref>('/reference/bootstrap').then((r) => setRef({ courts: r?.courts ?? [], categories: r?.categories ?? [] }));
    apiSafe<{ items: ClientOption[] }>('/clients').then((r) => setClients(r?.items ?? []));
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const client = clients.find((c) => c.id === clientId);
    if (!client) {
      setError('لازم تختار موكل');
      setBusy(false);
      return;
    }
    try {
      const res = await api<{ id: string }>('/cases', {
        body: {
          overrideDuplicate: override,
          overrideReason: override ? overrideReason : null,
          caseNumber: form.caseNumber,
          caseYear: Number(form.caseYear),
          categoryId: form.categoryId,
          degree: form.degree || null,
          courtId: form.courtId || null,
          courtroom: form.courtroom || null,
          subject: form.subject,
          claims: form.claims || null,
          claimAmount: form.claimAmount || null,
          registeredAt: form.registeredAt || null,
          nextRequiredAction: form.nextRequiredAction || null,
          notes: form.notes || null,
          parties: [
            { clientId: client.id, name: client.fullName, role: 'CLIENT', isPrimary: true },
            ...opponents.filter((n) => n.trim()).map((name) => ({ name, role: 'OPPONENT' })),
          ],
        },
      });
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
      } else {
        setError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-3">
      <label className="block"><span className="label">رقم القضية *</span><input value={form.caseNumber} onChange={set('caseNumber')} required className="input" dir="ltr" /></label>
      <label className="block"><span className="label">السنة *</span><input value={form.caseYear} onChange={set('caseYear')} required className="input" dir="ltr" /></label>
      <label className="block"><span className="label">التصنيف *</span>
        <select value={form.categoryId} onChange={set('categoryId')} required className="input">
          <option value="">اختر</option>
          {ref.categories.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
        </select>
      </label>
      <label className="block md:col-span-2"><span className="label">الموضوع *</span><input value={form.subject} onChange={set('subject')} required className="input" /></label>
      <label className="block"><span className="label">درجة التقاضي</span>
        <select value={form.degree} onChange={set('degree')} className="input">
          <option value="">—</option>
          {DEGREES.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </label>
      <label className="block"><span className="label">الموكل *</span>
        <select value={clientId} onChange={(e) => setClientId(e.target.value)} required className="input">
          <option value="">اختر موكلًا</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
        </select>
      </label>
      <label className="block"><span className="label">المحكمة</span>
        <select value={form.courtId} onChange={set('courtId')} className="input">
          <option value="">—</option>
          {ref.courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="block"><span className="label">قاعة الجلسة</span><input value={form.courtroom} onChange={set('courtroom')} className="input" /></label>
      <label className="block"><span className="label">قيمة المطالبة</span><input value={form.claimAmount} onChange={set('claimAmount')} type="number" className="input" dir="ltr" /></label>
      <label className="block"><span className="label">تاريخ القيد *</span><input value={form.registeredAt} onChange={set('registeredAt')} type="date" required className="input" dir="ltr" /></label>
      <label className="block md:col-span-3"><span className="label">الطلبات</span><textarea value={form.claims} onChange={set('claims')} rows={2} className="input" /></label>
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
      <label className="block md:col-span-3"><span className="label">المطلوب قبل الجلسة</span><input value={form.nextRequiredAction} onChange={set('nextRequiredAction')} className="input" /></label>
      <label className="block md:col-span-3"><span className="label">ملاحظات</span><textarea value={form.notes} onChange={set('notes')} rows={2} className="input" /></label>
      {duplicate ? (
        <div className="md:col-span-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <div className="font-semibold text-amber-900">{duplicate.message}</div>
          <div className="mt-1 text-xs text-amber-800">
            {duplicate.internalNumber ? <>رقم الملف الداخلي للقضية القائمة: {duplicate.internalNumber} · </> : null}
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
      {error ? <div className="md:col-span-3 rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">{error}</div> : null}
      <button className="btn-primary md:col-span-3" type="submit" disabled={busy || (!!duplicate && override && !overrideReason.trim())}>
        {busy ? 'جارٍ الحفظ…' : duplicate && override ? 'تسجيل القضية رغم التكرار' : 'تسجيل القضية'}
      </button>
    </form>
  );
}
