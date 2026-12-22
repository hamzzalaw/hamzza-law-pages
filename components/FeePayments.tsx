'use client';

// دفعات البند المالي: سجل كامل مع الاعتماد/الرفض/المرتجع للمدير فقط.
// القيد العكسي بيظهر مربوط بأصله، والأصل بيفضل في السجل.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d, dt, money } from '@/lib/format';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/components/auth';
import { can } from '@/lib/permissions';

export type Payment = {
  id: string;
  amount: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  receiptNo?: string | null;
  paidAt?: string | null;
  recordedByName?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectedReason?: string | null;
  reversesPaymentId?: string | null;
  reversedByPaymentId?: string | null;
};

export const PAY_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'بانتظار الاعتماد', cls: 'pill-gold' },
  APPROVED: { label: 'معتمدة', cls: 'pill-green' },
  REJECTED: { label: 'مرفوضة', cls: 'pill-red' },
};

export function FeePayments({ feeId, onChanged }: { feeId: string; onChanged?: () => void }) {
  const { me } = useAuth();
  // الاعتماد صلاحية، مش دور: `financial:approve` من `/auth/me.permissions`.
  const isAdmin = can(me?.permissions, 'financial:approve');
  const [data, setData] = useState<{ fee: { amount: string; paid: string }; items: Payment[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonFor, setReasonFor] = useState<{ id: string; kind: 'reject' | 'reverse' } | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<{ fee?: { amount: string; paid: string } | null; items?: Payment[] }>(`/fees/${feeId}/payments`);
      // الخادم بيرجّع `{fee, items}`. أي شكل تاني (مصفوفة مثلًا) كان بيوقع الصفحة
      // كلها على حد الخطأ: «الصفحة محتاجة تحميل من جديد» على شاشة المالية.
      if (!res || !res.fee) {
        setError('رد غير متوقع من الخادم على دفعات البند — جرّب تحديث الصفحة.');
        return;
      }
      setData({ fee: res.fee, items: Array.isArray(res.items) ? res.items : [] });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [feeId]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(paymentId: string, kind: 'approve' | 'reject' | 'reverse', why?: string) {
    setBusyId(paymentId);
    setError(null);
    try {
      await api(`/fees/${feeId}/payments/${paymentId}/${kind}`, { body: kind === 'approve' ? {} : { reason: why } });
      setReasonFor(null);
      setReason('');
      await load();
      onChanged?.();
    } catch (e) {
      // رسالة الخادم بتتعرض زي ما هي.
      setError(errorText(e));
    } finally {
      setBusyId(null);
    }
  }

  if (error && !data) return <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div>;
  if (!data) return <Spinner />;

  const byId = new Map(data.items.map((p) => [p.id, p]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-[12.5px]">
        <span className="rounded-[var(--radius-sm)] bg-[var(--surface-sunken)] px-2 py-1">المبلغ: <b>{money(data.fee.amount)}</b></span>
        <span className="rounded-[var(--radius-sm)] bg-[var(--surface-sunken)] px-2 py-1">المحصّل المعتمد: <b>{money(data.fee.paid)}</b></span>
      </div>

      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-[12px] text-danger">{error}</div> : null}

      {data.items.length === 0 ? (
        <p className="py-3 text-center text-[12.5px] text-[var(--text-muted)]">مفيش دفعات مسجلة على البند ده.</p>
      ) : (
        <ul className="space-y-2">
          {data.items.map((p) => {
            const st = PAY_STATUS[p.status] ?? { label: p.status, cls: '' };
            const reversedBy = p.reversedByPaymentId ? byId.get(p.reversedByPaymentId) : null;
            const reverses = p.reversesPaymentId ? byId.get(p.reversesPaymentId) : null;
            const negative = Number(p.amount) < 0;
            return (
              <li key={p.id} className="rounded-[var(--radius)] border p-2.5" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`num text-[13px] font-bold ${negative ? 'text-danger' : 'text-[var(--text)]'}`}>{money(p.amount)}</span>
                  <span className={`pill ${st.cls}`}>{st.label}</span>
                  {p.receiptNo ? <span className="text-[11.5px] text-[var(--text-muted)]">إيصال {p.receiptNo}</span> : null}
                  <span className="text-[11.5px] text-[var(--text-subtle)]">{p.paidAt ? dt(p.paidAt) : ''}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                  {p.recordedByName ? <span>سجّلها {p.recordedByName}</span> : null}
                  {p.approvedByName ? <span>اعتمدها {p.approvedByName}{p.approvedAt ? ` — ${d(p.approvedAt)}` : ''}</span> : null}
                  {p.rejectedReason ? <span className="text-danger">سبب الرفض: {p.rejectedReason}</span> : null}
                  {reverses ? <span>قيد عكسي للدفعة {reverses.receiptNo ?? reverses.id.slice(0, 6)} بمبلغ {money(reverses.amount)}</span> : null}
                  {reversedBy ? <span className="text-danger">معكوسة بقيد {reversedBy.receiptNo ?? reversedBy.id.slice(0, 6)}</span> : null}
                </div>

                {isAdmin ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {p.status === 'PENDING' ? (
                      <>
                        <button type="button" className="btn-ghost h-11 px-2 text-[11.5px]" disabled={busyId === p.id} onClick={() => act(p.id, 'approve')}>
                          اعتماد
                        </button>
                        <button type="button" className="btn-err h-11 px-2 text-[11.5px]" disabled={busyId === p.id} onClick={() => { setReasonFor({ id: p.id, kind: 'reject' }); setReason(''); }}>
                          رفض
                        </button>
                      </>
                    ) : null}
                    {p.status === 'APPROVED' && !p.reversedByPaymentId ? (
                      <button type="button" className="btn-ghost h-11 px-2 text-[11.5px]" disabled={busyId === p.id} onClick={() => { setReasonFor({ id: p.id, kind: 'reverse' }); setReason(''); }}>
                        قيد عكسي
                      </button>
                    ) : null}
                    {reasonFor?.id === p.id ? (
                      <span className="flex w-full items-center gap-1.5">
                        <input
                          className="input h-11 text-[12px]"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder={reasonFor.kind === 'reject' ? 'سبب الرفض (إلزامي)' : 'سبب القيد العكسي (إلزامي)'}
                          aria-label="السبب"
                        />
                        <button
                          type="button"
                          className="btn-primary h-11 px-2 text-[11.5px]"
                          disabled={!reason.trim() || busyId === p.id}
                          onClick={() => act(p.id, reasonFor.kind, reason.trim())}
                        >
                          تأكيد
                        </button>
                        <button type="button" className="btn-ghost h-11 px-2 text-[11.5px]" onClick={() => setReasonFor(null)}>
                          إلغاء
                        </button>
                      </span>
                    ) : null}
                  </div>
                ) : p.status === 'PENDING' ? (
                  // الاعتماد للمدير بس (الخادم بيرد ٤٠٣ «اعتماد الصرف للمدير بس»).
                  // بنقولها هنا بدل ما نسيب الزرار ظاهر وياخد خطأ، أو نسيب الدفعة بلا تفسير.
                  <p className="mt-1.5 text-[11.5px] text-[var(--warning-ink)]">
                    مستنية اعتماد المدير — اعتماد الصرف مش من صلاحيتك، والمبلغ مش بيتحسب في المدفوع قبل الاعتماد.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
