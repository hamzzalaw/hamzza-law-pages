'use client';

import { useCallback } from 'react';
import { api } from '@/lib/api';
import { Card, LoadingRows, Notice, PageHeader, StatCard, styles as s } from '@/features/ui/kit';
import { egp, num } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';
import { FeeForm } from './components/FeeForm';
import { FeeTable, type Fee } from './components/FeeTable';
import { PaymentsFeed, type Payment } from './components/PaymentsFeed';
import { ExportButtons } from './components/ExportButtons';

type Summary = {
  totals?: { feesTotal?: string; paidTotal?: string; pendingTotal?: string; pendingCount?: number; remainingTotal?: string };
  byKind?: Array<{ kind: string; total: string; n: number }>;
  recentPayments?: Payment[];
};

// قيم `kind` في البرودكشن أربعة (اتأكدت من عقد /finance/summary على 0882729).
// الـfallback بيسيب أي قيمة جديدة تظهر بكودها بدل ما تختفي.
const KIND_LABEL: Record<string, string> = {
  FEE: 'أتعاب',
  EXPENSE: 'مصاريف',
  COURT_FEE: 'رسوم محكمة',
  EXPERT_DEPOSIT: 'أمانة خبير',
};

export function FinanceScreen() {
  const load = useCallback(async () => {
    const [summary, fees] = await Promise.all([api<Summary>('/finance/summary'), api<unknown>('/fees?limit=300').catch(() => null)]);
    return { summary, fees: listOf<Fee>(fees) };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);

  const summary = data?.summary;
  const fees = data?.fees ?? [];
  const totals = summary?.totals;
  const byKind = summary?.byKind ?? [];
  const payments = summary?.recentPayments ?? [];

  const outstanding = Number(totals?.remainingTotal ?? 0);
  const collected = Number(totals?.paidTotal ?? 0);
  const total = Number(totals?.feesTotal ?? 0);
  const collectedPct = total > 0 ? Math.min(100, Math.round((collected / total) * 100)) : 0;

  return (
    <div className={s.page}>
      <PageHeader
        kicker="المالية"
        title="الأتعاب والمصاريف"
        subtitle="كل بند مربوط بقضية أو موكل، وكل دفعة ليها رقم إيصال. الأرقام هنا من الخادم لحظة فتح الصفحة."
        actions={<ExportButtons path="/reports/financial/export" baseName="تقرير-مالي" />}
      />

      {error ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => reload()}>
              إعادة المحاولة
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}

      <div className={s.statGrid}>
        <StatCard
          label="إجمالي الأتعاب والمصاريف"
          value={loading ? '…' : egp(totals?.feesTotal)}
          hint="كل البنود المسجلة"
          tone="navy"
          icon="₪"
        />
        <StatCard
          label="المحصّل"
          value={loading ? '…' : egp(totals?.paidTotal)}
          hint={`${num(collectedPct)}% من الإجمالي`}
          tone="ok"
          icon="✓"
        />
        <StatCard
          label="المتبقي"
          value={loading ? '…' : egp(totals?.remainingTotal)}
          hint={`${num(totals?.pendingCount ?? 0)} بند لسه متحصّلش`}
          tone="warn"
          icon="◔"
        />
        <StatCard
          label="دفعات مسجلة"
          value={loading ? '…' : num(payments.length)}
          hint={payments[0]?.paidAt ? `آخر دفعة ${egp(payments[0].amount)}` : 'لسه مفيش دفعات'}
          tone="gold"
          icon="▦"
        />
      </div>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: '1fr' }}>
        <Card title="التوزيع على أنواع البنود">
          {loading ? (
            <LoadingRows rows={2} />
          ) : byKind.length === 0 ? (
            <Notice tone="info">مفيش بنود مسجلة لسه، فمفيش توزيع يتعرض.</Notice>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {byKind.map((k) => {
                const share = total > 0 ? Math.min(100, Math.round((Number(k.total) / total) * 100)) : 0;
                return (
                  <div key={k.kind}>
                    <div className={s.rowBetween} style={{ marginBottom: 6 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 700 }}>{KIND_LABEL[k.kind] ?? k.kind}</span>
                      <span className={s.num} style={{ fontSize: 13, color: 'var(--muted)' }}>
                        {egp(k.total)} · {num(k.n)} بند
                      </span>
                    </div>
                    <div className={s.bar}>
                      <div className={s.barFill} style={{ width: `${share}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="بند مالي جديد" aside={<span className={s.statHint}>بيتحفظ على الخادم فورًا</span>}>
          <FeeForm onDone={reload} />
        </Card>

        <FeeTable fees={fees} loading={loading} onPaid={reload} />

        <Card title="آخر الدفعات" bodyless>
          <PaymentsFeed payments={payments} />
        </Card>
      </div>

      {outstanding > 0 ? (
        <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
          المتبقي {egp(outstanding)} موزّع على البنود اللي لسه متحصّلتش. تصدير التقرير بيجيب نفس الأرقام في ملف Excel.
        </p>
      ) : null}
    </div>
  );
}
