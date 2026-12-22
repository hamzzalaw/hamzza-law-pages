'use client';

import { DateField } from '@/components/DateField';
import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { onInvalidName } from '@/lib/required-field';
import { STATUS_LABEL } from '@/lib/format';

const KNOWN = Object.keys(STATUS_LABEL).filter((k) => k !== 'ARCHIVED');
// كود مش في القاموس كان بيخلي السيلكت يقع على أول خيار («جديدة») — حالة غلط
// معروضة على قضية. بنضيف الكود زي ما هو عشان يبان مش يتخفى.
const statusLabel = (k: string) => STATUS_LABEL[k] ?? `كود غير معروف: ${k}`;

export function StatusForm({ caseId, current, onDone }: { caseId: string; current: string; onDone?: () => void }) {
  const [status, setStatus] = useState(current);
  const [reason, setReason] = useState('');
  // A34: الحالة «محجوزة للحكم» من غير موعد نطق مش معلومة — الخادم بيرفضها،
  // فالفورم بيطلب التاريخ قبل ما يبعت. A35: الوقف بسبب وشرط تعجيل.
  const [pronouncementDate, setPronouncementDate] = useState('');
  const [suspensionReason, setSuspensionReason] = useState('');
  const [suspendedUntil, setSuspendedUntil] = useState('');
  const [resumeCondition, setResumeCondition] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const body: Record<string, unknown> = { status, reason: reason || null };
      if (status === 'RESERVED_FOR_JUDGMENT') body.pronouncementDate = pronouncementDate;
      if (status === 'SUSPENDED') {
        body.suspensionReason = suspensionReason;
        body.suspendedUntil = suspendedUntil || null;
        body.resumeCondition = resumeCondition || null;
      }
      await api(`/cases/${caseId}/status`, { body });
      setOk(`تم تحديث الحالة إلى «${statusLabel(status)}»`);
      setReason('');
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} onInvalid={onInvalidName(setError)} className="space-y-2">
      <select value={status} onChange={(e) => setStatus(e.target.value)} className="input">
        {(KNOWN.includes(current) ? KNOWN : [current, ...KNOWN]).map((k) => (
          <option key={k} value={k}>
            {statusLabel(k)}
          </option>
        ))}
      </select>
      {status === 'RESERVED_FOR_JUDGMENT' ? (
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          موعد النطق (إلزامي مع «محجوزة للحكم»)
          <DateField className="mt-1" value={pronouncementDate} onChange={setPronouncementDate} label="موعد النطق" required />
        </label>
      ) : null}
      {status === 'SUSPENDED' ? (
        <>
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            سبب الوقف (إلزامي)
            <input value={suspensionReason} onChange={(e) => setSuspensionReason(e.target.value)} className="input mt-1" required />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            وقف حتى (اختياري — سيبه فاضي لو الوقف مفتوح)
            <DateField className="mt-1" value={suspendedUntil} onChange={setSuspendedUntil} label="وقف حتى" />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            شرط التعجيل — المحامي بيستنى إيه؟
            <input value={resumeCondition} onChange={(e) => setResumeCondition(e.target.value)} className="input mt-1" placeholder="مثال: إعلان نتيجة الطعن" />
          </label>
        </>
      ) : null}
      <input value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="سبب التغيير (اختياري)" />
      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-danger">{error}</div> : null}
      {ok ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-xs text-ok">{ok}</div> : null}
      <button
        className="btn-primary w-full"
        type="submit"
        disabled={busy || (status === 'RESERVED_FOR_JUDGMENT' && !pronouncementDate) || (status === 'SUSPENDED' && !suspensionReason)}
      >
        {busy ? 'جارٍ الحفظ…' : 'حفظ الحالة'}
      </button>
    </form>
  );
}
