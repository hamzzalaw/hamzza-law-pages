'use client';

// The two reports the API answers and no screen called: /reports/financial and
// /reports/lawyers. Both take a date range and return the range they actually used,
// so the screen shows the server's range, not the one typed.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d, money } from '@/lib/format';
import { ExportPair } from '@/components/ExportPair';
import { DateField } from '@/components/DateField';

type Range = { from: string; to: string };

type Financial = {
  range: Range;
  currency?: string;
  totals: { fees: string; paid: string; overdue: string; expenses: string; disbursed: string; outstanding: string };
  net?: string;
  months?: Array<{ month: string; fees: string; paid: string; expenses: string; disbursed: string }>;
};

type LawyerRow = {
  id: string;
  name: string;
  cases: number;
  sessions: number;
  attended: number;
  delegated: number;
  absent: number;
  decisions: number;
  adjourned: number;
  tasks: number;
  tasksDone: number;
  tasksOverdue: number;
  deadlinesMet: number;
  deadlinesMissed: number;
};

type Lawyers = { range: Range; included?: Record<string, boolean>; lawyers?: LawyerRow[] };

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthsAgo(n: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return d.toISOString().slice(0, 10);
}

export function OfficeReports() {
  const [from, setFrom] = useState(monthsAgo(6));
  const [to, setTo] = useState(today());
  const [financial, setFinancial] = useState<Financial | null>(null);
  const [lawyers, setLawyers] = useState<Lawyers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (f: string, t: string) => {
    setLoading(true);
    try {
      const qs = `?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`;
      const [fin, law] = await Promise.all([
        api<Financial>(`/reports/financial${qs}`),
        api<Lawyers>(`/reports/lawyers${qs}`),
      ]);
      // A report is only as honest as the range behind it. If the server answers a
      // different period than the one asked for, its totals describe another slice
      // of the office's money, and a plausible number is worse than no number.
      const asked = `${f} — ${t}`;
      const answered = fin?.range ? `${fin.range.from} — ${fin.range.to}` : null;
      if (answered && answered !== asked) {
        setFinancial(null);
        setLawyers(null);
        setError(`الخادم حسب فترة مختلفة عن المطلوبة (المطلوب: ${asked} — اللي رجع: ${answered}) — مش هعرض أرقام مش متأكد منها.`);
        return;
      }
      setFinancial(fin);
      setLawyers(law);
      setError(null);
    } catch (e) {
      setFinancial(null);
      setLawyers(null);
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(monthsAgo(6), today());
  }, [load]);

  const totals = financial?.totals;
  const monthRows = Array.isArray(financial?.months) ? financial!.months! : [];
  const lawyerRows = Array.isArray(lawyers?.lawyers) ? lawyers!.lawyers! : [];

  return (
    <div className="space-y-5">
      <section className="card card-pad space-y-3">
        <h2 className="h-title">تقرير مالي وتقرير المحامين</h2>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>
            <span className="muted block text-xs">من</span>
            <DateField value={from} onChange={setFrom} className="mt-1" placeholder="من تاريخ" />
          </label>
          <label>
            <span className="muted block text-xs">إلى</span>
            <DateField value={to} onChange={setTo} className="mt-1" placeholder="إلى تاريخ" />
          </label>
          <button type="button" className="btn-gold" disabled={loading} onClick={() => void load(from, to)}>
            {loading ? 'جارٍ التحميل…' : 'تحديث التقارير'}
          </button>
          <ExportPair
            basePath="/reports/financial/export"
            params={`from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`}
            nameBase={`تقرير-مالي-${from}-${to}`}
            csvLabel="مالي CSV"
            xlsxLabel="مالي Excel"
          />
          <ExportPair
            basePath="/reports/lawyers/export"
            params={`from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`}
            nameBase={`تقرير-محامين-${from}-${to}`}
            csvLabel="محامين CSV"
            xlsxLabel="محامين Excel"
          />
          {financial?.range ? (
            <span className="muted text-xs">
              الفترة: من {d(financial.range.from)} إلى {d(financial.range.to)}
            </span>
          ) : null}
        </div>
      </section>

      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}

      {totals ? (
        <section className="card strip">
          {[
            { label: 'الأتعاب', value: money(totals.fees) },
            { label: 'المحصّل', value: money(totals.paid) },
            { label: 'متأخر', value: money(totals.overdue) },
            { label: 'مصروفات', value: money(totals.expenses) },
            { label: 'مدفوع للغير', value: money(totals.disbursed) },
            { label: 'صافي', value: money(financial?.net ?? '0') },
          ].map((s) => (
            <div key={s.label} className="stat">
              <b>{s.value}</b>
              <span>{s.label}</span>
            </div>
          ))}
        </section>
      ) : null}

      {monthRows.length > 0 ? (
        <section className="card card-pad">
          <h3 className="h-title mb-2">الشهر بشهر</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>الشهر</th>
                  <th>أتعاب</th>
                  <th>محصّل</th>
                  <th>مصروفات</th>
                  <th>مدفوع للغير</th>
                </tr>
              </thead>
              <tbody>
                {monthRows.map((r) => (
                  <tr key={r.month}>
                    <td dir="ltr" className="text-xs">{r.month}</td>
                    <td className="text-xs">{money(r.fees)}</td>
                    <td className="text-xs">{money(r.paid)}</td>
                    <td className="text-xs">{money(r.expenses)}</td>
                    <td className="text-xs">{money(r.disbursed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {lawyerRows.length > 0 ? (
        <section className="card card-pad">
          <h3 className="h-title mb-2">أداء المحامين</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>المحامي</th>
                  <th>قضايا</th>
                  <th>جلسات</th>
                  <th>حضر</th>
                  <th>أناب</th>
                  <th>غياب</th>
                  <th>قرارات</th>
                  <th>تأجيل</th>
                  <th>مهام</th>
                  <th>مهام تمت</th>
                  <th>مهام متأخرة</th>
                  <th>مواعيد اتوفقت</th>
                  <th>مواعيد فاتت</th>
                </tr>
              </thead>
              <tbody>
                {lawyerRows.map((r) => (
                  <tr key={r.id}>
                    <td className="text-xs font-semibold">{r.name}</td>
                    <td className="text-xs">{r.cases}</td>
                    <td className="text-xs">{r.sessions}</td>
                    <td className="text-xs">{r.attended}</td>
                    <td className="text-xs">{r.delegated}</td>
                    <td className={`text-xs ${r.absent ? 'text-danger' : ''}`}>{r.absent}</td>
                    <td className="text-xs">{r.decisions}</td>
                    <td className="text-xs">{r.adjourned}</td>
                    <td className="text-xs">{r.tasks}</td>
                    <td className="text-xs">{r.tasksDone}</td>
                    <td className={`text-xs ${r.tasksOverdue ? 'text-danger' : ''}`}>{r.tasksOverdue}</td>
                    <td className="text-xs">{r.deadlinesMet}</td>
                    <td className={`text-xs ${r.deadlinesMissed ? 'text-danger' : ''}`}>{r.deadlinesMissed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
