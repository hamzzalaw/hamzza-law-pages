'use client';

// فواتير الموكل: المستحق والمسدد والباقي، وحالة كل فاتورة جنب مبلغها.
//
// قاعدة الشاشة: **مبلغ من غير حالة دفع أسوأ من مفيش مبلغ**. فكل صف بيقول
// اتدفع كام، وفاضل كام، والحالة. المبالغ جاية من الـAPI كنصوص بدقة القاعدة،
// و`remaining` محسوبة في القاعدة مش هنا.

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, LoadingRows, Notice, Pill } from '@/features/ui/kit';
import { dateYMD, egp } from '@/features/ui/format';
import { counted } from '@/lib/ar';
import { getPortalToken, portalApi, portalErrorText, portalStatus } from '@/lib/portal-api';
import s from '../portal.module.css';

type Invoice = {
  id: string;
  kind: string | null;
  title: string | null;
  dueDate: string | null;
  status: string;
  amount: string;
  paid: string;
  remaining: string;
};

type Payment = { id: string; receiptNo: string | null; amount: string; paidAt: string; method: string | null; feeTitle: string | null };

const FEE_FORMS = { one: 'فاتورة', two: 'فاتورتين', few: 'فواتير', many: 'فاتورة' };
const PAY_FORMS = { one: 'دفعة', two: 'دفعتين', few: 'دفعات', many: 'دفعة' };

// طريقة الدفع جاية من الـAPI كـenum إنجليزي — الموكل مش لازم يشوفه.
const METHOD: Record<string, string> = {
  CASH: 'نقدي',
  BANK: 'تحويل بنكي',
  TRANSFER: 'تحويل بنكي',
  CARD: 'بطاقة',
  CHEQUE: 'شيك',
  CHECK: 'شيك',
  WALLET: 'محفظة إلكترونية',
};

const STATUS: Record<string, { label: string; tone: 'ok' | 'gold' | 'warn' | 'muted' | 'red' }> = {
  PAID: { label: 'مسددة', tone: 'ok' },
  PARTIAL: { label: 'مسددة جزئيًا', tone: 'gold' },
  UNPAID: { label: 'غير مسددة', tone: 'warn' },
  DUE: { label: 'مستحقة', tone: 'warn' },
  OVERDUE: { label: 'متأخرة', tone: 'red' },
  CANCELLED: { label: 'ملغية', tone: 'muted' },
};

export default function PortalInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [gated, setGated] = useState(false);

  const load = useCallback(async () => {
    if (!getPortalToken()) {
      setError('الجلسة مش مفتوحة. افتح الرابط اللي المكتب بعتهولك.');
      setInvoices([]);
      return;
    }
    try {
      const res = await portalApi<{ invoices?: Invoice[]; payments?: Payment[] }>('/portal/invoices');
      setInvoices(Array.isArray(res.invoices) ? res.invoices : []);
      setPayments(Array.isArray(res.payments) ? res.payments : []);
      setGated(false);
      setError(null);
    } catch (e) {
      if (portalStatus(e) === 403) {
        setGated(true);
        setInvoices([]);
        setError(null);
        return;
      }
      setError(portalErrorText(e));
      setInvoices([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (invoices === null) {
    return (
      <Card title="الفواتير">
        <LoadingRows rows={3} />
      </Card>
    );
  }

  if (gated) {
    return (
      <Card title="الفواتير لسه مش متاحة">
        <p className={s.lead}>المكتب لسه ما فعّلش مشاركة الفواتير معاك. ده اختيار المكتب مش عطل.</p>
        <p className={s.lead}>
          <Link href="/portal/cases">العودة لقضاياك</Link>
        </p>
      </Card>
    );
  }

  if (error) {
    return (
      <Card title="الفواتير">
        <Notice tone="error" action={<button type="button" className={s.docBtn} onClick={() => void load()}>إعادة المحاولة</button>}>
          {error}
        </Notice>
      </Card>
    );
  }

  return (
    <>
      <div>
        <div className={s.hello}>الحساب</div>
        <h1 className={s.h1}>فواتيري</h1>
        <p className={s.lead}>كل فاتورة جنبها المبلغ والمسدد والباقي وحالتها. المبالغ من حساب المكتب.</p>
      </div>

      {invoices.length === 0 ? (
        <EmptyState title="مفيش فواتير عليك" body="مفيش فاتورة مسجلة باسمك لحد دلوقتي. لو ده مش متوقع، كلّم المكتب." />
      ) : (
        <Card title={counted(invoices.length, FEE_FORMS)} bodyless>
          <div className={s.rows} style={{ padding: 14 }}>
            {invoices.map((f) => {
              const st = STATUS[f.status] ?? { label: f.status, tone: 'muted' as const };
              return (
                <div key={f.id} className={s.row}>
                  <div className={s.rowTop}>
                    <span className={s.rowSubject}>{f.title ?? 'فاتورة'}</span>
                    <Pill tone={st.tone}>{st.label}</Pill>
                  </div>
                  <div className={s.rowMeta}>
                    الإجمالي <strong>{egp(f.amount)}</strong> · اتدفع <strong>{egp(f.paid)}</strong> · فاضل{' '}
                    <strong>{egp(f.remaining)}</strong>
                  </div>
                  <div className={s.rowMeta}>{f.dueDate ? `الاستحقاق ${dateYMD(f.dueDate)}` : 'مفيش تاريخ استحقاق محدد'}</div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {payments.length > 0 ? (
        <Card title={`المدفوعات (${counted(payments.length, PAY_FORMS)})`} bodyless>
          <div className={s.rows} style={{ padding: 14 }}>
            {payments.map((p) => (
              <div key={p.id} className={s.row}>
                <div className={s.rowTop}>
                  <span className={s.rowSubject}>{egp(p.amount)}</span>
                  <span className={s.rowMeta}>{dateYMD(p.paidAt)}</span>
                </div>
                <div className={s.rowMeta}>
                  {[p.feeTitle, p.receiptNo ? `إيصال ${p.receiptNo}` : null, p.method ? (METHOD[p.method] ?? null) : null]
                    .filter(Boolean)
                    .join(' · ') || 'دفعة'}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
