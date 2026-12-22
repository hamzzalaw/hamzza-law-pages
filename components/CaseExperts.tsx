'use client';

// كارت الخبراء في صفحة القضية — من GET /api/cases/:id/experts.
// العقد: { items: [ { assignmentNumber, referredAt, appointmentAt, inspectionAt,
//   depositAmount, depositStatus, depositStatusLabel, reportSubmittedAt,
//   objections, nextAction, expertName, officeName } ] }
// items: [] معناها «مفيش إحالات» مش خطأ، وأي تاريخ null بيتعرض «—».

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d, moneyOr } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Empty, Section, Spinner } from '@/components/ui';

type ExpertAssignment = {
  assignmentNumber?: string | null;
  referredAt?: string | null;
  appointmentAt?: string | null;
  inspectionAt?: string | null;
  depositAmount?: string | null;
  depositStatus?: string | null;
  depositStatusLabel?: string | null;
  reportSubmittedAt?: string | null;
  objections?: string | null;
  nextAction?: string | null;
  expertName?: string | null;
  officeName?: string | null;
};

export function CaseExperts({ caseId }: { caseId: string }) {
  const [items, setItems] = useState<ExpertAssignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<{ items?: ExpertAssignment[] }>(`/cases/${caseId}/experts`);
      setItems(res.items ?? []);
    } catch (e) {
      setItems(null);
      setError(errorText(e));
    }
  }, [caseId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Section title="الخبراء" action={items ? <span className="text-xs text-[var(--text-subtle)]">{arNum(items.length)} إحالة</span> : null}>
      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
      {items === null && !error ? <Spinner /> : null}
      {items && items.length === 0 ? <Empty>مفيش إحالة خبير على القضية.</Empty> : null}
      {items && items.length > 0 ? (
        <div className="space-y-3">
          {items.map((a, i) => (
            <div key={a.assignmentNumber ?? i} className="rounded-lg border border-[var(--border)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[var(--text)]">
                  {a.expertName ?? 'خبير غير محدد'}
                  {a.officeName ? <span className="text-xs text-[var(--text-subtle)]"> — {a.officeName}</span> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-subtle)]">
                  {a.assignmentNumber ? <span>مأمورية {a.assignmentNumber}</span> : null}
                  {a.depositStatusLabel ? <span className="pill">{a.depositStatusLabel}</span> : null}
                </div>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
                {[
                  ['الإحالة', a.referredAt ? d(a.referredAt) : '—'],
                  ['ميعاد الخبير', a.appointmentAt ? d(a.appointmentAt) : '—'],
                  ['المعاينة', a.inspectionAt ? d(a.inspectionAt) : '—'],
                  ['تقرير الخبير', a.reportSubmittedAt ? d(a.reportSubmittedAt) : '—'],
                ].map(([k, v]) => (
                  <div key={k as string}>
                    <dt className="text-[var(--text-subtle)]">{k}</dt>
                    <dd className="font-semibold text-[var(--text)]">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span>
                  <span className="text-[var(--text-subtle)]">الأمانة: </span>
                  <span className="font-semibold">{moneyOr(a.depositAmount)}</span>
                </span>
                {a.objections ? (
                  <span>
                    <span className="text-[var(--text-subtle)]">الاعتراضات: </span>
                    {a.objections}
                  </span>
                ) : null}
                {a.nextAction ? (
                  <span className="text-[var(--text)]">
                    <span className="text-[var(--text-subtle)]">الخطوة الجاية: </span>
                    {a.nextAction}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Section>
  );
}
