'use client';

import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { money, STATUS_LABEL, STATUS_STYLE } from '@/lib/format';
import { Spinner } from '@/components/ui';
import { ExportButton } from '@/components/ExportButton';
import { GOLD_GRADIENT_CSS } from '@/lib/theme';

type Summary = {
  casesByStatus: Array<{ status: string; n: number; label: string }>;
  thisMonth: { sessionsThisMonth: number; eventsThisMonth: number; collectedThisMonth: string; openTasks: number };
};

export default function ReportsPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<Summary>('/reports/summary')
      .then((res) => alive && setData(res))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

  const total = (data?.casesByStatus ?? []).reduce((s, r) => s + r.n, 0);
  const m = data?.thisMonth;

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">التقارير</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">حالة المكتب بالأرقام</h1>
        <p className="muted mt-1">توزيع القضايا على الحالات، وحركة الشهر الحالي.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <ExportButton
            path="/reports/summary/export?format=csv"
            fileName={`تقرير-الشهر-${new Date().toISOString().slice(0, 7)}.csv`}
            label="تصدير CSV"
            className="btn-gold"
          />
          <ExportButton
            path="/reports/summary/export?format=xlsx"
            fileName={`تقرير-الشهر-${new Date().toISOString().slice(0, 7)}.xlsx`}
            label="تصدير Excel"
          />
        </div>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {data === null && !error ? <div className="card"><Spinner /></div> : null}

      {data ? (
        <>
          <div className="card strip">
            {[
              { label: 'جلسات الشهر', value: m?.sessionsThisMonth ?? 0 },
              { label: 'أحداث الشهر', value: m?.eventsThisMonth ?? 0 },
              { label: 'مهام مفتوحة', value: m?.openTasks ?? 0 },
              { label: 'محصّل الشهر', value: money(m?.collectedThisMonth) },
            ].map((s) => (
              <div key={s.label} className="stat">
                <b>{s.value}</b>
                <span>{s.label}</span>
              </div>
            ))}
          </div>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">القضايا حسب الحالة</h2>
              <span className="muted">{total} قضية</span>
            </div>
            <div className="card-pad space-y-3">
              {data.casesByStatus.map((row) => {
                const pct = total ? Math.round((row.n / total) * 100) : 0;
                return (
                  <div key={row.status}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span className={`badge ${STATUS_STYLE[row.status] ?? 'bg-slate-100 text-slate-600'}`}>{row.label ?? STATUS_LABEL[row.status] ?? row.status}</span>
                      </span>
                      <span className="font-semibold">{row.n} <span className="muted">({pct}%)</span></span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--soft)' }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: GOLD_GRADIENT_CSS }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
