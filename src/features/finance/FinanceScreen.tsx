'use client';

import { useCallback } from 'react';
import { api, tryApi } from '@/lib/api';
import { Card, EmptyState, LoadingRows, Notice, PageHeader, StatCard, styles as s } from '@/features/ui/kit';
import { egp, num } from '@/features/ui/format';
import { counted } from '@/lib/ar';
import { listOf, useResource } from '@/features/ui/use-resource';
import { feeKindLabel } from './kinds';
import { FeeForm } from './components/FeeForm';
import { FeeTable, type Fee } from './components/FeeTable';
import { PaymentsFeed, type Payment } from './components/PaymentsFeed';
import { FeePayments } from '@/components/FeePayments';
import { ExportButtons } from './components/ExportButtons';

type Summary = {
  totals?: { feesTotal?: string; paidTotal?: string; pendingTotal?: string; pendingCount?: number; remainingTotal?: string };
  byKind?: Array<{ kind: string; total: string; n: number }>;
  recentPayments?: Payment[];
};

export function FinanceScreen() {
  const load = useCallback(async () => {
    // الرسوم مسار ثانوي: فشله مش «مفيش رسوم» — بيتسجّل وبيتعرض في الجدول.
    // الغلاف بيرجّع `total` (عدد كل البنود مش الصفحة) — ومنه بنقول «عرض ٣ من ٢٠».
    // والسقف ٢٠٠، فمطلبهوش بـ٣٠٠ وانت متوقع ٣٠٠.
    const [summary, fees] = await Promise.all([api<Summary>('/finance/summary'), tryApi<unknown>('/fees?limit=200')]);
    const envelope = (fees.value ?? {}) as { total?: number };
    return {
      summary,
      fees: listOf<Fee>(fees.value),
      feesTotalCount: typeof envelope.total === 'number' ? envelope.total : null,
      feesFailed: !fees.ok,
    };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);

  const summary = data?.summary;
  const fees = data?.fees ?? [];
  const feesFailed = data?.feesFailed ?? false;
  const totals = summary?.totals;
  const byKind = summary?.byKind ?? [];
  // مفتاح ناقص مش قايمة فاضية: `?? []` بيحوّل «مش معروف» لـ«مفيش دفعات» — وده ادعاء
  // عن الفلوس. بنحتفظ بالفرق: null = مش معروف، [] = معروف ومفيش.
  const payments = summary?.recentPayments ?? null;
  const paymentList = payments ?? [];

  const outstanding = Number(totals?.remainingTotal ?? 0);
  const collected = Number(totals?.paidTotal ?? 0);
  const total = Number(totals?.feesTotal ?? 0);
  const collectedPct = total > 0 ? Math.min(100, Math.round((collected / total) * 100)) : 0;
  // الدفعة بتتسجل بحالة PENDING لحد ما تعتمد، والبند مش بيتحسب مدفوع قبل كده.
  // من غير السطر ده الشاشة بتقول «دفعة مسجلة» والمستخدم فاكر إن الفلوس اتحصّلت.
  const pendingPayments = paymentList.filter((p) => p.status === 'PENDING');

  // **الأرقام لازم تتقابل مع بعضها.** الملخص بيغطي كل بنود المكتب، والجدول بيعرض
  // اللي رجع من `/fees`. من غير السطر ده المكتب بيشوف «متبقي ٦٢٧٥٠» وتحته ٣ بنود
  // مجموعها ٧٤٠٠ ومفيش حاجة تقول ليه. الشاشة بتقول كام بند مش معروض، ولو العدد
  // مطابق والمجموع مختلف بتقول إن ده تناقض في البيانات — مش بتخبّيه.
  // العدد من غلاف `/fees` (`total`)، ولو مش موجود من ملخص الأنواع — والاتنين من الخادم.
  const summaryFeeCount = byKind.reduce((acc, k) => acc + Number(k.n || 0), 0);
  const serverFeeCount = data?.feesTotalCount ?? summaryFeeCount;
  const shownCount = fees.length;
  // الجمع بالقروش (أعداد صحيحة) مش float — «١٥٠٠.٠٠» نص من الخادم.
  const toCents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
  const shownTotalCents = fees.reduce((acc, f) => acc + toCents(f.amount), 0);
  const shownTotal = shownTotalCents / 100;
  const hiddenCount = Math.max(0, serverFeeCount - shownCount);
  const totalsMismatch = serverFeeCount > 0 && shownCount === serverFeeCount && shownTotalCents !== toCents(totals?.feesTotal);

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

      {/* في حالة الخطأ مفيش أرقام خالص. الصفر مش فراغ — المحامي بيقراه كرقم حقيقي. */}
      <div className={s.statGrid} style={error ? { display: 'none' } : undefined}>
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
          // المتبقي في الخادم مش بينقص بالدفعة اللي لسه تحت الاعتماد — بنقولها هنا
          // عشان الرقم الكبير يبقى له تفسير بدل ما المكتب يفتكره غلط.
          hint={Number(totals?.pendingTotal ?? 0) > 0 ? `مش محسوب فيه ${egp(totals?.pendingTotal)} تحت الاعتماد` : 'اللي لسه ما اتحصّلش'}
          tone="warn"
          icon="◔"
        />
        <StatCard
          label="تحت الاعتماد"
          value={loading ? '…' : egp(totals?.pendingTotal)}
          hint={
            (totals?.pendingCount ?? 0) > 0
              ? `${counted(totals?.pendingCount ?? 0, { one: 'دفعة', two: 'دفعتين', few: 'دفعات', many: 'دفعة' })} مستنية اعتماد المدير`
              : 'مفيش دفعات مستنية اعتماد'
          }
          tone="muted"
          icon="⏳"
        />
        <StatCard
          label="دفعات مسجلة"
          value={loading ? '…' : payments === null ? '—' : num(paymentList.length)}
          hint={
            pendingPayments.length > 0
              ? `${num(pendingPayments.length)} مستنية اعتماد`
              : payments === null
                ? 'الخادم مارجّعش الدفعات'
                : paymentList[0]?.paidAt
                  ? `آخر دفعة ${egp(paymentList[0].amount)}`
                  : 'لسه مفيش دفعات'
          }
          tone="gold"
          icon="▦"
        />
      </div>

      {pendingPayments.length > 0 ? (
        <Notice tone="warn">
          فيه {num(pendingPayments.length)} دفعة مسجّلة مستنية اعتماد — البند مش هيتحسب مدفوع والمتبقي مش هينزل قبل الاعتماد.
        </Notice>
      ) : null}

      {/* اعتماد الدفعات: الدفعة بتتسجل PENDING، وكانت مفيش شاشة تعتمدها خالص —
          فالبند يفضل غير مدفوع للأبد. الشيت ده هو الطريق الوحيد للاعتماد. */}
      {pendingPayments.filter((p) => p.feeId).length > 0 ? (
        <Card title="دفعات مستنية اعتماد">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pendingPayments
              .filter((p) => p.feeId)
              .map((p) => (
                <div key={p.id} style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                  <div className={s.rowMeta} style={{ marginBottom: 6 }}>
                    {egp(p.amount)} — {p.feeTitle ?? 'بند'} {p.receiptNo ? `· إيصال ${p.receiptNo}` : ''}
                  </div>
                  <FeePayments feeId={p.feeId as string} onChanged={reload} />
                </div>
              ))}
          </div>
        </Card>
      ) : null}

      {/* صندوق فاضي = ادعاء إن فيه حاجة. في حالة الخطأ الجسم كله بيختفي بعنوانه وإطاره. */}
      <div style={{ display: error ? 'none' : 'grid', gap: 16, gridTemplateColumns: '1fr' }}>
        <Card title="التوزيع على أنواع البنود">
          {loading ? (
            <LoadingRows rows={2} />
          ) : error ? null : byKind.length === 0 ? (
            <EmptyState title="مفيش بنود مسجلة" body="أول ما تتسجل أتعاب أو مصاريف على أي قضية، التوزيع هيظهر هنا." icon="₪" />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {byKind.map((k) => {
                const share = total > 0 ? Math.min(100, Math.round((Number(k.total) / total) * 100)) : 0;
                return (
                  <div key={k.kind}>
                    <div className={s.rowBetween} style={{ marginBottom: 6 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 700 }}>{feeKindLabel(k.kind)}</span>
                      <span className={s.num} style={{ fontSize: 13, color: 'var(--muted)' }}>
                        {egp(k.total)} — {num(k.n)} بند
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

        <FeeTable fees={fees} loading={loading} failed={!!error || feesFailed} onPaid={reload} />

        {loading || error || feesFailed ? null : (
          <Notice tone={totalsMismatch ? 'error' : 'info'}>
            {totalsMismatch
              ? `أرقام الملخص مش مطابقة لمجموع البنود: الجدول مجموعه ${egp(shownTotal)} والملخص ${egp(totals?.feesTotal)} — تناقض في البيانات، بلّغ الإدارة قبل ما تعتمد على الأرقام.`
              : hiddenCount > 0
                ? `البنود المحمّلة: ${num(shownCount)} من ${num(serverFeeCount)} بند — ${num(hiddenCount)} بند مش معروض هنا. مجموع المعروض ${egp(shownTotal)} من ${egp(totals?.feesTotal)}.`
                : `البنود المحمّلة: ${num(shownCount)} بند — مجموعها ${egp(shownTotal)}، ومطابق لإجمالي الملخص. (الجدول تحت بيتصفّى، والعدد المعروض دلوقتي مكتوب على شرائح التصفية.)`}
          </Notice>
        )}

        {error ? null : (
          <Card title="آخر الدفعات" bodyless>
            <PaymentsFeed payments={payments} />
          </Card>
        )}
      </div>

      {!error && outstanding > 0 ? (
        <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
          المتبقي {egp(outstanding)} موزّع على البنود اللي لسه متحصّلتش. تصدير التقرير بيجيب نفس الأرقام في ملف Excel.
        </p>
      ) : null}
    </div>
  );
}
