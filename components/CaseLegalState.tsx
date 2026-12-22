'use client';

// A34/A35 — الحجز للحكم والوقف. الحقول بتيجي في GET /cases/:id، فمفيش نداء زيادة.
// موعد النطق لازم يبان، ومد الأجل بيعرض الأصلي والممتد والسبب مع بعض (مش يستبدل
// الأصل)، والوقف المفتوح بيقول «مفتوح» مش «—».
import { DateField } from '@/components/DateField';
import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';

export type LegalState = {
  status: string;
  reservedForJudgmentAt?: string | null;
  pronouncementDate?: string | null;
  pronouncementExtendedTo?: string | null;
  pronouncementExtensionReason?: string | null;
  suspendedAt?: string | null;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  resumeCondition?: string | null;
};

export function CaseLegalState({ caseId, data, onDone }: { caseId: string; data: LegalState; onDone?: () => void }) {
  const [extending, setExtending] = useState(false);
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reserved = data.status === 'RESERVED_FOR_JUDGMENT' || !!data.pronouncementDate;
  const suspended = data.status === 'SUSPENDED' || !!data.suspensionReason;

  if (!reserved && !suspended) return null;

  return (
    <div className="card card-pad space-y-3">
      <h2 className="h-title">الحجز والوقف</h2>

      {reserved ? (
        <div className="space-y-2 rounded-lg border border-[var(--border)] px-3 py-2">
          <p className="text-sm font-semibold text-[var(--text)]">
            محجوزة للحكم{data.reservedForJudgmentAt ? ` من ${d(data.reservedForJudgmentAt)}` : ''}
          </p>
          <div className="grid gap-1 text-[12.5px] text-[var(--text-muted)] sm:grid-cols-2">
            <div>موعد النطق: <span className="font-semibold text-[var(--text)]">{data.pronouncementDate ? d(data.pronouncementDate) : '—'}</span></div>
            {data.pronouncementExtendedTo ? (
              <div>ممتد إلى: <span className="font-semibold text-[var(--warning-ink)]">{d(data.pronouncementExtendedTo)}</span></div>
            ) : null}
          </div>
          {data.pronouncementExtendedTo ? (
            <p className="text-[11.5px] text-[var(--text-subtle)]">
              الموعد الأصلي {data.pronouncementDate ? d(data.pronouncementDate) : '—'} — اتمد لـ{d(data.pronouncementExtendedTo)}
              {data.pronouncementExtensionReason ? ` — السبب: ${data.pronouncementExtensionReason}` : ''}
            </p>
          ) : null}

          {extending ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[11.5px] font-semibold text-[var(--text-muted)]">
                مد الأجل إلى
                <DateField className="mt-1" value={to} onChange={setTo} label="مد الأجل إلى" />
              </label>
              <label className="text-[11.5px] font-semibold text-[var(--text-muted)]">
                السبب (إلزامي)
                <input value={reason} onChange={(e) => setReason(e.target.value)} className="input mt-1" />
              </label>
              <button
                type="button"
                className="btn-primary"
                disabled={!to || !reason || busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await api(`/cases/${caseId}/pronouncement/extend`, { body: { to, reason } });
                    setExtending(false);
                    setTo('');
                    setReason('');
                    onDone?.();
                  } catch (e) {
                    setError(errorText(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'جارٍ المد…' : 'مد الأجل'}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setExtending(false)}>إلغاء</button>
            </div>
          ) : (
            <button type="button" className="text-[11.5px] font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => setExtending(true)}>
              مد أجل النطق
            </button>
          )}
          {error ? <p role="alert" className="text-[11.5px] text-danger">{error}</p> : null}
        </div>
      ) : null}

      {suspended ? (
        <div className="space-y-1 rounded-lg border border-[var(--border)] px-3 py-2">
          <p className="text-sm font-semibold text-[var(--text)]">
            موقوفة{data.suspendedAt ? ` من ${d(data.suspendedAt)}` : ''}
          </p>
          <div className="text-[12.5px] text-[var(--text-muted)]">
            حتى: <span className="font-semibold text-[var(--text)]">{data.suspendedUntil ? d(data.suspendedUntil) : 'مفتوح — بشرط التعجيل'}</span>
          </div>
          <div className="text-[12.5px] text-[var(--text-muted)]">
            السبب: <span className="text-[var(--text)]">{data.suspensionReason ?? '—'}</span>
          </div>
          <div className="rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[12.5px] font-semibold text-[var(--warning-ink)]">
            شرط التعجيل: {data.resumeCondition ?? 'مش محدد — راجع المحامي'}
          </div>
        </div>
      ) : null}
    </div>
  );
}
