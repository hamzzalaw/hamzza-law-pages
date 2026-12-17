'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d, dt, KIND_LABEL, money, PAY_METHOD } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';
import { FeeCreateForm, PaymentForm } from '@/components/FeeForms';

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

type Fee = {
  id: string;
  kind: string;
  title: string;
  amount: string;
  dueDate?: string | null;
  status: string;
  caseId?: string | null;
  caseNumber?: string | null;
  clientName?: string | null;
};

const FEE_STATUS: Record<string, string> = { UNPAID: 'مستحق', PARTIALLY_PAID: 'مدفوع جزئيًا', PAID: 'مدفوع', CANCELLED: 'ملغي' };

export default function FinancePage() {
  const [data, setData] = useState<Summary | null>(null);
  const [fees, setFees] = useState<Fee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [feeStatus, setFeeStatus] = useState('OPEN');

  const load = useCallback(async () => {
    try {
      const [summary, feeList] = await Promise.all([api<Summary>('/finance/summary'), api<{ items: Fee[] }>('/fees')]);
      setData(summary);
      setFees(feeList.items ?? []);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const t = data?.totals;

  // Fees a secretary is chasing: unpaid first, then the ones whose due date passed.
  const visibleFees = useMemo(() => {
    const rows = fees ?? [];
    const needle = q.trim();
    return rows
      .filter((f) => {
        if (feeStatus === 'OPEN' && f.status === 'PAID') return false;
        if (feeStatus === 'PAID' && f.status !== 'PAID') return false;
        if (!needle) return true;
        return [f.title, f.caseNumber, f.clientName].filter(Boolean).some((v) => String(v).includes(needle));
      })
      .slice()
      .sort((a, b) => {
        const paidA = a.status === 'PAID' ? 1 : 0;
        const paidB = b.status === 'PAID' ? 1 : 0;
        if (paidA !== paidB) return paidA - paidB;
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      });
  }, [fees, q, feeStatus]);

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

          <section className="card card-pad">
            <h2 className="h-title mb-3">بند مالي جديد</h2>
            <FeeCreateForm onDone={load} />
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">البنود</h2>
              <span className="muted">{fees ? `${visibleFees.length} من ${fees.length} بند` : '…'}</span>
            </div>
            <div className="card-pad grid gap-2 sm:grid-cols-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} className="input sm:col-span-2" placeholder="ابحث في البيان أو القضية أو الموكل…" />
              <select value={feeStatus} onChange={(e) => setFeeStatus(e.target.value)} className="input">
                <option value="OPEN">اللي لسه متحصّلش</option>
                <option value="PAID">المدفوعة</option>
                <option value="ALL">الكل</option>
              </select>
            </div>
            {fees === null ? <Spinner /> : fees.length === 0 ? <Empty>مفيش بنود مسجلة.</Empty> : visibleFees.length === 0 ? <Empty>مفيش بنود مطابقة للفلتر.</Empty> : (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr><th>البيان</th><th>النوع</th><th>القضية</th><th>المبلغ</th><th>الحالة</th><th>الاستحقاق</th><th /></tr>
                  </thead>
                  <tbody>
                    {visibleFees.map((f) => (
                      <tr key={f.id}>
                        <td className="max-w-[18rem] truncate font-semibold">{f.title}</td>
                        <td className="whitespace-nowrap text-xs">{KIND_LABEL[f.kind] ?? f.kind}</td>
                        <td className="whitespace-nowrap">{f.caseNumber ?? '—'}</td>
                        <td className="whitespace-nowrap font-semibold">{money(f.amount)}</td>
                        <td className="whitespace-nowrap"><span className={`pill ${f.status === 'PAID' ? 'pill-gold' : f.status === 'UNPAID' ? 'pill-red' : ''}`}>{FEE_STATUS[f.status] ?? f.status}</span></td>
                        <td className={`whitespace-nowrap text-xs ${f.dueDate && f.status !== 'PAID' && new Date(f.dueDate).getTime() < Date.now() ? 'font-semibold text-danger' : ''}`}>
                          {f.dueDate ? d(f.dueDate) : '—'}
                        </td>
                        <td className="whitespace-nowrap">{f.status !== 'PAID' ? <PaymentForm feeId={f.id} onDone={load} /> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
