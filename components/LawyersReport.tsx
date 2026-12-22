'use client';

// تقرير المحامين: GET /api/reports/lawyers — كل عدد من الخادم كما هو، ومفيش جمع
// ولا نسبة في الشاشة. الفترة الافتراضية الشهر الحالي، والقايمة الفاضية بتقول
// إن الفترة مالهاش صفوف مش إن مفيش محامين في المكتب.

import { DateField } from '@/components/DateField';
import { useCallback, useEffect, useState } from 'react';
import { Users, RefreshCw } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { arNum } from '@/lib/ar';
import { d } from '@/lib/format';
import { Card, CardHeader, Table, Button } from '@/components/ds';
import { Spinner } from '@/components/ui';

type Lawyer = {
  id: string;
  name?: string | null;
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
type Data = {
  range: { from: string; to: string };
  included?: Record<string, boolean>;
  lawyers: Lawyer[];
  totals: {
    lawyers: number;
    cases: number;
    sessions: number;
    attended: number;
    decisions: number;
    tasksOverdue: number;
    deadlinesMissed: number;
  };
};

const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const today = () => new Date().toISOString().slice(0, 10);

const COLS: Array<{ key: keyof Lawyer; label: string }> = [
  { key: 'cases', label: 'قضايا' },
  { key: 'sessions', label: 'جلسات' },
  { key: 'attended', label: 'حضر' },
  { key: 'delegated', label: 'أناب' },
  { key: 'absent', label: 'غاب' },
  { key: 'decisions', label: 'قرارات' },
  { key: 'adjourned', label: 'تأجيلات' },
  { key: 'tasks', label: 'مهام' },
  { key: 'tasksDone', label: 'أُنجزت' },
  { key: 'tasksOverdue', label: 'متأخرة' },
  { key: 'deadlinesMet', label: 'مواعيد في وقتها' },
  { key: 'deadlinesMissed', label: 'مواعيد فاتت' },
];

export function LawyersReport() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Data>(`/reports/lawyers?from=${from}&to=${to}`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold text-[var(--text-muted)]">
            من
            <DateField className="mt-1" value={from} onChange={setFrom} label="من تاريخ" />
          </label>
          <label className="text-xs font-semibold text-[var(--text-muted)]">
            إلى
            <DateField className="mt-1" value={to} onChange={setTo} label="إلى تاريخ" />
          </label>
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw size={15} aria-hidden /> تحديث
          </Button>
          {data?.included ? (
            <span className="text-xs text-[var(--text-muted)]">
              داخل التقرير: {[
                ['cases', 'القضايا'],
                ['sessions', 'الجلسات'],
                ['tasks', 'المهام'],
                ['deadlines', 'المواعيد'],
              ]
                .filter(([k]) => data.included?.[k])
                .map(([, label]) => label)
                .join(' — ') || '—'}
            </span>
          ) : null}
        </div>
      </Card>

      {error ? <div role="alert" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div> : null}
      {data === null && !error ? <Spinner label="جارٍ تحميل تقرير المحامين…" /> : null}

      {data ? (
        <Card pad={false}>
          <div className="p-4 md:p-5">
            <CardHeader
              title="المحامون"
              subtitle={`من ${d(data.range.from)} إلى ${d(data.range.to)} — ${data.totals.lawyers === 1 ? 'محامي واحد' : `${arNum(data.totals.lawyers)} محامي`} في التقرير.`}
              icon={Users}
            />
          </div>
          <div className="overflow-x-auto">
            <Table
              columns={[{ key: 'name', label: 'المحامي' }, ...COLS.map((c) => ({ key: c.key as string, label: c.label }))]}
              empty="مفيش صفوف للمحامين في الفترة دي — وسّع الفترة أو راجع التواريخ."
            >
              {data.lawyers.map((row) => (
                <tr key={row.id} className="border-t border-[var(--border)]">
                  <td className="px-3 py-2 font-semibold whitespace-nowrap">{row.name ?? '—'}</td>
                  {COLS.map((c) => (
                    <td key={c.key as string} className="px-3 py-2 tabular-nums">{arNum(Number(row[c.key] ?? 0))}</td>
                  ))}
                </tr>
              ))}
            </Table>
          </div>
          {data.lawyers.length ? (
            <div className="border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--text-muted)]">
              الإجمالي: قضايا {arNum(data.totals.cases)} — جلسات {arNum(data.totals.sessions)} — حضور {arNum(data.totals.attended)} — قرارات{' '}
              {arNum(data.totals.decisions)} — مهام متأخرة {arNum(data.totals.tasksOverdue)} — مواعيد فاتت {arNum(data.totals.deadlinesMissed)}
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
