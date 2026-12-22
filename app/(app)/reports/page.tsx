'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { money, STATUS_LABEL, STATUS_STYLE } from '@/lib/format';
import { arNum, CASE_FORMS, counted } from '@/lib/ar';
import { Spinner } from '@/components/ui';
import { ExportPair } from '@/components/ExportPair';
import { OfficeReports } from '@/components/OfficeReports';
import { FinancialReport } from '@/components/FinancialReport';
import { LawyersReport } from '@/components/LawyersReport';

// توزيع القضايا حسب المحكمة أو النوع. النسبة (`share`) بتيجي من الخادم جاهزة،
// فمفيش قسمة في الواجهة.
type GroupRow = { key: string; label: string; n: number; share: number };
type GroupData = { group: string; includeArchived?: boolean; total: number; returned?: number; rows: GroupRow[] };

type Summary = {
  casesByStatus: Array<{ status: string; n: number; label: string }>;
  thisMonth: { sessionsThisMonth: number; eventsThisMonth: number; collectedThisMonth: string; openTasks: number };
};

// Money reads in Arabic-Indic digits like every other number on the screen; a
// month with nothing collected says «٠ ج.م» so the zero is never a bare dot.
function collectedLabel(value?: string | number | null): string {
  const n = typeof value === 'string' ? Number(value) : value ?? 0;
  if (!Number.isFinite(n as number) || (n as number) === 0) return '٠';
  return money(value);
}

export default function ReportsPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<'court' | 'type'>('court');
  const [groupData, setGroupData] = useState<GroupData | null>(null);
  const [groupError, setGroupError] = useState<string | null>(null);
  // تابي التقارير: مالي ومحامين بيقروا من /reports/financial و /reports/lawyers.
  const [tab, setTab] = useState<'office' | 'financial' | 'lawyers'>('office');

  useEffect(() => {
    let alive = true;
    setGroupData(null);
    setGroupError(null);
    api<GroupData>(`/reports/cases?group=${group}`)
      .then((res) => {
        if (alive) setGroupData(res);
      })
      .catch((e) => {
        if (alive) setGroupError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [group]);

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
          <Link href="/reports/roll" className="btn-ghost">
            رول الجلسات
          </Link>
          <ExportPair
            basePath="/reports/summary/export"
            nameBase={`تقرير-الشهر-${new Date().toISOString().slice(0, 7)}`}
          />
        </div>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أنواع التقارير">
        <button type="button" role="tab" aria-selected={tab === 'office'} className={tab === 'office' ? 'btn-gold' : 'btn-ghost'} onClick={() => setTab('office')}>
          حالة المكتب
        </button>
        <button type="button" role="tab" aria-selected={tab === 'financial'} className={tab === 'financial' ? 'btn-gold' : 'btn-ghost'} onClick={() => setTab('financial')}>
          تقارير مالية
        </button>
        <button type="button" role="tab" aria-selected={tab === 'lawyers'} className={tab === 'lawyers' ? 'btn-gold' : 'btn-ghost'} onClick={() => setTab('lawyers')}>
          تقارير محامين
        </button>
      </div>

      {tab === 'financial' ? <FinancialReport /> : null}
      {tab === 'lawyers' ? <LawyersReport /> : null}

      {tab === 'office' ? (
      <>
      {error ? <div role="alert" className="rounded-lg border px-4 py-3 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div> : null}
      {data === null && !error ? <div className="card"><Spinner /></div> : null}

      {data ? (
        <>
          <div className="card strip">
            {[
              { label: 'جلسات الشهر', value: arNum(m?.sessionsThisMonth ?? 0) },
              // «أحداث» is the API's word for everything recorded in the month;
              // the office calls that حركة الشهر.
              { label: 'حركة الشهر', value: arNum(m?.eventsThisMonth ?? 0) },
              { label: 'مهام مفتوحة', value: arNum(m?.openTasks ?? 0) },
              { label: 'المحصّل من الأتعاب في الشهر (ج.م)', value: collectedLabel(m?.collectedThisMonth) },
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
              <span className="muted">{counted(total, CASE_FORMS)}</span>
            </div>
            <div className="card-pad space-y-3">
              {data.casesByStatus.map((row) => {
                const pct = total ? Math.round((row.n / total) * 100) : 0;
                return (
                  <div key={row.status}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span className={`badge ${STATUS_STYLE[row.status] ?? 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}>{row.label ?? STATUS_LABEL[row.status] ?? row.status}</span>
                      </span>
                      <span className="font-semibold">{arNum(row.n)} <span className="muted">({arNum(pct)}٪)</span></span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-sunken)' }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#D7B368,#B98F3C)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">توزيع القضايا حسب {group === 'court' ? 'المحكمة' : 'النوع'}</h2>
              <div className="flex gap-2 text-xs">
                <button type="button" className={group === 'court' ? 'btn-gold' : 'btn-ghost'} onClick={() => setGroup('court')}>
                  حسب المحكمة
                </button>
                <button type="button" className={group === 'type' ? 'btn-gold' : 'btn-ghost'} onClick={() => setGroup('type')}>
                  حسب النوع
                </button>
              </div>
            </div>
            <div className="card-pad space-y-3">
              {groupError ? (
                <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{groupError}</div>
              ) : null}
              {!groupData && !groupError ? <Spinner /> : null}
              {groupData && groupData.rows.length === 0 ? (
                <p className="muted text-sm">
                  مفيش قضايا تتوزّع {groupData.includeArchived ? '' : '(القضايا المؤرشفة مش داخلة)'} — التوزيع بيبان أول ما تتسجّل قضية.
                </p>
              ) : null}
              {groupData
                ? groupData.rows.map((row) => (
                    <div key={row.key}>
                      <div className="flex items-center justify-between text-sm">
                        <span>{row.label || row.key || '—'}</span>
                        <span className="font-semibold">
                          {arNum(row.n)} <span className="muted">({arNum(Math.round(row.share))}٪)</span>
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-sunken)' }}>
                        <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, row.share))}%`, background: 'linear-gradient(90deg,#D7B368,#B98F3C)' }} />
                      </div>
                    </div>
                  ))
                : null}
              {groupData ? (
                <p className="muted text-xs">
                  {counted(groupData.total, CASE_FORMS)} — النسبة محسوبة على الخادم.
                </p>
              ) : null}
            </div>
          </section>
        </>
      ) : null}
          <OfficeReports />
      </>
      ) : null}
    </div>
  );
}
