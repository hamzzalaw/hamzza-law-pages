'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d, dt, KIND_LABEL, money, moneyOr, PAY_METHOD } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';
import { Drawer } from '@/components/ds';
import { DataTable, type Col } from '@/components/DataTable';
import { FeeCreateForm, PaymentForm } from '@/components/FeeForms';
import { FeePayments } from '@/components/FeePayments';

type Summary = {
  totals: { feesTotal?: string | null; paidTotal?: string | null; unpaidFees?: number | null; unpaidTotal?: string | null; remainingTotal?: string | null; pendingTotal?: string | null; pendingCount?: number | null };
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

// المفاتيح زي ما الخادم بيرجّعها بالحرف (عقد /api/fees).
type Fee = {
  id: string;
  title: string;
  // المالية ممكن تغيب كليًا لغير المدير: الخادم بيشيل الحقول، مش بيبعتها صفر.
  amount?: string | null;
  paid?: string | null;
  remaining?: string | null;
  pendingTotal?: string | null;
  pendingCount?: number | null;
  clientName?: string | null;
  caseType?: string | null;
  lastPaymentAt?: string | null;
  lastPaymentAmount?: string | null;
  status: string;
  dueDate?: string | null;
  kind: string;
  description?: string | null;
  caseId?: string | null;
  clientId?: string | null;
};

const FEE_STATUS: Record<string, { label: string; cls: string }> = {
  UNPAID: { label: 'مستحق', cls: 'pill-red' },
  PARTIAL: { label: 'مدفوع جزئيًا', cls: 'pill-gold' },
  PAID: { label: 'مدفوع', cls: 'pill-green' },
  PENDING: { label: 'بانتظار الاعتماد', cls: 'pill-gold' },
  CANCELLED: { label: 'ملغي', cls: '' },
};

export default function FinancePage() {
  const [data, setData] = useState<Summary | null>(null);
  const [fees, setFees] = useState<Fee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [feeStatus, setFeeStatus] = useState('OPEN');
  const [showCancelled, setShowCancelled] = useState(false);
  const [openFee, setOpenFee] = useState<Fee | null>(null);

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

  const visibleFees = useMemo(() => {
    const rows = fees ?? [];
    const needle = q.trim();
    return rows.filter((f) => {
      if (f.status === 'CANCELLED' && !showCancelled) return false;
      if (feeStatus === 'OPEN' && (f.status === 'PAID' || f.status === 'CANCELLED')) return false;
      if (feeStatus === 'PAID' && f.status !== 'PAID') return false;
      if (feeStatus === 'PENDING' && f.status !== 'PENDING') return false;
      if (!needle) return true;
      return [f.title, f.clientName, f.caseType].filter(Boolean).some((v) => String(v).includes(needle));
    });
  }, [fees, q, feeStatus, showCancelled]);

  const cols: Col<Fee>[] = useMemo(
    () => [
      {
        id: 'title',
        label: 'البيان',
        sort: (f) => f.title,
        render: (f) => (
          <button type="button" className="text-right" onClick={() => setOpenFee(f)}>
            <span className="block font-semibold text-[var(--text)]">{f.title}</span>
            {f.description ? <span className="block text-[11px] text-[var(--text-subtle)]">{f.description}</span> : null}
          </button>
        ),
      },
      { id: 'client', label: 'الموكل', sort: (f) => f.clientName ?? null, render: (f) => <span className="text-xs">{f.clientName ?? '—'}</span> },
      { id: 'kind', label: 'النوع', nowrap: true, sort: (f) => KIND_LABEL[f.kind] ?? f.kind, render: (f) => <span className="text-xs">{KIND_LABEL[f.kind] ?? f.kind}</span> },
      { id: 'amount', label: 'المبلغ', nowrap: true, sort: (f) => Number(f.amount), render: (f) => <span className="num font-semibold">{moneyOr(f.amount)}</span> },
      { id: 'paid', label: 'المدفوع', nowrap: true, sort: (f) => Number(f.paid), render: (f) => <span className="num text-ok">{moneyOr(f.paid)}</span> },
      {
        id: 'pending',
        label: 'بانتظار الاعتماد',
        nowrap: true,
        sort: (f) => Number(f.pendingTotal),
        render: (f) =>
          Number(f.pendingTotal) > 0 ? (
            <span className="num font-semibold text-gold">
              {moneyOr(f.pendingTotal)}
              <span className="mr-1 text-[10.5px] text-[var(--text-subtle)]"> ({arNum(f.pendingCount ?? 0)})</span>
            </span>
          ) : (
            <span className="text-xs text-[var(--text-subtle)]">—</span>
          ),
      },
      {
        id: 'remaining',
        label: 'المتبقي',
        nowrap: true,
        defaultHidden: true,
        sort: (f) => Number(f.remaining),
        render: (f) => <span className="num text-xs">{moneyOr(f.remaining)}</span>,
      },
      {
        id: 'status',
        label: 'الحالة',
        nowrap: true,
        sort: (f) => FEE_STATUS[f.status]?.label ?? f.status,
        render: (f) => <span className={`pill ${FEE_STATUS[f.status]?.cls ?? ''}`}>{FEE_STATUS[f.status]?.label ?? f.status}</span>,
      },
      {
        id: 'due',
        label: 'الاستحقاق',
        nowrap: true,
        sort: (f) => (f.dueDate ? new Date(f.dueDate).getTime() : null),
        render: (f) => {
          const late = f.dueDate && f.status !== 'PAID' && new Date(f.dueDate).getTime() < Date.now();
          return <span className={`text-xs ${late ? 'font-semibold text-danger' : ''}`}>{f.dueDate ? d(f.dueDate) : '—'}</span>;
        },
      },
      {
        id: 'last',
        label: 'آخر دفعة',
        nowrap: true,
        defaultHidden: true,
        sort: (f) => (f.lastPaymentAt ? new Date(f.lastPaymentAt).getTime() : null),
        render: (f) => <span className="text-xs">{f.lastPaymentAt ? `${moneyOr(f.lastPaymentAmount)} · ${d(f.lastPaymentAt)}` : '—'}</span>,
      },
      {
        id: 'open',
        label: '',
        nowrap: true,
        render: (f) => (
          <div className="flex items-center gap-2">
            <button type="button" className="text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => setOpenFee(f)}>
              الدفعات
            </button>
            {f.status !== 'PAID' && f.status !== 'CANCELLED' ? <PaymentForm feeId={f.id} onDone={load} /> : null}
          </div>
        ),
      },
    ],
    [load]
  );

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المالية</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">الأتعاب والمصاريف</h1>
        <p className="muted mt-1">كل بند مربوط بقضية أو موكل، وكل دفعة بتمر على اعتماد المدير قبل ما تتحسب.</p>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {data === null && !error ? <div className="card"><Spinner /></div> : null}

      {data ? (
        <>
          {/* الإجماليات كلها من الخادم — مفيش جمع في الواجهة. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="card card-pad">
              <div className="muted">إجمالي الأتعاب</div>
              <div className="mt-1 text-2xl font-bold text-[var(--text)]">{moneyOr(t?.feesTotal)}</div>
              <div className="mt-1 text-xs text-[var(--text-subtle)]">جنيه</div>
            </div>
            <div className="card card-pad">
              <div className="muted">المحصّل المعتمد</div>
              <div className="mt-1 text-2xl font-bold text-ok">{moneyOr(t?.paidTotal)}</div>
              <div className="mt-1 text-xs text-[var(--text-subtle)]">دفعات معتمدة</div>
            </div>
            <div className="card card-pad">
              <div className="muted">بانتظار الاعتماد</div>
              <div className="mt-1 text-2xl font-bold text-gold">{moneyOr(t?.pendingTotal)}</div>
              <div className="mt-1 text-xs text-[var(--text-subtle)]">{arNum(t?.pendingCount ?? 0)} دفعة مستنية الاعتماد</div>
            </div>
            {/* اسم الكارت بيوصف حقل الخادم بالحرف: remainingTotal = الأتعاب ناقص المعتمد.
                unpaidTotal حاجة تانية (بنود حالتها UNPAID بس) ومش بيقراه الكارت ده. */}
            <div className="card card-pad">
              <div className="muted">المتبقي</div>
              <div className="mt-1 text-2xl font-bold text-warn">{moneyOr(t?.remainingTotal)}</div>
              <div className="mt-1 text-xs text-[var(--text-subtle)]">الأتعاب ناقص المحصّل المعتمد</div>
            </div>
          </div>

          <section className="card card-pad">
            <h2 className="h-title mb-3">بند مالي جديد</h2>
            <FeeCreateForm onDone={load} />
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="h-title">البنود</h2>
              <span className="muted text-xs">{fees ? `${arNum(visibleFees.length)} من ${arNum(fees.length)} بند` : '…'}</span>
            </div>
            <div className="card card-pad grid gap-2 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-[var(--text-muted)] sm:col-span-2">
                بحث
                <input className="input mt-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="البيان أو الموكل أو نوع القضية" />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-muted)]">
                حالة البند
                <select value={feeStatus} onChange={(e) => setFeeStatus(e.target.value)} className="input mt-1">
                  <option value="OPEN">لم يُحصّل بعد</option>
                  <option value="PENDING">بانتظار الاعتماد</option>
                  <option value="PAID">المدفوعة</option>
                  <option value="ALL">الكل</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] sm:col-span-3">
                <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />
                اعرض البنود الملغية
              </label>
            </div>

            {fees === null ? (
              <div className="card"><Spinner /></div>
            ) : (
              <DataTable
                storageKey="finance-fees"
                caption="البنود المالية"
                columns={cols}
                rows={visibleFees}
                rowKey={(f) => f.id}
                emptyNode={
                  fees.length === 0 ? (
                    <Empty title="لسه مفيش بنود مالية" hint="سجّل أول بند أتعاب أو مصروف من الفورم فوق، واربطه بقضية أو موكل." />
                  ) : (
                    <Empty title="مفيش بنود مطابقة للفلتر" hint="جرّب كلمة أوسع، أو غيّر حالة البند، أو اعرض الملغي." />
                  )
                }
                renderCard={(f) => (
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[var(--text)]">{f.title}</span>
                      <span className="num shrink-0 text-[13px] font-bold text-[var(--text)]">{moneyOr(f.amount)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                      <span>{KIND_LABEL[f.kind] ?? f.kind}</span>
                      <span>{f.clientName ?? 'بدون موكل'}</span>
                      <span className={`pill ${FEE_STATUS[f.status]?.cls ?? ''}`}>{FEE_STATUS[f.status]?.label ?? f.status}</span>
                      {Number(f.pendingTotal) > 0 ? <span className="font-semibold text-gold">بانتظار الاعتماد {moneyOr(f.pendingTotal)}</span> : null}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-[var(--text-subtle)]">
                      <span>المدفوع {moneyOr(f.paid)}</span>
                      <span>المتبقي {moneyOr(f.remaining)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" className="text-xs font-semibold text-[var(--accent-ink)]" onClick={() => setOpenFee(f)}>
                        الدفعات
                      </button>
                      {f.status !== 'PAID' && f.status !== 'CANCELLED' ? <PaymentForm feeId={f.id} onDone={load} /> : null}
                    </div>
                  </div>
                )}
              />
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">آخر الدفعات</h2>
              <span className="muted">{arNum(data.recentPayments.length)} دفعة</span>
            </div>
            {data.recentPayments.length === 0 ? (
              <div className="p-3"><Empty title="لسه مفيش دفعات" hint="أول دفعة تتسجل على أي بند هتظهر هنا بإيصالها." /></div>
            ) : (
              <div className="table-wrap">
                <table className="data" style={{ minWidth: 620 }}>
                  <thead>
                    <tr>
                      <th>الإيصال</th>
                      <th>البيان</th>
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
                        <td className="max-w-[14rem] truncate">{p.clientName ?? '—'}</td>
                        <td className="whitespace-nowrap font-semibold text-ok">{moneyOr(p.amount)}</td>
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

      <Drawer open={!!openFee} onClose={() => setOpenFee(null)} title={openFee ? `دفعات: ${openFee.title}` : 'الدفعات'}>
        {openFee ? <FeePayments feeId={openFee.id} onChanged={load} /> : null}
      </Drawer>
    </div>
  );
}
