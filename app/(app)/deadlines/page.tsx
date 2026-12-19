'use client';

// Deadlines: one list of every legal deadline the signed-in user may see, with the server's
// own counters on top, filters, and the three actions that move a deadline forward —
// review, approve, and record the filing that closes it and stops its reminders.
//
// Every number on this page comes from the response's counters. Nothing here counts rows it
// happens to hold, so the header and the table can never disagree.

import { Fragment, useCallback, useEffect, useState } from 'react';
import { REVIEW_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import { api, ApiError, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Empty, Section, Spinner } from '@/components/ui';
import { CreateDeadlineForm, FilingForm, ReviewDeadlineForm } from '@/components/DeadlineForms';
import { DateField } from '@/components/DateField';
import { daysLeftText } from '@/lib/ar';

type Deadline = {
  id: string;
  caseId: string;
  caseNumber: string;
  caseYear: number;
  procedureKey: string;
  procedureNameAr?: string | null;
  startDate: string;
  endDate?: string | null;
  reviewStatus: string;
  phase: string;
  daysLeft: number | null;
  // الرقم المبدئي: الخادم بيحسبه لكن مفيش تنبيه عليه لحد الاعتماد.
  daysLeftProvisional?: number | null;
  holidayAdjusted: boolean;
  actionTakenAt: string | null;
  actionReference: string | null;
  dateStatus?: string | null;
  // حسم التاريخ: الخادم بيقول إن الميعاد مبدئي ولا نهائي، وليه.
  dateFinality?: string | null;
  dateFinalityLabel?: string | null;
  dateFinalityReason?: string | null;
  // تحذير قانون ١٧٤/٢٠٢٥ لأي ميعاد بعد أكتوبر ٢٠٢٧.
  lawNotice?: string | null;
  dateAuthoritative?: boolean | null;
  calculatedEndDate?: string | null;
  nearEstimatedHoliday?: boolean | null;
  nearEstimatedHolidayName?: string | null;
  ruleApproval?: {
    approvedAtCalculation?: boolean;
    approvedNow?: boolean;
    approvedAt?: string | null;
    approvedBy?: string | null;
    sourceText?: string | null;
    approvedSourceText?: string | null;
    stale?: boolean;
    needsRederivation?: boolean;
  } | null;
};

// A date is only as real as the rule behind it. Until a lawyer approves the rule
// the date is provisional: it is shown, but without a countdown and without a
// phase, because both would say «this date is settled» about a date nobody has
// signed off. `stale` is stronger: the rule changed after approval, so the
// approval no longer covers what it now says.
function provisional(row: Deadline): boolean {
  if (row.dateStatus) return row.dateStatus !== 'RULE_APPROVED' && row.dateStatus !== 'AMENDED' && row.dateStatus !== 'MANUAL';
  return row.dateAuthoritative === false;
}

function ruleLabel(row: Deadline): string | null {
  const text = row.ruleApproval?.sourceText ?? row.ruleApproval?.approvedSourceText ?? null;
  return text ? text : null;
}

type Response = {
  total: number;
  items: Deadline[];
  counters: { overdue: number; dueToday: number; dueSoon: number; awaitingReview: number };
  today: string;
};

const PHASE: Record<string, { label: string; className: string }> = {
  DRAFT: { label: 'مسودة', className: 'bg-ivory text-[var(--text)]/70 border-[var(--border)]' },
  UPCOMING: { label: 'قادم', className: 'bg-ivory text-[var(--text)]/70 border-[var(--border)]' },
  DUE_SOON: { label: 'قريب', className: 'bg-amber-50 text-amber-900 border-amber-200' },
  DUE_TODAY: { label: 'النهاردة', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  OVERDUE: { label: 'متأخر', className: 'bg-red-50 text-red-800 border-red-200' },
  DONE: { label: 'تم', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  CANCELLED: { label: 'ملغي', className: 'bg-[var(--surface-sunken)] text-[var(--text-muted)] border-[var(--border)]' },
};

const _REVIEW: Record<string, string> = {
  DRAFT: 'مسودة',
  CALCULATED: 'محسوب — محتاج مراجعة',
  UNDER_REVIEW: 'تحت المراجعة',
  APPROVED: 'معتمد',
  ACTION_TAKEN: 'اتنفذ',
  EXPIRED: 'فات',
  CANCELLED: 'ملغي',
};

// POST /api/deadlines/recompute is a preview until it is told to apply:
//   {apply:false} -> {apply:false, count, items[]}  (nothing is written)
//   {apply:true, ids:[...]} -> applies exactly those rows; a stale preview (the
//   list changed since) answers 409 and the user has to look again.
// The shape of `items[]` is NOT measured — the QA office never had a row that
// needed recomputing (approve now recomputes in its own transaction), so the
// preview here reports the count and whatever identifying fields a row carries,
// and never invents a field name it has not seen.
function RecomputeDeadlines({ onDone, open }: { onDone: () => Promise<void> | void; open: boolean }) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ count: number; items: Array<Record<string, unknown>> } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = useCallback(async (apply: boolean, ids: string[]) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ apply?: boolean; count?: number; items?: Array<Record<string, unknown>> }>(
        '/deadlines/recompute',
        { method: 'POST', body: apply ? { apply: true, ids } : { apply: false } },
      );
      if (apply) {
        setPreview(null);
        setNote(`اتعاد حساب ${res?.count ?? ids.length} ميعاد.`);
        await onDone();
      } else {
        setNote(null);
        setPreview({ count: res?.count ?? 0, items: res?.items ?? [] });
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setPreview(null);
        setErr('القايمة اتغيرت بعد المعاينة — اعرض المعاينة تاني قبل التطبيق.');
      } else setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }, [onDone]);

  useEffect(() => {
    if (open) void run(false, []);
  }, [open, run]);

  if (!open) return null;

  const ids = preview ? preview.items.map((it) => String(it.id ?? '')).filter(Boolean) : [];

  return (
    <div className="card card-pad space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">إعادة حساب المواعيد</div>
        <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => void run(false, [])}>
          {busy ? 'جارٍ الفحص…' : 'اعرض اللي محتاج إعادة حساب'}
        </button>
      </div>
      {preview ? (
        preview.count === 0 ? (
          <p className="muted text-sm">مفيش مواعيد محتاجة إعادة حساب.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm">
              {arNum(preview.count)} ميعاد محتاج إعادة حساب. المعاينة مش بتكتب حاجة.
            </p>
            <ul className="list-inside list-disc text-xs text-[var(--text)]/80">
              {preview.items.slice(0, 10).map((it, i) => (
                <li key={String(it.id ?? i)}>
                  {[it.caseNumber, it.caseYear, it.procedureNameAr]
                    .filter(Boolean)
                    .map(String)
                    .join(' · ') || String(it.id ?? '')}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn-gold btn-sm"
              disabled={busy || ids.length !== preview.count}
              onClick={() => void run(true, ids)}
            >
              {busy ? 'جارٍ التطبيق…' : 'طبّق على المعروض'}
            </button>
            {ids.length !== preview.count ? (
              <p className="text-xs text-danger">
                المعاينة مبعتتش ids لكل الصفوف — التطبيق متوقف لحد ما الخادم يرجّع المعرّفات.
              </p>
            ) : null}
          </div>
        )
      ) : null}
      {note ? <p className="text-sm font-semibold text-emerald-800">{note}</p> : null}
      {err ? <p className="text-sm text-danger">{err}</p> : null}
    </div>
  );
}

// A lawyer reads this column to decide what to do today, so it says the state in
// words: «متأخر ٥١ يوم», «باقي ١١ يوم», «النهاردة». The wording lives in lib/ar so
// every countdown on every screen agrees the noun the same way.
function daysText(days: number): string {
  return daysLeftText(days);
}

// Approving the rule is not the same as approving the date: a date computed
// before the approval stays provisional, so the panel says that plainly instead
// of letting a lawyer think the click settled it.
function ApproveRule({ row, onDone, onDeferred }: { row: Deadline; onDone: () => Promise<void> | void; onDeferred?: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ruleId, setRuleId] = useState<string | null>(null);

  useEffect(() => {
    api<{ items: Array<{ id: string; procedureKey: string; caseCategoryId?: string | null }> }>('/deadlines/rules')
      .then((res) => {
        const list = res.items ?? [];
        const match = list.find((r) => r.procedureKey === row.procedureKey) ?? null;
        setRuleId(match ? match.id : null);
      })
      .catch(() => setRuleId(null));
  }, [row.procedureKey]);

  async function approve() {
    if (!ruleId) return;
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      const res = await api<{
        rederived?: number;
        needsRederivation?: number;
        rederivationDeferred?: boolean;
      }>(`/deadlines/rules/${ruleId}/approve`, { method: 'POST', body: {} });
      const n = res?.rederived ?? res?.needsRederivation ?? 0;
      // The server recomputes the affected dates inside the approve transaction.
      // Past 100 deadlines it defers that work instead, and the UI has to run the
      // recompute itself — that branch is written but has never been exercised
      // (the QA office never has 100+ deadlines), so it is not claimed as measured.
      setNote(
        res?.rederivationDeferred
          ? `تم اعتماد القاعدة. المواعيد كتير (${n}) فالخادم أجّل إعادة الحساب — اضغط «إعادة حساب المواعيد» فوق.`
          : n > 0
            ? `تم اعتماد القاعدة، واتعاد حساب ${n} ميعاد بالقاعدة الجديدة.`
            : 'تم اعتماد القاعدة. مفيش مواعيد محتاجة إعادة حساب.',
      );
      if (res?.rederivationDeferred) onDeferred?.();
      setConfirm(false);
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <div className="font-semibold">{row.ruleApproval?.stale ? 'اعتماد القاعدة على نص سابق' : 'قاعدة غير معتمدة'}</div>
      <p className="mt-1">
        {row.ruleApproval?.stale
          ? row.ruleApproval?.needsRederivation
            ? 'اعتماد هذه القاعدة مسجّل على نص سابق، والنص الحالي مختلف. الخادم يطلب إعادة حساب المواعيد المحسوبة منها. إعادة الاعتماد غير متاحة الآن: الخادم يرفض اعتماد قاعدة معتمدة بالفعل.'
            : 'اعتماد هذه القاعدة مسجّل على نص سابق، والنص الحالي مختلف. الخادم لا يطلب إعادة حساب التاريخ. إعادة الاعتماد غير متاحة الآن: الخادم يرفض اعتماد قاعدة معتمدة بالفعل.'
          : 'حُسب هذا الميعاد من قاعدة لم يعتمدها محامٍ بعد، فالتاريخ غير نهائي ولا عدّاد أيام عليه.'}
        {ruleLabel(row) ? <> نص القاعدة الحالي: «{ruleLabel(row)}».</> : null}
      </p>
      {!ruleId ? (
        <p className="mt-1 text-[var(--text)]/60">هذه القاعدة غير موجودة في قائمة القواعد، فلا يمكن اعتمادها من هنا.</p>
      ) : confirm ? (
        <div className="mt-2 space-y-1">
          <p className="font-semibold">اعتماد القاعدة معناه إن محامي بيراجع نصها ومصدرها ويعتمدها أساس لحساب مواعيد زي دي. متأكد؟</p>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost text-amber-900" disabled={busy} onClick={approve}>
              {busy ? 'جارٍ الاعتماد…' : 'أيوه، اعتمد القاعدة'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setConfirm(false)}>
              إلغاء
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-ghost mt-2" onClick={() => setConfirm(true)}>
          اعتماد القاعدة
        </button>
      )}
      {note ? <p className="mt-2 font-semibold text-emerald-800">{note}</p> : null}
      {err ? <p className="mt-2 text-danger">{err}</p> : null}
    </div>
  );
}

export default function DeadlinesPage() {
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(true);
  const [overdue, setOverdue] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [recompute, setRecompute] = useState(false);
  // Filing a deadline takes it out of «المفتوحة بس», so the row the user just
  // acted on vanishes and the list reads as if the filing was lost. Keep a line
  // naming what happened, and let the user widen the filter himself.
  const [filed, setFiled] = useState<Array<{ id: string; caseNumber: string; caseYear: number; referenceNo: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (open) params.set('open', '1');
      if (overdue) params.set('overdue', '1');
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      params.set('limit', '200');
      setData(await api<Response>(`/deadlines?${params.toString()}`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [open, overdue, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h-title">المواعيد القانونية</h1>
        <Link className="btn" href="/cases">
          كل القضايا
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn-ghost btn-sm" onClick={() => setRecompute((v) => !v)}>
          {recompute ? 'إخفاء إعادة الحساب' : 'إعادة حساب المواعيد'}
        </button>
      </div>

      <RecomputeDeadlines open={recompute} onDone={load} />

      {data ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="card card-pad">
            <div className="muted text-xs">متأخرة</div>
            <div className="text-2xl font-bold text-red-700">{data.counters.overdue}</div>
          </div>
          <div className="card card-pad">
            <div className="muted text-xs">مستحقة النهاردة</div>
            <div className="text-2xl font-bold text-amber-800">{data.counters.dueToday}</div>
          </div>
          <div className="card card-pad">
            <div className="muted text-xs">قريبة</div>
            <div className="text-2xl font-bold text-amber-700">{data.counters.dueSoon}</div>
          </div>
          <div className="card card-pad">
            <div className="muted text-xs">محتاجة مراجعة</div>
            <div className="text-2xl font-bold text-[var(--text)]">{data.counters.awaitingReview}</div>
          </div>
        </div>
      ) : null}

      <Section title="فلترة">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
            المفتوحة بس
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} />
            المتأخرة بس
          </label>
          <label className="text-sm">
            من <DateField value={from} onChange={setFrom} className="inline-block" placeholder="من تاريخ" />
          </label>
          <label className="text-sm">
            إلى <DateField value={to} onChange={setTo} className="inline-block" placeholder="إلى تاريخ" />
          </label>
        </div>
      </Section>

      {filed.length > 0 ? (
        <div className="card card-pad flex flex-wrap items-center justify-between gap-3 border-emerald-300 bg-emerald-50/60">
          <div className="text-sm text-emerald-900">
            {(() => {
              const last = filed[filed.length - 1];
              return (
                <>
                  <span className="font-semibold">
                    تم تسجيل الإيداع على {last.caseNumber}/{last.caseYear}
                  </span>
                  {last.referenceNo ? ` — مرجع ${last.referenceNo}` : ''}. ونُقل الميعاد إلى المنفذة.
                </>
              );
            })()}
          </div>
          <div className="flex items-center gap-2">
            {open ? (
              <button
                className="btn btn-sm"
                onClick={() => {
                  setOpen(false);
                  setOverdue(false);
                }}
              >
                اعرض المنفذة
              </button>
            ) : null}
            <button className="btn-ghost btn-sm" onClick={() => setFiled([])}>
              إخفاء
            </button>
          </div>
        </div>
      ) : null}

      {loading && !data ? <Spinner label="جارٍ تحميل المواعيد…" /> : null}
      {error ? <Empty>{error}</Empty> : null}

      {data ? (
        <Section
          title={`${open ? 'المواعيد المفتوحة' : 'المواعيد'} (${arNum(data.total)})${
            filed.length > 0 && open ? ` — ومنها ${arNum(filed.length)} نُفّذ الآن` : ''
          }`}
          action={<span className="text-xs text-[var(--text)]/50">تاريخ اليوم {d(data.today)}</span>}
        >
          {data.items.length === 0 ? (
            <Empty>لا توجد مواعيد مطابقة للفلتر الحالي.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-right text-xs text-[var(--text)]/60">
                    <th className="p-2">القضية</th>
                    <th className="p-2">الإجراء</th>
                    <th className="p-2">الميعاد</th>
                    <th className="p-2">الحالة</th>
                    <th className="p-2">المراجعة</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => {
                    const phase = PHASE[row.phase] ?? PHASE.UPCOMING;
                    return (
                      <Fragment key={row.id}>
                        <tr className="border-t border-[var(--border)]">
                          <td className="p-2">
                            <Link className="font-semibold text-[var(--text)] hover:underline" href={`/cases/view?id=${row.caseId}`}>
                              {row.caseNumber}/{row.caseYear}
                            </Link>
                          </td>
                          <td className="p-2">{row.procedureNameAr ?? row.procedureKey}</td>
                          <td className="p-2" style={{ minWidth: 210 }}>
                            {/* التاريخ والشارة على سطر واحد مايتكسرش: الشارة جنب الرقم
                                نفسه مش على الهامش، عشان المحامي مايقراش الرقم على إنه نهائي. */}
                            <div className="flex flex-nowrap items-center gap-2" style={{ whiteSpace: 'nowrap' }}>
                            <span className={provisional(row) ? 'text-[var(--text)]/40' : ''}>{row.endDate ? d(row.endDate) : '—'}</span>
                            {/* حسم التاريخ جنب التاريخ نفسه، مش في هامش: الميعاد
                                «مبدئي — مش نهائي» مايتقريش كرقم نهائي. */}
                            {row.ruleApproval?.stale ? (
                              // The server froze the calculation; it did not rule that
                              // the superseded rule is still good law. «نهائي» would
                              // promise a legal certainty the system cannot give.
                              <span
                                className="rounded px-2 py-0.5 text-[11px] font-semibold"
                                style={{ border: '1px solid var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}
                              >
                                ثابت — محتاج مراجعة قانونية
                              </span>
                            ) : row.dateFinalityLabel ? (
                              <span
                                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  row.dateFinality === 'FINAL'
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'border-amber-300 bg-amber-50 text-amber-900'
                                }`}
                              >
                                {row.dateFinalityLabel}
                              </span>
                            ) : null}
                            </div>
                            {/* الميعاد غير المعتمد مش صف عادي: `daysLeft` بيفضل null
                                ومفيش تذكير بيتولد عليه، فالشارة دي بتقول للمحامي إن
                                النظام مش بيحسبله — الميعاد اللي بيضيع بيضيّع القضية. */}
                            {provisional(row) ? (
                              <div
                                className="mt-1 flex items-center rounded px-2.5 text-[12px] font-semibold"
                                style={{
                                  border: '1px solid var(--danger-border)',
                                  background: 'var(--danger-bg)',
                                  color: 'var(--danger)',
                                  minHeight: 32,
                                  paddingBlock: 6,
                                }}
                              >
                                <span style={{ lineHeight: 1.6 }}>محتاج اعتماد — مفيش تنبيه عليه لحد ما تعتمده</span>
                              </div>
                            ) : null}
                            {row.dateFinalityReason ? (
                              <div className="mt-1 text-[11px] text-[var(--text)]/60">{row.dateFinalityReason}</div>
                            ) : null}
                            {row.lawNotice ? (
                              <div className="mt-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">{row.lawNotice}</div>
                            ) : null}
                            {!provisional(row) && row.daysLeft !== null ? (
                              <span className={`ms-2 text-xs ${row.daysLeft < 0 ? 'font-semibold text-danger' : 'text-[var(--text)]/50'}`}>{daysText(row.daysLeft)}</span>
                            ) : null}
                            {/* الرقم المبدئي بيتعرض، لكن بشكل مختلف عن المعتمد: خط
                                متقطّع ولون باهت وجملة صريحة إنه مش عليه تنبيه. */}
                            {provisional(row) && typeof row.daysLeftProvisional === 'number' ? (
                              <span
                                className="ms-2 rounded border border-dashed border-amber-400 px-2 py-0.5 text-xs text-amber-900"
                                title="رقم مبدئي — مفيش تنبيه بيتولد عليه لحد ما تعتمد القاعدة"
                              >
                                {daysText(row.daysLeftProvisional)} — التاريخ لسه محتاج اعتماد
                              </span>
                            ) : null}
                            {row.holidayAdjusted && !provisional(row) ? (
                              <span className="ms-2 text-xs text-amber-800">
                                {row.calculatedEndDate && row.endDate && row.calculatedEndDate !== row.endDate
                                  ? `اتأجل من ${d(row.calculatedEndDate)} لـ ${d(row.endDate)} — عطلة مؤكدة`
                                  : 'اتحرك للعطلة'}
                              </span>
                            ) : null}
                            {row.nearEstimatedHoliday ? (
                              <div className="mt-1 text-[11px] text-amber-900">
                                قريب من عطلة متوقعة{row.nearEstimatedHolidayName ? ` (${row.nearEstimatedHolidayName})` : ''} — راجع الإعلان الرسمي. التاريخ ما اتحركش.
                              </div>
                            ) : null}
                            {provisional(row) ? (
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                {row.ruleApproval?.stale ? (
                                  <span
                                    className="rounded px-2 py-0.5 text-[11px] font-semibold"
                                    style={{ border: '1px solid var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}
                                  >
                                    اعتماد القاعدة على نص سابق
                                  </span>
                                ) : (
                                  <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">قاعدة غير معتمدة</span>
                                )}
                                {ruleLabel(row) ? <span className="text-[11px] text-[var(--text)]/50">القاعدة: {ruleLabel(row)}</span> : null}
                              </div>
                            ) : row.ruleApproval?.stale ? (
                              // The date is authored, so it stands on its own; only the
                              // rule behind it changed after approval, and that is a note.
                              <div
                                className="mt-1 rounded px-2 py-1.5 text-[11px]"
                                style={{ border: '1px solid var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}
                              >
                                <div className="font-semibold">اعتماد القاعدة على نص سابق — محتاج مراجعة قانونية</div>
                                <div className="mt-0.5" style={{ lineHeight: 1.7 }}>
                                  {row.ruleApproval?.approvedAt
                                    ? `الاعتماد سُجّل في ${d(row.ruleApproval.approvedAt)} على نص مختلف عن النص الحالي للقاعدة.`
                                    : 'الاعتماد سُجّل على نص مختلف عن النص الحالي للقاعدة.'}
                                  {row.ruleApproval?.needsRederivation
                                    ? ' الخادم يطلب إعادة حساب الميعاد.'
                                    : ' الخادم لا يطلب إعادة حساب الميعاد؛ الحساب محفوظ كما هو.'}
                                  {' إعادة الاعتماد غير متاحة الآن: الخادم يرفض اعتماد قاعدة معتمدة بالفعل.'}
                                </div>
                                {row.ruleApproval?.approvedSourceText ? (
                                  <div className="mt-1" style={{ lineHeight: 1.7 }}>
                                    النص المعتمد وقتها: «{row.ruleApproval.approvedSourceText}»
                                  </div>
                                ) : null}
                                {row.ruleApproval?.sourceText ? (
                                  <div className="mt-0.5" style={{ lineHeight: 1.7 }}>
                                    النص الحالي: «{row.ruleApproval.sourceText}»
                                  </div>
                                ) : null}
                              </div>
                            ) : null}
                          </td>
                          <td className="p-2">
                            {provisional(row) ? <span className="text-xs text-[var(--text)]/40">—</span> : <span className={`rounded border px-2 py-0.5 text-xs ${phase.className}`}>{phase.label}</span>}
                          </td>
                          <td className="p-2 text-xs text-[var(--text)]/70">{label(REVIEW_STATUS, row.reviewStatus)}</td>
                          <td className="p-2 text-end">
                            <button className="btn btn-sm" onClick={() => setExpanded(expanded === row.id ? null : row.id)}>
                              {expanded === row.id ? 'إغلاق' : row.actionTakenAt ? 'التفاصيل' : 'مراجعة / إيداع'}
                            </button>
                          </td>
                        </tr>
                        {expanded === row.id ? (
                          <tr className="border-t border-navy/5 bg-ivory/40">
                            <td className="p-3" colSpan={6}>
                              {row.actionTakenAt ? (
                                <p className="text-sm text-emerald-800">
                                  نُفّذ في {d(row.actionTakenAt)} {row.actionReference ? `— مرجع ${row.actionReference}` : ''}، وتذكيره موقوف.
                                </p>
                              ) : (
                                <div className="space-y-3">
                                  {provisional(row) ? <ApproveRule row={row} onDone={load} onDeferred={() => setRecompute(true)} /> : null}
                                  <ReviewDeadlineForm deadlineId={row.id} onDone={load} />
                                  <FilingForm
                                    deadlineId={row.id}
                                    onDone={load}
                                    onFiled={(info) =>
                                      setFiled((prev) => [
                                        ...prev.filter((f) => f.id !== row.id),
                                        { id: row.id, caseNumber: row.caseNumber, caseYear: row.caseYear, referenceNo: info.referenceNo },
                                      ])
                                    }
                                  />
                                </div>
                              )}
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      ) : null}

      <Section title="ميعاد جديد">
        <CreateDeadlineForm onDone={load} />
        <p className="mt-2 text-xs text-[var(--text)]/50">
          يُحسب الميعاد من قاعدة المكتب، ويُقفل عند تسجيل الإيداع. إن لم تكن القاعدة متاحة هنا، فاكتب مفتاح الإجراء يدويًا.
        </p>
      </Section>
    </div>
  );
}
