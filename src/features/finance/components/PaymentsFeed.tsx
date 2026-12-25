'use client';

import { EmptyState, Timeline, type TimelineItem } from '@/features/ui/kit';
import { dateTime, egp, num } from '@/features/ui/format';
import { orUnknown, rawHint } from '../../ui/labels';

export type Payment = {
  id: string;
  amount: string;
  paidAt: string;
  method: string;
  receiptNo?: string | null;
  feeTitle?: string | null;
  caseNumber?: string | null;
  clientName?: string | null;
  feeId?: string | null;
  // الخادم بيرجّع الحالة على كل دفعة: PENDING لحد الاعتماد، وبعدها APPROVED/REJECTED.
  status?: string | null;
  approvedByName?: string | null;
  rejectedReason?: string | null;
};

const PAY_STATUS: Record<string, { label: string; tone: 'ok' | 'gold' | 'red' }> = {
  PENDING: { label: 'مستنية اعتماد', tone: 'gold' },
  APPROVED: { label: 'معتمدة', tone: 'ok' },
  REJECTED: { label: 'مرفوضة', tone: 'red' },
  REVERSED: { label: 'متلاشية', tone: 'red' },
};

const METHOD: Record<string, string> = { CASH: 'نقدي', BANK: 'بنك', TRANSFER: 'تحويل', CHEQUE: 'شيك' };

export function PaymentsFeed({ payments }: { payments: Payment[] | null }) {
  // null = الخادم مارجّعش الدفعات أصلًا. القايمة الفاضية معناها «مفيش»، ودي حاجة تانية.
  if (payments === null) {
    return (
      <EmptyState
        icon="₪"
        title="تعذّر تحميل الدفعات"
        body="الملخص وصل من غير قايمة الدفعات، فمش معروف إن كان فيه دفعات ولا لأ. أعد تحميل الصفحة قبل ما تعتمد على الرقم."
      />
    );
  }
  if (payments.length === 0) {
    return <EmptyState icon="₪" title="مفيش دفعات مسجلة" body="أول ما تتسجل دفعة على أي بند، هتظهر هنا برقم إيصالها." />;
  }

  const items: TimelineItem[] = payments.slice(0, 12).map((p) => {
    const st = p.status ? PAY_STATUS[p.status] : null;
    return {
      key: p.id,
      tone: p.status === 'PENDING' ? 'gold' : p.status === 'REJECTED' || p.status === 'REVERSED' ? 'red' : 'ok',
      title: egp(p.amount),
      meta: dateTime(p.paidAt),
      body: (
        <span title={rawHint(p.method, METHOD)}>
          {p.feeTitle ?? 'دفعة'}
          {p.caseNumber ? ` — قضية ${p.caseNumber}` : ''}
          {p.clientName ? ` — ${p.clientName}` : ''}
          {p.receiptNo ? ` — إيصال ${p.receiptNo}` : ''}
          {p.method ? ` — ${orUnknown(p.method, METHOD)}` : ''}
          {st ? ` — ${st.label}` : ''}
          {p.status === 'REJECTED' && p.rejectedReason ? ` (${p.rejectedReason})` : ''}
        </span>
      ),
    };
  });

  return (
    <div>
      <Timeline items={items} />
      {payments.length > 12 ? (
        <div style={{ padding: '10px 18px 14px', fontSize: 12, color: 'var(--muted)' }}>بنعرض آخر 12 دفعة من {num(payments.length)}.</div>
      ) : null}
    </div>
  );
}
