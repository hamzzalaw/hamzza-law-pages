'use client';

// The decision chain for a case, read from the case payload itself: each session
// carries its own `decisions` array, newest last. Nothing here re-derives a rule
// the server owns — a row that needs a result is the shared `needsResult`, which
// prefers the server's flag when the payload carries it.
import { useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d, dt } from '@/lib/format';
import { DECISION_TYPE, label } from '@/lib/enums';
import { DateField } from '@/components/DateField';
import { needsResult, sessionStatusLabel } from '@/lib/sessionDecision';
import { Empty } from '@/components/ui';

export type CaseDecision = {
  id: string;
  decisionType?: string | null;
  reason?: string | null;
  correctionReason?: string | null;
  decidedAt?: string | null;
  supersedesDecisionId?: string | null;
  supersededAt?: string | null;
  supersededByDecisionId?: string | null;
};

export type DecisionSessionRow = {
  id: string;
  status?: string | null;
  whatHappened?: string | null;
  needsResult?: boolean;
  startsAt: string;
  courtName?: string | null;
  lawyerName?: string | null;
  decisions?: CaseDecision[] | null;
};

function decisionLabel(type: string | null | undefined): string {
  if (!type) return 'قرار';
  return label(DECISION_TYPE, type);
}

// Correcting a result that was already recorded. The contract is explicit that
// this is not a patch: the server writes a new row that supersedes the old one,
// the field is `correctionReason` (not `reason`), and the body repeats the whole
// decision. Refusals are the server's own Arabic sentences, shown as they come.
const CORRECTABLE: Array<{ key: string; label: string }> = [
  { key: 'JUDGMENT', label: 'حكم' },
  { key: 'MISSED', label: 'جلسة بدون نتيجة' },
  { key: 'ADJOURNED', label: 'تأجيل' },
];

function CorrectionForm({ sessionId, decision, onDone, onSuccess }: { sessionId: string; decision: CaseDecision; onDone?: () => void; onSuccess?: (message: string) => void }) {
  const [type, setType] = useState(decision.decisionType ?? 'JUDGMENT');
  const [date, setDate] = useState('');
  const [details, setDetails] = useState('');
  const [judgmentType, setJudgmentType] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    if (!correctionReason.trim()) {
      setError('سبب التصحيح مطلوب');
      return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = { correctionReason: correctionReason.trim(), decisionType: type };
      if (type === 'JUDGMENT') body.judgment = { date, details, type: judgmentType };
      const res = await api<{ decisionId?: string; supersedes?: string; caseStatus?: string }>(`/sessions/${sessionId}/decision/correction`, { method: 'POST', body });
      const message = 'اتسجل تصحيح للنتيجة. القرار القديم لسه ظاهر ومتعلق عليه، والجديد هو الساري.';
      setOk(message);
      setCorrectionReason('');
      onDone?.();
      // The form closes on success: a second press would only record another
      // correction of the same row, which is never what the office means.
      onSuccess?.(message);
      return res as unknown as void;
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2 rounded-lg border border-[color-mix(in_srgb,var(--brand-gold)_40%,transparent)] bg-[var(--surface)] p-3">
      <div className="text-xs font-semibold text-[var(--text)]">تصحيح النتيجة</div>
      {ok ? <div className="rounded border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-2 py-1 text-xs text-ok">{ok}</div> : null}
      {error ? <div role="alert" className="rounded border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-2 py-1 text-xs text-danger">{error}</div> : null}
      <div className="grid gap-2 md:grid-cols-2">
        <label className="block">
          <span className="label">نوع النتيجة</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="input">
            {CORRECTABLE.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {type === 'JUDGMENT' ? (
          <label className="block">
            <span className="label">تاريخ الحكم</span>
            <DateField value={date} onChange={setDate} label="تاريخ الحكم" />
          </label>
        ) : null}
      </div>
      {type === 'JUDGMENT' ? (
        <>
          <label className="block">
            <span className="label">نوع الحكم</span>
            <input value={judgmentType} onChange={(e) => setJudgmentType(e.target.value)} className="input" placeholder="حكم نهائي" />
          </label>
          <label className="block">
            <span className="label">منطوق الحكم</span>
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={2} className="input" />
          </label>
        </>
      ) : null}
      {type === 'ADJOURNED' ? (
        <div className="rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[11px] text-[var(--warning-ink)]">
          تصحيح النتيجة مابيحركش الجلسة القادمة — عدّل ميعاد الجلسة من الأجندة الأول، وبعدين صحح النتيجة.
        </div>
      ) : null}
      <label className="block">
        <span className="label">سبب التصحيح *</span>
        <textarea value={correctionReason} onChange={(e) => setCorrectionReason(e.target.value)} rows={2} className="input" required />
      </label>
      <button type="submit" className="btn-gold text-xs" disabled={busy}>
        {busy ? 'جارٍ الحفظ…' : 'حفظ التصحيح'}
      </button>
    </form>
  );
}

export function CaseDecisions({ sessions, onDone }: { sessions: DecisionSessionRow[]; onDone?: () => void }) {
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [_correctionNote, setCorrectionNote] = useState<string | null>(null);
  // Oldest hearing first: the chain reads forwards in time, and a superseded row
  // sits above the decision that replaced it.
  const rows = [...sessions]
    .filter((s) => (s.decisions?.length ?? 0) > 0 || needsResult(s))
    .sort((a, b) => (a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : 0));

  if (rows.length === 0) {
    return <Empty>مفيش قرارات مسجلة ولا جلسات مستنية نتيجة.</Empty>;
  }

  return (
    <div className="space-y-3">
      {rows.map((s) => {
        const chain = [...(s.decisions ?? [])].sort((a, b) => ((a.decidedAt ?? '') < (b.decidedAt ?? '') ? -1 : 1));
        return (
          <div key={s.id} id={`decisions-session-${s.id}`} className="rounded-xl border border-[var(--border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[var(--text)]">جلسة {d(s.startsAt)}</div>
              <span className="badge bg-[var(--surface-sunken)] text-[var(--text)]">{sessionStatusLabel(s.status)}</span>
            </div>
            {s.courtName || s.lawyerName ? (
              <div className="muted text-xs">{[s.courtName, s.lawyerName].filter(Boolean).join(' — ')}</div>
            ) : null}

            {chain.length === 0 ? (
              <div className="mt-2 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-xs text-[var(--warning-ink)]">
                مستنية نتيجة — الجلسة دي عدت من غير قرار مسجل.
              </div>
            ) : (
              <ul className="mt-2 space-y-2">
                {chain.map((dec) => {
                  const superseded = Boolean(dec.supersededAt);
                  return (
                    <li
                      key={dec.id}
                      id={`decision-${dec.id}`}
                      className={`rounded-lg border px-3 py-2 ${superseded ? 'border-[var(--border)] bg-[var(--surface-sunken)]' : 'border-[color-mix(in_srgb,var(--brand-gold)_40%,transparent)] bg-white'}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-sm font-semibold ${superseded ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text)]'}`}>
                          {decisionLabel(dec.decisionType)}
                        </span>
                        <span className="text-xs text-[var(--text-subtle)]">{dec.decidedAt ? dt(dec.decidedAt) : '—'}</span>
                      </div>
                      {dec.reason ? <div className={`text-xs ${superseded ? 'text-[var(--text-muted)]' : 'text-[var(--text)]'}`}>السبب: {dec.reason}</div> : null}

                      {superseded ? (
                        <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                          اتلغى{d(dec.supersededAt) ? ` في ${d(dec.supersededAt)}` : ''} — اتحل محله قرار أحدث
                          {dec.supersededByDecisionId ? (
                            <>
                              {' — '}
                              <Link href={`#decision-${dec.supersededByDecisionId}`} className="text-gold hover:underline">
                                روح للقرار الجديد
                              </Link>
                            </>
                          ) : null}
                        </div>
                      ) : null}

                      {dec.supersedesDecisionId ? (
                        <div className="mt-1 text-[11px] text-[var(--text)]/70">
                          بيصحح القرار السابق
                          <Link href={`#decision-${dec.supersedesDecisionId}`} className="ms-1 text-gold hover:underline">
                            (شوف القرار الملغي)
                          </Link>
                        </div>
                      ) : null}

                      {dec.correctionReason ? (
                        <div className="mt-1 rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[11px] text-[var(--warning-ink)]">
                          سبب التصحيح: {dec.correctionReason}
                        </div>
                      ) : null}

                      {!superseded && s.status !== 'CANCELLED' ? (
                        <div className="mt-1">
                          <button type="button" className="text-[11px] text-gold hover:underline" onClick={() => setCorrecting(correcting === dec.id ? null : dec.id)}>
                            {correcting === dec.id ? 'إغلاق' : 'تصحيح'}
                          </button>
                        </div>
                      ) : null}

                      {correcting === dec.id ? (
                        <CorrectionForm
                          sessionId={s.id}
                          decision={dec}
                          onDone={onDone}
                          onSuccess={(message) => {
                            setCorrectionNote(message);
                            setCorrecting(null);
                          }}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
