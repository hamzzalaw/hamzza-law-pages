'use client';

// case-detail:panels — the legal file of a case: judgments, expert assignments, deadlines
// with their phase, the appeal chain and the filings, from GET /api/cases/:id/legal.
//
// It renders nothing at all until there is something to show, so a case with no legal work
// yet does not get an empty frame (contract rule 4).

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { Empty, Section, Spinner } from '@/components/ui';
import { registerPanel } from '../registry';
import { JUDGMENT_FORMS, counted } from '@/lib/ar';

type Judgment = {
  id: string;
  judgmentDate: string;
  type: string;
  details: string;
  degree?: string | null;
  courtName?: string | null;
  appealRoute?: string | null;
  appealCount?: number;
  appealedJudgmentId?: string | null;
};

type ExpertRow = {
  id: string;
  assignmentNumber?: string | null;
  referredAt: string;
  appointmentAt?: string | null;
  depositAmount?: string | null;
  depositStatus: string;
  requiredDocuments?: string | null;
  reportSubmittedAt?: string | null;
  objections?: string | null;
  nextAction?: string | null;
  expertName?: string | null;
  officeName?: string | null;
};

type DeadlineRow = {
  id: string;
  procedureKey: string;
  dateStatus?: string | null;
  ruleApprovedNow?: boolean | null;
  phase?: string | null;
  daysLeft?: number | null;
  procedureNameAr?: string | null;
  reviewStatus: string;
  endDate?: string | null;
  actionTakenAt?: string | null;
  holidayAdjusted?: boolean;
};

type ChainRow = { id: string; caseNumber: string; caseYear: number; relationKind?: string | null; parentCaseId?: string | null };
type FilingRow = { id: string; kind: string; referenceNo?: string | null; authority?: string | null; filedOn: string };

type LegalFile = {
  today: string;
  judgments: Judgment[];
  experts: ExpertRow[];
  deadlines: DeadlineRow[];
  appealChain: ChainRow[];
  filings: FilingRow[];
};

const PHASE_LABEL: Record<string, string> = {
  DRAFT: 'مسودة',
  UPCOMING: 'قادم',
  DUE_SOON: 'قريب',
  DUE_TODAY: 'النهاردة',
  OVERDUE: 'متأخر',
  DONE: 'تم',
  CANCELLED: 'ملغي',
};

const RELATION_LABEL: Record<string, string> = {
  APPEAL: 'استئناف',
  CASSATION: 'نقض',
  REVIEW: 'التماس',
  EXECUTION: 'تنفيذ',
};

// The date is only settled when the rule behind it is approved. Until then the
// panel shows the date as provisional and gives it no phase at all, because a
// phase badge on an unapproved date reads as «the office stands behind this».
function isProvisional(row: DeadlineRow): boolean {
  if (row.dateStatus) return row.dateStatus !== 'RULE_APPROVED' && row.dateStatus !== 'AMENDED' && row.dateStatus !== 'MANUAL';
  return row.ruleApprovedNow === false;
}

// The legal payload does not carry the server's phase or day count yet, so the
// panel works them out from the date — but only for a date that is authoritative.
function phaseOf(row: DeadlineRow): string {
  if (row.reviewStatus === 'CANCELLED') return 'CANCELLED';
  if (row.actionTakenAt) return 'DONE';
  if (!row.endDate) return 'DRAFT';
  if (row.phase) return row.phase;
  const today = new Date();
  const end = new Date(`${row.endDate}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (days < 0) return 'OVERDUE';
  if (days === 0) return 'DUE_TODAY';
  if (days <= 7) return 'DUE_SOON';
  return 'UPCOMING';
}

function daysLeftOf(row: DeadlineRow): number | null {
  if (typeof row.daysLeft === 'number') return row.daysLeft;
  if (!row.endDate) return null;
  const today = new Date();
  const end = new Date(`${row.endDate}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

function countdown(days: number): string {
  if (days === 0) return 'النهاردة';
  const abs = Math.abs(days);
  const unit = abs === 1 ? 'يوم' : abs === 2 ? 'يومين' : abs <= 10 ? 'أيام' : 'يوم';
  const num = abs <= 2 ? '' : `${abs} `;
  return days < 0 ? `متأخر ${num}${unit}` : `باقي ${num}${unit}`;
}

function tone(phase: string): string {
  if (phase === 'OVERDUE') return 'bg-[var(--danger-bg)] text-[var(--danger-ink)] border-[var(--danger-border)]';
  if (phase === 'DUE_TODAY' || phase === 'DUE_SOON') return 'bg-[var(--warning-bg)] text-[var(--warning-ink)] border-[var(--warning-border)]';
  if (phase === 'DONE') return 'bg-[var(--success-bg)] text-[var(--success-ink)] border-[var(--success-border)]';
  return 'bg-ivory text-[color-mix(in_srgb,var(--brand-navy)_70%,transparent)] border-[color-mix(in_srgb,var(--brand-navy)_10%,transparent)]';
}

function LegalFilePanel({ caseId }: { caseId: string; case?: unknown }) {
  const [data, setData] = useState<LegalFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api<LegalFile>(`/cases/${caseId}/legal`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Spinner label="جارٍ تحميل الملف القانوني…" />;
  if (error) return <Empty>{error}</Empty>;
  if (!data) return null;

  const empty =
    data.judgments.length === 0 &&
    data.experts.length === 0 &&
    data.deadlines.length === 0 &&
    data.filings.length === 0 &&
    data.appealChain.filter((row) => row.id !== caseId).length === 0;
  if (empty) return null;

  const others = data.appealChain.filter((row) => row.id !== caseId);

  return (
    <>
      {data.judgments.length > 0 && (
        <Section title="الأحكام">
          <ul className="space-y-2">
            {data.judgments.map((row) => (
              <li key={row.id} className="rounded-lg border border-[color-mix(in_srgb,var(--brand-navy)_10%,transparent)] bg-white/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-navy">{row.type}</span>
                  <span className="text-sm text-[color-mix(in_srgb,var(--brand-navy)_60%,transparent)]">{d(row.judgmentDate)}{row.courtName ? ` — ${row.courtName}` : ''}</span>
                </div>
                <p className="mt-1 text-sm text-[color-mix(in_srgb,var(--brand-navy)_80%,transparent)]">{row.details}</p>
                {row.appealRoute ? <p className="mt-1 text-xs text-[color-mix(in_srgb,var(--brand-navy)_60%,transparent)]">طريق الطعن: {row.appealRoute}</p> : null}
                {row.appealCount ? <p className="mt-1 text-xs text-[var(--warning-ink)]">اتطاعن عليه في {counted(row.appealCount, JUDGMENT_FORMS)}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {data.deadlines.length > 0 && (
        <Section title="المواعيد القانونية">
          <ul className="space-y-2">
            {data.deadlines.map((row) => {
              const provisional = isProvisional(row);
              const phase = phaseOf(row);
              const days = daysLeftOf(row);
              return (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[color-mix(in_srgb,var(--brand-navy)_10%,transparent)] bg-white/60 p-3">
                  <span className="font-semibold text-navy">{row.procedureNameAr ?? row.procedureKey}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-[color-mix(in_srgb,var(--brand-navy)_70%,transparent)]">
                    <span className={provisional ? 'text-navy/40' : ''}>{row.endDate ? d(row.endDate) : 'لسه مش محسوب'}</span>
                    {provisional ? (
                      <span className="rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warning-ink)]">قاعدة غير معتمدة</span>
                    ) : (
                      <>
                        {days !== null ? (
                          <span className={`text-xs ${days < 0 ? 'font-semibold text-danger' : 'text-navy/50'}`}>{countdown(days)}</span>
                        ) : null}
                        {row.holidayAdjusted ? <span className="text-xs text-[var(--warning-ink)]">اتحرك بسبب عطلة</span> : null}
                        <span className={`rounded border px-2 py-0.5 text-xs ${tone(phase)}`}>{PHASE_LABEL[phase] ?? phase}</span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {data.experts.length > 0 && (
        <Section title="الخبراء">
          <ul className="space-y-2">
            {data.experts.map((row) => (
              <li key={row.id} className="rounded-lg border border-[color-mix(in_srgb,var(--brand-navy)_10%,transparent)] bg-white/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-navy">{row.officeName ?? row.expertName ?? 'خبير'}</span>
                  <span className="text-sm text-[color-mix(in_srgb,var(--brand-navy)_60%,transparent)]">إحالة {d(row.referredAt)}</span>
                </div>
                <p className="mt-1 text-sm text-[color-mix(in_srgb,var(--brand-navy)_80%,transparent)]">
                  {row.depositAmount ? `الأمانة: ${row.depositAmount} (${row.depositStatus})` : 'مفيش أمانة مسجلة'}
                  {row.reportSubmittedAt ? ` — التقرير: ${d(row.reportSubmittedAt)}` : ''}
                </p>
                {row.nextAction ? <p className="mt-1 text-xs text-[color-mix(in_srgb,var(--brand-navy)_70%,transparent)]">المطلوب: {row.nextAction}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {others.length > 0 && (
        <Section title="سلسلة الطعون">
          <ul className="space-y-2">
            {others.map((row) => (
              <li key={row.id} className="flex items-center justify-between rounded-lg border border-[color-mix(in_srgb,var(--brand-navy)_10%,transparent)] bg-white/60 p-3">
                <Link className="font-semibold text-navy underline-offset-2 hover:underline" href={`/cases/view?id=${row.id}`}>
                  قضية {row.caseNumber}/{row.caseYear}
                </Link>
                <span className="text-sm text-[color-mix(in_srgb,var(--brand-navy)_60%,transparent)]">{row.relationKind ? RELATION_LABEL[row.relationKind] ?? row.relationKind : 'قضية مرتبطة'}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {data.filings.length > 0 && (
        <Section title="إثباتات الإيداع">
          <ul className="space-y-2">
            {data.filings.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[color-mix(in_srgb,var(--brand-navy)_10%,transparent)] bg-white/60 p-3">
                <span className="font-semibold text-navy">{row.referenceNo ?? 'بدون رقم'}</span>
                <span className="text-sm text-[color-mix(in_srgb,var(--brand-navy)_70%,transparent)]">
                  {row.authority ?? ''} — {d(row.filedOn)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

registerPanel('case-detail:panels', { id: 'legal-file', order: 30, Component: LegalFilePanel });

export default LegalFilePanel;
