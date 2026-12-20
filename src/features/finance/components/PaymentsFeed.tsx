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
};

const METHOD: Record<string, string> = { CASH: 'نقدي', BANK: 'بنك', TRANSFER: 'تحويل', CHEQUE: 'شيك' };

export function PaymentsFeed({ payments }: { payments: Payment[] }) {
  if (payments.length === 0) {
    return <EmptyState icon="₪" title="مفيش دفعات مسجلة" body="أول ما تتسجل دفعة على أي بند، هتظهر هنا برقم إيصالها." />;
  }

  const items: TimelineItem[] = payments.slice(0, 12).map((p) => ({
    key: p.id,
    tone: 'ok',
    title: egp(p.amount),
    meta: dateTime(p.paidAt),
    body: (
      <span title={rawHint(p.method, METHOD)}>
        {p.feeTitle ?? 'دفعة'}
        {p.caseNumber ? ` — قضية ${p.caseNumber}` : ''}
        {p.clientName ? ` — ${p.clientName}` : ''}
        {p.receiptNo ? ` — إيصال ${p.receiptNo}` : ''}
        {p.method ? ` — ${orUnknown(p.method, METHOD)}` : ''}
      </span>
    ),
  }));

  return (
    <div>
      <Timeline items={items} />
      {payments.length > 12 ? (
        <div style={{ padding: '10px 18px 14px', fontSize: 12, color: 'var(--muted)' }}>بنعرض آخر 12 دفعة من {num(payments.length)}.</div>
      ) : null}
    </div>
  );
}
