'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '@/components/auth';
import { feeKindLabel } from '../kinds';
import { api, errorText } from '@/lib/api';
import { Card, ChipBar, Field, Notice, Pill, Sheet, styles as s } from '@/features/ui/kit';
import { dateOnlyUTC, egp, isOverdueDate, num } from '@/features/ui/format';
import { can } from '@/lib/permissions';

export type Fee = {
  id: string;
  kind: string;
  title: string;
  amount: string;
  /** من الخادم — الرقم اللي اتدفع على البند. مش موجود = مش بنعرضه. */
  paidTotal?: string | number | null;
  paid?: string | number | null;
  /** من الخادم — اللي فاضل على البند. مش بنحسبه في الواجهة. */
  remaining?: string | number | null;
  dueDate?: string | null;
  status: string;
  /** الليبل العربي من الخادم — نفس كلمة الـAPI، والشاشة تطبعها قبل أي خريطة محلية. */
  statusLabel?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  clientName?: string | null;
};

// القيم دي هي اللي الـAPI بيرجّعها فعلًا (FeeStatus في status.ts): PARTIAL وPENDING.
// الخريطة كانت مكتوبة PARTIALLY_PAID — قيمة موجودة في أمانة الخبير، مش في البند المالي —
// فالبند اللي دفع نصه كان بيتطبع «PARTIAL» إنجليزي وسط شاشة عربية.
const STATUS: Record<string, { label: string; tone: 'ok' | 'warn' | 'red' | 'muted' }> = {
  PAID: { label: 'مدفوع', tone: 'ok' },
  PARTIAL: { label: 'مدفوع جزئيًا', tone: 'warn' },
  PENDING: { label: 'مستني موافقة', tone: 'warn' },
  UNPAID: { label: 'مستحق', tone: 'red' },
  CANCELLED: { label: 'ملغي', tone: 'muted' },
};

// المدفوع على البند: الخادم بيرجّع `paidTotal` في تفاصيل البند و`paid` في القايمة.
// الاتنين من الخادم، ولو مش موجودين مفيش سطر — مش بنحسب صفر ولا بنخترع رقم.
function paidOf(f: Fee): string | null {
  const v = f.paidTotal ?? f.paid;
  if (v === undefined || v === null || v === '') return null;
  return String(v);
}

type Filter = 'open' | 'overdue' | 'paid' | 'general' | 'all';

export function FeeTable({
  fees,
  loading,
  failed = false,
  onPaid,
}: {
  fees: Fee[];
  loading: boolean;
  /** فشل تحميل البنود — بنخفي رسالة «مفيش بنود» عشان منقولش للمستخدم إن عنده صفر وهو عنده. */
  failed?: boolean;
  onPaid: () => void;
}) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const [paying, setPaying] = useState<Fee | null>(null);
  // إلغاء البند مش حذف: الخادم بيحوّل الحالة CANCELLED وبيسيب أثر. والزرار
  // بيظهر لصاحب `financial:approve` بس — نفس اللي الخادم بيحرس بيه.
  const { me } = useAuth();
  const canCancel = can(me?.permissions, 'financial:approve');
  const [canceling, setCanceling] = useState<Fee | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  async function cancelFee(fee: Fee) {
    setCancelBusy(true);
    setCancelError(null);
    try {
      await api(`/fees/${fee.id}`, { method: 'DELETE' });
      setCanceling(null);
      onPaid();
    } catch (err) {
      // رسالة الخادم العربية زي ما هي (409 = عليه دفعات أو ملغي أصلًا).
      setCancelError(errorText(err));
    } finally {
      setCancelBusy(false);
    }
  }

  const counts = useMemo(() => {
    const open = fees.filter((f) => f.status !== 'PAID' && f.status !== 'CANCELLED');
    return {
      open: open.length,
      overdue: open.filter((f) => isOverdueDate(f.dueDate)).length,
      paid: fees.filter((f) => f.status === 'PAID').length,
      // البند العام = الخادم رجّع `caseId: null`. لو الحقل مش موجود في الرد أصلاً
      // مفيش تصفية — الغياب «مش معروف»، مش «عام».
      general: fees.filter((f) => f.caseId === null).length,
      hasCaseId: fees.some((f) => f.caseId !== undefined),
      all: fees.length,
    };
  }, [fees]);

  const rows = useMemo(() => {
    const needle = q.trim();
    return fees
      .filter((f) => {
        if (filter === 'open') return f.status !== 'PAID' && f.status !== 'CANCELLED';
        if (filter === 'paid') return f.status === 'PAID';
        if (filter === 'overdue') return f.status !== 'PAID' && isOverdueDate(f.dueDate);
        if (filter === 'general') return f.caseId === null;
        return true;
      })
      .filter((f) => (needle ? [f.title, f.caseNumber, f.clientName].filter(Boolean).some((v) => String(v).includes(needle)) : true))
      .slice()
      .sort((a, b) => {
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      });
  }, [fees, q, filter]);

  return (
    <Card
      title="بنود الأتعاب والمصاريف"
      aside={
        <span className={s.statHint}>
          {loading ? 'جارٍ التحميل…' : failed ? 'مش متاح' : `${num(rows.length)} من ${num(fees.length)} بند`}
        </span>
      }
      bodyless
    >
      <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* في الفشل الشرائح بتعدّ صفر — «متحصّلش 0 · الكل 0» ادعاء إن مفيش بنود. */}
        {failed ? null : (
          <ChipBar<Filter>
            label="تصفية البنود"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'open', label: 'لسه متحصّلش', count: counts.open },
              { value: 'overdue', label: 'متأخر', count: counts.overdue },
              { value: 'paid', label: 'مدفوع', count: counts.paid },
              ...(counts.hasCaseId ? [{ value: 'general' as Filter, label: 'بنود عامة', count: counts.general }] : []),
              { value: 'all', label: 'الكل', count: counts.all },
            ]}
          />
        )}
        <input
          className={s.input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث بالبيان أو رقم القضية أو اسم الموكل"
          aria-label="بحث في البنود"
        />
      </div>

      {loading ? (
        <div style={{ padding: 18 }}>
          <div className={s.skel} style={{ width: '70%' }} />
        </div>
      ) : failed ? (
        // كان `null` — يعني صندوق فاضي تحت عنوان «الرسوم» من غير كلمة تقول ليه.
        <div style={{ padding: '8px 18px 18px' }}>
          <Notice tone="error">تعذّر تحميل بنود الرسوم — الجدول ده مش عارف فيه بنود ولا لأ.</Notice>
        </div>
      ) : rows.length === 0 ? (
        <div style={{ padding: '8px 18px 18px' }}>
          <Notice tone="info">
            {fees.length === 0 ? 'مفيش بنود مسجلة لسه. أضف أول بند من الفورم اللي فوق.' : 'مفيش بنود مطابقة للتصفية دي.'}
          </Notice>
        </div>
      ) : (
        <>
          <div className={s.tableWrap}>
            <table className={`${s.table} ${s.cardsOnPhone}`}>
              <thead>
                <tr>
                  <th>البيان</th>
                  <th>القضية / الموكل</th>
                  <th>المبلغ</th>
                  <th>الحالة</th>
                  <th>الاستحقاق</th>
                  <th aria-label="إجراء" />
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  // الليبل من الخادم الأول؛ ولو مش موجود مفيش كود خام في الشاشة.
                  const st = STATUS[f.status] ?? { label: f.statusLabel ?? 'حالة مش معروفة', tone: 'muted' as const };
                  const late = f.status !== 'PAID' && isOverdueDate(f.dueDate);
                  return (
                    <tr key={f.id}>
                      <td data-label="البيان">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <span style={{ fontWeight: 700 }}>{f.title}</span>
                          <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{feeKindLabel(f.kind)}</span>
                        </div>
                      </td>
                      <td data-label="القضية / الموكل">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <span className={s.num}>{f.caseNumber ?? '—'}</span>
                          {f.clientName ? <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{f.clientName}</span> : null}
                        </div>
                      </td>
                      <td data-label="المبلغ">
                        <div className={s.num} style={{ fontWeight: 700 }}>
                          {egp(f.amount)}
                        </div>
                        {paidOf(f) !== null ? (
                          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                            مدفوع {egp(paidOf(f) as string)}
                            {f.remaining !== undefined && f.remaining !== null ? ` · متبقي ${egp(String(f.remaining))}` : ''}
                          </div>
                        ) : null}
                      </td>
                      <td data-label="الحالة">
                        <div className={s.row} style={{ gap: 6 }}>
                          <Pill tone={st.tone}>{st.label}</Pill>
                          {late ? (
                            <Pill tone="red" dot>
                              متأخر
                            </Pill>
                          ) : null}
                        </div>
                      </td>
                      <td
                        data-label="الاستحقاق"
                        data-late={late ? 'true' : undefined}
                        className={late ? `${s.num} ${s.dangerText}` : s.num}
                      >
                        {f.dueDate ? dateOnlyUTC(f.dueDate) : '—'}
                      </td>
                      <td data-label="إجراء">
                        {f.status === 'PAID' || f.status === 'CANCELLED' ? (
                          <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>—</span>
                        ) : (
                          <div className={s.row} style={{ gap: 6 }}>
                            <button
                              type="button"
                              className={s.btnGhost}
                              style={{ padding: '0 12px', fontSize: 12.5 }}
                              onClick={() => setPaying(f)}
                            >
                              تسجيل دفعة
                            </button>
                            {canCancel ? (
                              <button
                                type="button"
                                className={s.btnGhost}
                                style={{ padding: '0 12px', fontSize: 12.5 }}
                                onClick={() => {
                                  setCancelError(null);
                                  setCanceling(f);
                                }}
                              >
                                إلغاء البند
                              </button>
                            ) : null}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* نفس الصفوف في شكل كارت على التليفون. */}
          <ul className={s.cards}>
            {rows.map((f) => {
              const st = STATUS[f.status] ?? { label: f.statusLabel ?? 'حالة مش معروفة', tone: 'muted' as const };
              const late = f.status !== 'PAID' && isOverdueDate(f.dueDate);
              const done = f.status === 'PAID' || f.status === 'CANCELLED';
              return (
                <li key={f.id} className={s.card}>
                  <div className={s.cardHead}>
                    <span style={{ fontWeight: 700 }}>{f.title}</span>
                    <Pill tone={st.tone}>{st.label}</Pill>
                  </div>
                  <div className={s.cardMeta}>
                    <span>{feeKindLabel(f.kind)}</span>
                    <span className={s.num}>{f.caseNumber ?? '—'}</span>
                    {f.clientName ? <span>{f.clientName}</span> : null}
                  </div>
                  <div className={s.cardAmount}>
                    <span className={s.num} style={{ fontWeight: 700 }}>
                      {egp(f.amount)}
                    </span>
                    {paidOf(f) !== null ? (
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        مدفوع {egp(paidOf(f) as string)}
                        {f.remaining !== undefined && f.remaining !== null ? ` · متبقي ${egp(String(f.remaining))}` : ''}
                      </span>
                    ) : null}
                    <span className={s.num} style={{ fontSize: 12, color: late ? 'var(--danger)' : 'var(--muted)' }}>
                      الاستحقاق {f.dueDate ? dateOnlyUTC(f.dueDate) : '—'}
                      {late ? ' · متأخر' : ''}
                    </span>
                  </div>
                  {done ? null : (
                    <div className={s.cardActions}>
                      <button type="button" className={s.btnGold} onClick={() => setPaying(f)}>
                        تسجيل دفعة
                      </button>
                      {canCancel ? (
                        <button
                          type="button"
                          className={s.btnGhost}
                          onClick={() => {
                            setCancelError(null);
                            setCanceling(f);
                          }}
                        >
                          إلغاء البند
                        </button>
                      ) : null}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {canceling ? (
        <SheetShell
          title="إلغاء البند المالي"
          description="ده مش حذف: البند بيفضل في السجل بحالة «ملغي»، ومش بيتشال من القاعدة."
          onClose={() => setCanceling(null)}
        >
          <div className="space-y-3">
            <p className="text-sm">
              هيتلغي البند <strong>{canceling.title}</strong> بمبلغ <strong>{egp(canceling.amount)}</strong>. لو عليه أي دفعة معتمدة أو
              معلّقة، الخادم هيرفض الإلغاء وهيطلب منك تعتمدها أو ترفضها الأول.
            </p>
            {cancelError ? (
              <div
                role="alert"
                className="rounded-lg border px-3 py-2 text-sm text-danger"
                style={{ borderColor: 'var(--danger)', background: 'var(--danger-bg)' }}
              >
                {cancelError}
              </div>
            ) : null}
            <div className={s.row} style={{ gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className={s.btnGhost} onClick={() => setCanceling(null)} disabled={cancelBusy}>
                رجوع
              </button>
              <button type="button" className="btn-gold" onClick={() => void cancelFee(canceling)} disabled={cancelBusy}>
                {cancelBusy ? 'جارٍ الإلغاء…' : 'أكّد إلغاء البند'}
              </button>
            </div>
          </div>
        </SheetShell>
      ) : null}

      {paying ? (
        <PaymentSheet
          fee={paying}
          onClose={() => setPaying(null)}
          onPaid={onPaid}
          onDone={() => {
            setPaying(null);
            onPaid();
          }}
        />
      ) : null}
    </Card>
  );
}

function PaymentSheet({
  fee,
  onClose,
  onDone,
  onPaid,
}: {
  fee: Fee;
  onClose: () => void;
  onDone: () => void;
  /** بيتنادى بعد نجاح الـPOST مباشرة، قبل ما المستخدم يقفل الشيت. */
  onPaid: () => void;
}) {
  const [amount, setAmount] = useState(String(Number(fee.amount) || ''));
  const [method, setMethod] = useState('CASH');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  // الإيصال الورقي اللي المكتب بياخده من العميل. الخادم بيولّد رقم داخلي لو الحقل فاضي —
  // الاتنين مش بديل عن بعض: المراجعة المالية بتتم بورقة في الإيد.
  const [paperReceipt, setPaperReceipt] = useState('');
  const [sentPaper, setSentPaper] = useState('');

  async function submit() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError('اكتب مبلغ أكبر من صفر.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const paper = paperReceipt.trim();
      const res = await api<{ receiptNo?: string }>(`/fees/${fee.id}/payments`, {
        body: paper ? { amount: value, method, receiptNo: paper } : { amount: value, method },
      });
      setSentPaper(paper);
      setReceipt(res?.receiptNo ?? '');
      // الملخص كان بيتحدّث بس لما المستخدم يدوس «تمام». لو قفل الشيت (X أو برّه)
      // الدفعة تكون اتسجلت والأرقام لسه قديمة — فيفتكرها ما اتسجلتش ويسجلها تاني.
      // بنحدّث فورًا بعد نجاح الـPOST.
      onPaid();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SheetShell title="تسجيل دفعة" description={`${fee.title} — ${egp(fee.amount)}`} onClose={onClose}>
      {receipt !== null ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Notice tone="ok">
            تم تسجيل الدفعة.
            {receipt ? ` إيصال النظام: ${receipt}.` : ''}
            {sentPaper ? ` الإيصال الورقي: ${sentPaper}.` : ''}
          </Notice>
          <button type="button" className={s.btnGold} onClick={onDone}>
            تمام
          </button>
        </div>
      ) : (
        <>
          <Field label="المبلغ المدفوع" id="pay-amount">
            <input
              id="pay-amount"
              className={s.input}
              type="number"
              min={1}
              step="0.01"
              inputMode="decimal"
              dir="ltr"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="طريقة الدفع" id="pay-method">
            <select id="pay-method" className={s.select} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="CASH">نقدي</option>
              <option value="BANK">بنك</option>
              <option value="TRANSFER">تحويل</option>
              <option value="CHEQUE">شيك</option>
            </select>
          </Field>
          <Field label="رقم الإيصال الورقي (اختياري)" id="pay-receipt" hint="لو سيبتها فاضية، النظام بيولّد رقم.">
            <input id="pay-receipt" className={s.input} dir="ltr" value={paperReceipt} onChange={(e) => setPaperReceipt(e.target.value)} />
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className={s.row} style={{ justifyContent: 'flex-end' }}>
            <button type="button" className={s.btnGhost} onClick={onClose} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={submit} disabled={busy}>
              {busy ? 'جارٍ التسجيل…' : 'حفظ الدفعة'}
            </button>
          </div>
        </>
      )}
    </SheetShell>
  );
}

function SheetShell({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Sheet open onClose={onClose} title={title} description={description}>
      {children}
    </Sheet>
  );
}
