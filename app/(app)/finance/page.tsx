'use client';

import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { dt, KIND_LABEL, money, PAY_METHOD } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';

type Summary = {
  totals: { feesTotal: string; paidTotal: string; unpaidFees: number; unpaidTotal: string };
  byKind: Array<{ kind: string; total: string; n: number }>;
  recentPayments: Array<{
    id: string;
    amount: string;
    paidAt: string;
    method: string;
    receiptNo?: string | null;
    feeTitle?: string | null;
    caseNumber?: string | null;
    clientName?: string | null;
  }>;
};

export default function FinancePage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<Summary>('/finance/summary')
      .then((res) => alive && setData(res))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

  const t = data?.totals;

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المالية</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">الأتعاب والمصاريف</h1>
        <p className="muted mt-1">كل بند مربوط بقضية أو موكل، وكل دفعة ليها رقم إيصال.</p>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {data === null && !error ? <div className="card"><Spinner /></div> : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="card card-pad">
              <div className="muted">إجمالي الأتعاب</div>
              <div className="mt-1 text-2xl font-bold text-navy">{money(t?.feesTotal)}</div>
              <div className="mt-1 text-xs text-slate-400">جنيه</div>
            </div>
            <div className="card card-pad">
              <div className="muted">المحصّل</div>
              <div className="mt-1 text-2xl font-bold text-ok">{money(t?.paidTotal)}</div>
              <div className="mt-1 text-xs text-slate-400">دفعات مسجلة</div>
            </div>
            <div className="card card-pad">
              <div className="muted">المتبقي</div>
              <div className="mt-1 text-2xl font-bold text-warn">{money(t?.unpaidTotal)}</div>
              <div className="mt-1 text-xs text-slate-400">{t?.unpaidFees ?? 0} بند لسه متحصّلش</div>
            </div>
            <div className="card card-pad">
              <div className="muted">دفعات مسجلة</div>
              <div className="mt-1 text-2xl font-bold text-gold">{data.recentPayments.length}</div>
              <div className="mt-1 text-xs text-slate-400">آخر الحركات</div>
            </div>
          </div>

          <section className="card overflow-hidden">
            <div className="border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">التوزيع</h2>
            </div>
            <div className="card-pad grid gap-3 sm:grid-cols-2">
              {data.byKind.length === 0 ? <Empty>مفيش بنود مسجلة.</Empty> : null}
              {data.byKind.map((k) => (
                <div key={k.kind} className="flex items-center justify-between rounded-lg border px-4 py-3" style={{ borderColor: 'var(--line)' }}>
                  <div>
                    <div className="font-semibold">{KIND_LABEL[k.kind] ?? k.kind}</div>
                    <div className="muted">{k.n} بند</div>
                  </div>
                  <div className="text-lg font-bold text-navy">{money(k.total)}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">آخر الدفعات</h2>
              <span className="muted">{data.recentPayments.length} دفعة</span>
            </div>
            {data.recentPayments.length === 0 ? (
              <Empty>مفيش دفعات مسجلة.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>الإيصال</th>
                      <th>البيان</th>
                      <th>القضية</th>
                      <th>الموكل</th>
                      <th>المبلغ</th>
                      <th>الطريقة</th>
                      <th>التاريخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="whitespace-nowrap font-semibold">{p.receiptNo ?? '—'}</td>
                        <td className="max-w-[18rem] truncate">{p.feeTitle ?? '—'}</td>
                        <td className="whitespace-nowrap">{p.caseNumber ?? '—'}</td>
                        <td className="max-w-[14rem] truncate">{p.clientName ?? '—'}</td>
                        <td className="whitespace-nowrap font-semibold text-ok">{money(p.amount)}</td>
                        <td className="whitespace-nowrap text-xs">{PAY_METHOD[p.method] ?? p.method}</td>
                        <td className="whitespace-nowrap text-xs">{dt(p.paidAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
