'use client';

import { useEffect, useState } from 'react';
import { api, apiSafe, errorText } from '@/lib/api';
import { money, PAY_METHOD } from '@/lib/format';
import { DateField } from '@/components/DateField';

type CaseOption = { id: string; caseNumber: string; caseYear: number; subject?: string | null };

export function FeeCreateForm({ onDone }: { onDone?: () => void }) {
  const [kind, setKind] = useState('FEE');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [caseId, setCaseId] = useState('');
  const [cases, setCases] = useState<CaseOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiSafe<{ items: CaseOption[] }>('/cases').then((res) => setCases(res?.items ?? []));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/fees', { body: { kind, title: title.trim(), amount: Number(amount), dueDate: dueDate || null, caseId: caseId || null } });
      setTitle('');
      setAmount('');
      setDueDate('');
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onInvalid={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.('املأ الحقل ده بالشكل الصحيح'); }} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} onSubmit={submit} className="grid gap-2 md:grid-cols-6">
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        النوع
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="input mt-1">
          <option value="FEE">أتعاب</option>
          <option value="EXPENSE">مصروف</option>
        </select>
      </label>
      <label className="block text-xs font-semibold text-[var(--text-muted)] md:col-span-2">
        البيان
        <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="وصف البند" />
      </label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        المبلغ
        <input className="input mt-1" value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min="1" step="0.01" required placeholder="0" dir="ltr" />
      </label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        تاريخ الاستحقاق
        <div className="mt-1"><DateField value={dueDate} onChange={setDueDate} placeholder="اختر التاريخ" /></div>
      </label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        القضية
        <select value={caseId} onChange={(e) => setCaseId(e.target.value)} className="input mt-1">
        <option value="">بدون قضية</option>
        {cases.map((c) => (
          <option key={c.id} value={c.id}>{c.caseNumber}/{c.caseYear}</option>
        ))}
      </select>
      </label>
      <button className="btn-primary md:col-span-2" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'إضافة بند'}</button>
      {error ? <div className="md:col-span-6 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
    </form>
  );
}

export function PaymentForm({ feeId, remaining, onDone }: { feeId: string; remaining?: number; onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ receiptNo?: string; feeStatus?: string }>(`/fees/${feeId}/payments`, {
        body: { amount: Number(amount), method },
      });
      setReceipt(res?.receiptNo ?? null);
      setAmount('');
      setOpen(false);
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (receipt) {
    return <div className="text-xs font-semibold text-ok">تم تسجيل الدفعة — إيصال {receipt}</div>;
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-gold">
        تسجيل دفعة
      </button>
    );
  }

  return (
    <form onInvalid={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.('املأ الحقل ده بالشكل الصحيح'); }} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        المبلغ
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          type="number"
          min="1"
          step="0.01"
          required
          placeholder={remaining ? `حتى ${money(remaining)}` : 'المبلغ'}
          className="input mt-1 !w-28"
          dir="ltr"
        />
      </label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        طريقة الدفع
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="input mt-1 !w-24">
          {Object.entries(PAY_METHOD).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
      <button className="btn-primary !px-3 !py-1 text-xs" type="submit" disabled={busy}>{busy ? '…' : 'حفظ'}</button>
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </form>
  );
}
