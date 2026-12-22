'use client';

// التقرير المالي: كل رقم بيجي من GET /api/reports/financial — مفيش رقم محسوب
// في الشاشة. الفترة بتتغير من فوق، والخادم بيرجّع التجميعات جاهزة (شهور، قضايا،
// موكلين، محامين). القايمة الفاضية بتقول إن الفترة مالهاش حركة، مش إن مفيش فلوس.

import { DateField } from '@/components/DateField';
import { useCallback, useEffect, useState } from 'react';
import { Wallet, RefreshCw } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { money, d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Card, CardHeader, Table, Button } from '@/components/ds';
import { Spinner } from '@/components/ui';

type Money = { fees: string; paid: string; overdue: string; expenses: string; disbursed: string; outstanding: string };
type Row = { id?: string | null; label?: string | null; money: Money };
type Data = {
  range: { from: string; to: string };
  currency?: string | null;
  totals: Money;
  net?: string | null;
  months: Array<{ month: string; fees: string; paid: string; expenses: string; disbursed: string }>;
  byCase: Row[];
  byClient: Row[];
  byLawyer: Row[];
};

const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const today = () => new Date().toISOString().slice(0, 10);

// اسم الشهر بالعربي وسنة بأرقام عربية-هندية، زي باقي التواريخ على الشاشة.
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
// سنة بأرقام عربية-هندية من غير فاصل آلاف: «٢٠٢٦» مش «٢٬٠٢٦».
const yearAr = (y: string) => y.replace(/\d/g, (c) => AR_DIGITS[Number(c)]);
function monthLabel(m: string): string {
  const [y, mo] = m.split('-');
  const name = AR_MONTHS[Number(mo) - 1];
  return name ? `${name} ${yearAr(y)}` : m;
}

export function FinancialReport() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Data>(`/reports/financial?from=${from}&to=${to}`));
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
          {data?.currency ? <span className="text-xs text-[var(--text-muted)]">العملة: {data.currency}</span> : null}
        </div>
      </Card>

      {error ? <div role="alert" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div> : null}
      {data === null && !error ? <Spinner label="جارٍ تحميل التقرير المالي…" /> : null}

      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {[
              { label: 'الأتعاب', v: data.totals.fees },
              { label: 'المحصّل', v: data.totals.paid },
              { label: 'المتأخر', v: data.totals.overdue },
              { label: 'المتبقي', v: data.totals.outstanding },
              { label: 'المصاريف', v: data.totals.expenses },
              { label: 'المدفوع منها', v: data.totals.disbursed },
            ].map((s) => (
              <Card key={s.label}>
                <div className="text-[11.5px] font-semibold text-[var(--text-muted)]">{s.label}</div>
                <div className="mt-1 text-[15px] font-bold text-[var(--text)]">{money(s.v)}</div>
              </Card>
            ))}
          </div>

          <Card pad={false}>
            <div className="p-4 md:p-5">
              <CardHeader title="الشهور" subtitle={`من ${d(data.range.from)} إلى ${d(data.range.to)} — التجميع من الخادم.`} icon={Wallet} />
            </div>
            <Table
              columns={[
                { key: 'm', label: 'الشهر' },
                { key: 'f', label: 'أتعاب' },
                { key: 'p', label: 'محصّل' },
                { key: 'e', label: 'مصاريف' },
                { key: 'd', label: 'مدفوع' },
              ]}
              empty="مفيش حركة مالية في الفترة دي."
            >
              {data.months.map((row) => (
                <tr key={row.month} className="border-t border-[var(--border)]">
                  <td className="px-3 py-2 font-semibold">{monthLabel(row.month)}</td>
                  <td className="px-3 py-2">{money(row.fees)}</td>
                  <td className="px-3 py-2">{money(row.paid)}</td>
                  <td className="px-3 py-2">{money(row.expenses)}</td>
                  <td className="px-3 py-2">{money(row.disbursed)}</td>
                </tr>
              ))}
            </Table>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            {[
              { title: 'حسب القضية', rows: data.byCase },
              { title: 'حسب الموكل', rows: data.byClient },
              { title: 'حسب المحامي', rows: data.byLawyer },
            ].map((block) => (
              <Card key={block.title} pad={false}>
                <div className="p-4"><CardHeader title={block.title} icon={Wallet} /></div>
                <Table
                  columns={[
                    { key: 'l', label: 'البند' },
                    { key: 'f', label: 'أتعاب' },
                    { key: 'p', label: 'محصّل' },
                    { key: 'o', label: 'متبقي' },
                  ]}
                  empty="مفيش صفوف في الفترة دي."
                >
                  {block.rows.map((row, i) => (
                    <tr key={`${row.id ?? 'none'}-${i}`} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2">{row.label ?? '—'}</td>
                      <td className="px-3 py-2">{money(row.money.fees)}</td>
                      <td className="px-3 py-2">{money(row.money.paid)}</td>
                      <td className="px-3 py-2">{money(row.money.outstanding)}</td>
                    </tr>
                  ))}
                </Table>
              </Card>
            ))}
          </div>
          {data.net ? <div className="text-xs text-[var(--text-muted)]">الصافي: {money(data.net)} — عدد صفوف الشهور: {arNum(data.months.length)}</div> : null}
        </>
      ) : null}
    </div>
  );
}
