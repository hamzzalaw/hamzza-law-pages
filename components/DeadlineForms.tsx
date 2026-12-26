'use client';

// Deadline forms: create from a rule, review/approve, and record the filing.
//
// The filing form says on screen what recording a filing actually does — it closes the
// deadline and stops its reminders, because the reminder cron only reads deadlines with no
// actionTakenAt. That is the whole point of the screen, so it is not hidden in a tooltip.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { onInvalidName } from '@/lib/required-field';
import { clearDraft, readDraft, saveDraft } from '@/lib/session-draft';
import { Field } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { d } from '@/lib/format';
import { LoadFailed } from '@/features/ui/kit';

export type DeadlineRule = {
  procedureKey: string;
  nameAr: string;
  baseDays: number;
  dayType: 'CALENDAR' | 'WORKING';
  version: number;
  legalSource?: string | null;
  caseCategoryId?: string | null;
  caseCategoryName?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
};

// A firm can keep one rule per case category, so the same procedureKey can appear more
// than once. The server prefers the rule whose category matches the case and otherwise
// the general one; the select shows the same single choice so the two agree.
function pickRules(rules: DeadlineRule[], caseCategoryId?: string | null): DeadlineRule[] {
  const byKey = new Map<string, DeadlineRule>();
  for (const rule of rules) {
    const current = byKey.get(rule.procedureKey);
    if (!current) {
      byKey.set(rule.procedureKey, rule);
      continue;
    }
    const isSpecific = !!caseCategoryId && rule.caseCategoryId === caseCategoryId;
    const currentSpecific = !!caseCategoryId && current.caseCategoryId === caseCategoryId;
    if (isSpecific && !currentSpecific) byKey.set(rule.procedureKey, rule);
    else if (isSpecific === currentSpecific && !rule.caseCategoryId && current.caseCategoryId) byKey.set(rule.procedureKey, rule);
  }
  return [...byKey.values()].sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'));
}

const today = () => new Date().toISOString().slice(0, 10);

export function CreateDeadlineForm({ caseId, onDone }: { caseId?: string; onDone: () => void }) {
  const [cases, setCases] = useState<Array<{ id: string; caseNumber: string; caseYear: number; clientName?: string | null }>>([]);
  const [chosenCase, setChosenCase] = useState(caseId ?? '');
  const [rules, setRules] = useState<DeadlineRule[]>([]);
  const [rulesUnavailable, setRulesUnavailable] = useState(false);
  const [procedureKey, setProcedureKey] = useState('');
  const [startDate, setStartDate] = useState(today());
  // من غير اختيار مسبق: «حدث البداية» و«نوع الإجراء» قرار المحامي، مش افتراضي الشاشة.
  // النطق بالحكم أو إجراء إداري بيتحسبوا لوحدهم لو سبناهم — والميعاد يطلع غلط في صمت.
  const [startEvent, setStartEvent] = useState('');
  // The server's four values, and it refuses the first three without the judgment
  // they came from (400). So the judgment is part of the form, not an assumption.
  // OTHER is the only one that is not a judgment: a newspaper notice, a hand
  // delivery, a hearing. The old `NOTIFICATION` value is gone and now answers 400.
  const [judgments, setJudgments] = useState<Array<{ id: string; judgmentDate: string; type: string; details?: string | null }>>([]);
  const [judgmentId, setJudgmentId] = useState('');
  // إعلان الحكم هو التاريخ الحقيقي لبداية الميعاد لما البداية تكون إعلانًا:
  // الخادم بيرفض تاريخ مكتوب بإيد في الحالة دي، فالشاشة بتختار الإعلان نفسه.
  const [notices, setNotices] = useState<Array<{ id: string; notifiedAt: string; method?: string | null; referenceNo?: string | null }>>([]);
  // فشل تحميل الأحكام/الإعلانات كان بيبان «مفيش أحكام على القضية» — وده بيغيّر قرار المستخدم.
  const [judgmentsFailed, setJudgmentsFailed] = useState(false);
  const [noticesFailed, setNoticesFailed] = useState(false);
  const [judgmentsRetry, setJudgmentsRetry] = useState(0);
  const [noticesRetry, setNoticesRetry] = useState(0);
  const [noticeId, setNoticeId] = useState('');
  const [notes, setNotes] = useState('');
  const [caseCategoryId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    if (caseId) return;
    let alive = true;
    (async () => {
      try {
        const res = await api<{ items: Array<{ id: string; caseNumber: string; caseYear: number; clientName?: string | null }> }>('/cases?limit=50');
        if (!alive) return;
        setCases(res.items ?? []);
        if (!chosenCase && (res.items ?? []).length > 0) setChosenCase(res.items[0].id);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [caseId, chosenCase, judgmentsRetry]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api<{ items: DeadlineRule[] }>('/deadlines/rules');
        if (!alive) return;
        setRules(res.items ?? []);
        // مفيش اختيار تلقائي لأول قاعدة: قضية مدنية كانت بتفتح على إجراء إداري، والمحامي يدوس حفظ.
      } catch {
        if (alive) setRulesUnavailable(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const id = caseId ?? chosenCase;
    if (!id) {
      setJudgments([]);
      return;
    }
    let alive = true;
    (async () => {
      try {
        const res = await api<{ judgments?: Array<{ id: string; judgmentDate: string; type: string; details?: string | null }> }>(`/cases/${id}/legal`);
        if (!alive) return;
        const list = res.judgments ?? [];
        setJudgments(list);
        setJudgmentsFailed(false);
        setJudgmentId((current) => (list.some((j) => j.id === current) ? current : list[0]?.id ?? ''));
      } catch {
        if (alive) {
          setJudgments([]);
          setJudgmentsFailed(true);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [caseId, chosenCase]);

  const needsJudgment = startEvent === 'PRONOUNCEMENT' || startEvent === 'JUDGMENT_NOTIFICATION' || startEvent === 'JUDGMENT_KNOWLEDGE';
  const needsNotice = startEvent === 'JUDGMENT_NOTIFICATION';

  useEffect(() => {
    if (!needsNotice || !judgmentId) {
      setNotices([]);
      return;
    }
    let alive = true;
    (async () => {
      try {
        const res = await api<{ activeNotificationId?: string | null; items?: Array<{ id: string; notifiedAt: string; method?: string | null; referenceNo?: string | null; cancelled?: boolean }> }>(`/judgments/${judgmentId}/notifications`);
        if (!alive) return;
        const list = (res.items ?? []).filter((n) => !n.cancelled);
        setNotices(list);
        setNoticesFailed(false);
        setNoticeId((cur) => (list.some((n) => n.id === cur) ? cur : res.activeNotificationId ?? list[0]?.id ?? ''));
      } catch {
        if (alive) {
          setNotices([]);
          setNoticesFailed(true);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [needsNotice, judgmentId, noticesRetry]);

  const submit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setError(null);
      setOk(null);
      // الحقلين دول كان ليهم قيمة جاهزة، فمحدش كان بيتأكد إن المحامي اختارهم. من غير اختيار
      // مفيش ميعاد يتحسب: الرفض هنا بيمنع ميعاد بإجراء غلط، مش بيرفض حفظ.
      if (!caseId && !chosenCase) { setError('القضية مطلوبة — اختار القضية اللي الميعاد بتاعها'); return; }
      if (!procedureKey) { setError('اختار نوع الإجراء الأول — الميعاد بيتحسب من القاعدة اللي بتختارها'); return; }
      if (!startEvent) { setError('اختار حدث البداية — العدّ بيبدأ من اليوم اللي بتحدده'); return; }
      setBusy(true);
      try {
        const res = await api<{ deadline: { endDate?: string | null }; calculation: { endDate: string; holidayAdjusted: boolean } }>('/deadlines', {
          method: 'POST',
          body: {
            caseId: caseId ?? chosenCase,
            procedureKey,
            // الميعاد اللي بدايته إعلان حكم تاريخه هو تاريخ الإعلان، مش تاريخ مكتوب.
            ...(needsNotice ? {} : { startDate }),
            startEvent,
            ...(needsJudgment ? { judgmentId } : {}),
            ...(needsNotice && noticeId ? { judgmentNotificationId: noticeId } : {}),
            legalNotes: notes || undefined,
          },
        });
        const adjusted = res.calculation?.holidayAdjusted ? ' (اتحرك عن العطلة أو الويك إند)' : '';
        // The server answers an ISO date; every other date on the page is written
        // the way the office writes dates, so this one is too.
        const ended = res.calculation?.endDate ?? res.deadline?.endDate ?? null;
        setOk(`اتحسب الميعاد: ${ended ? d(ended) : '—'}${adjusted}`);
        setNotes('');
        onDone();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [caseId, chosenCase, procedureKey, startDate, startEvent, needsJudgment, needsNotice, judgmentId, noticeId, notes, onDone],
  );

  const ruleOptions = pickRules(rules, caseCategoryId);
  const selectedRule = ruleOptions.find((r) => r.procedureKey === procedureKey) ?? null;

  return (
    <form onInvalid={onInvalidName(setError)} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} className="space-y-3" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        {caseId ? null : (
          <Field label="القضية">
            <select className="input" value={chosenCase} onChange={(e) => setChosenCase(e.target.value)}>
              {cases.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.caseNumber}/{row.caseYear}{row.clientName ? ` — ${row.clientName}` : ''}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="نوع الإجراء">
          {rulesUnavailable || ruleOptions.length === 0 ? (
            <>
              <input className="input" placeholder="procedureKey" value={procedureKey} onChange={(e) => setProcedureKey(e.target.value)} required />
              <p className="muted mt-1 text-xs">قائمة القواعد مش متاحة دلوقتي، فاكتب مفتاح الإجراء بنفسك.</p>
            </>
          ) : (
            <>
              <select className="input" value={procedureKey} onChange={(e) => setProcedureKey(e.target.value)} required>
                <option value="">اختار نوع الإجراء</option>
                {ruleOptions.map((rule) => (
                  <option key={rule.procedureKey} value={rule.procedureKey}>
                    {rule.nameAr} — {rule.baseDays} {rule.dayType === 'WORKING' ? 'يوم عمل' : 'يوم'}
                    {rule.caseCategoryName ? ` — ${rule.caseCategoryName}` : ''}
                  </option>
                ))}
              </select>
              {selectedRule?.legalSource ? (
                <p className="muted mt-1 text-xs">المصدر: {selectedRule.legalSource}</p>
              ) : null}
            </>
          )}
        </Field>
        <Field label="تاريخ بداية الميعاد">
          <DateField value={startDate} onChange={setStartDate} required label="تاريخ حدث البداية" />
        </Field>
        <Field label="حدث البداية">
          <select className="input" value={startEvent} onChange={(e) => setStartEvent(e.target.value)}>
            <option value="">اختار حدث البداية</option>
            <option value="PRONOUNCEMENT">النطق بالحكم — من حكم</option>
            <option value="JUDGMENT_NOTIFICATION">إعلان الحكم — من حكم</option>
            <option value="JUDGMENT_KNOWLEDGE">العلم بالحكم — من حكم</option>
            <option value="OTHER">إعلان صحيفة / تسليم / جلسة — مش من حكم</option>
          </select>
          <p className="muted mt-1 text-xs">
            {needsJudgment
              ? 'البداية دي من حكم، فلازم تحدد الحكم — الميعاد بيتحسب منه.'
              : 'البداية مش من حكم. اكتب السبب الحقيقي في الملاحظات (إعلان صحيفة، تسليم، جلسة).'}
          </p>
        </Field>
        {needsJudgment ? (
          <Field label="الحكم اللي بدأ الميعاد — إجباري">
            {judgmentsFailed ? (
              <LoadFailed what="أحكام القضية" onRetry={() => setJudgmentsRetry((k) => k + 1)} />
            ) : judgments.length === 0 ? (
              <p className="text-xs text-[var(--text)]/60">
                مفيش أحكام مسجلة على القضية دي، والبداية دي لازم تحمل حكم. سجّل الحكم الأول من «الأحكام»، أو اختار «إعلان صحيفة / تسليم / جلسة». 
              </p>
            ) : (
              <select className="input" value={judgmentId} onChange={(e) => setJudgmentId(e.target.value)}>
                {judgments.map((j) => (
                  <option key={j.id} value={j.id}>
                    {d(j.judgmentDate)} — {j.type}
                    {j.details ? ` — ${String(j.details).slice(0, 40)}` : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        {needsNotice ? (
          <Field label="إعلان الحكم اللي بدأ الميعاد — إجباري">
            {noticesFailed ? (
              <LoadFailed what="إعلانات الحكم" onRetry={() => setNoticesRetry((k) => k + 1)} />
            ) : notices.length === 0 ? (
              <p className="text-xs text-[var(--text)]/60">
                مفيش إعلان ساري على الحكم ده. سجّل الإعلان من «الأحكام» الأول، أو غيّر حدث البداية.
              </p>
            ) : (
              <select className="input" value={noticeId} onChange={(e) => setNoticeId(e.target.value)}>
                {notices.map((n) => (
                  <option key={n.id} value={n.id}>
                    {d(n.notifiedAt)}{n.referenceNo ? ` — مرجع ${n.referenceNo}` : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        <Field label="ملاحظات قانونية">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="اختياري" />
        </Field>
      </div>
      {ok ? <p className="text-sm text-[var(--success-ink)]">{ok}</p> : null}
      {error ? <p role="alert" className="text-sm text-[var(--danger-ink)]">{error}</p> : null}
      <button className="btn btn-primary" disabled={busy || !procedureKey || !(caseId ?? chosenCase) || (needsJudgment && !judgmentId) || (needsNotice && !noticeId)}>
        {busy ? 'جارٍ الحساب…' : 'احسب الميعاد'}
      </button>
    </form>
  );
}

export function ReviewDeadlineForm({ deadlineId, onDone }: { deadlineId: string; onDone: () => void }) {
  const [status, setStatus] = useState<'APPROVED' | 'UNDER_REVIEW' | 'CANCELLED'>('APPROVED');
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      try {
        await api(`/deadlines/${deadlineId}/review`, {
          method: 'POST',
          // Approving without typing a date means approving the calculated one, and
          // the server refuses that unless it is said out loud (400: اعتماد الميعاد
          // لازم يحدد التاريخ). So the choice is sent explicitly, not inferred.
          body: {
            status,
            ...(endDate ? { approvedEndDate: endDate } : {}),
            ...(status === 'APPROVED' && !endDate ? { acceptCalculatedDate: true } : {}),
            legalNotes: notes || undefined,
          },
        });
        onDone();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [deadlineId, status, endDate, notes, onDone],
  );

  return (
    <form onInvalid={onInvalidName(setError)} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} className="space-y-2" onSubmit={submit}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label="القرار">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="APPROVED">اعتماد</option>
            <option value="UNDER_REVIEW">تحت المراجعة</option>
            <option value="CANCELLED">إلغاء</option>
          </select>
        </Field>
        <Field label="تاريخ معتمد (اختياري)">
          <DateField value={endDate} onChange={setEndDate} label="تاريخ الإيداع" />
        </Field>
        <Field label="ملاحظة">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      {error ? <p role="alert" className="text-sm text-[var(--danger-ink)]">{error}</p> : null}
      <button className="btn" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ المراجعة'}</button>
    </form>
  );
}

export function FilingForm({
  deadlineId,
  onDone,
  onFiled,
}: {
  deadlineId: string;
  onDone: () => void;
  onFiled?: (info: { filedAt: string; referenceNo: string }) => void;
}) {
  const [filedAt, setFiledAt] = useState(today());
  const [referenceNo, setReferenceNo] = useState('');
  const [authority, setAuthority] = useState('');
  const [kind, setKind] = useState<'FILING' | 'SERVICE' | 'DEPOSIT'>('FILING');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const DRAFT_KEY = `deadline-filing:${deadlineId}`;

  // مسودة من محاولة سابقة (أشهر سبب: الجلسة انتهت والطلب رجع ٤٠١). بنرجّع اللي اتكتب.
  useEffect(() => {
    const d = readDraft<{ filedAt?: string; referenceNo?: string; authority?: string; kind?: typeof kind; notes?: string }>(DRAFT_KEY);
    if (!d) return;
    if (d.filedAt) setFiledAt(d.filedAt);
    if (typeof d.referenceNo === 'string') setReferenceNo(d.referenceNo);
    if (typeof d.authority === 'string') setAuthority(d.authority);
    if (d.kind) setKind(d.kind);
    if (typeof d.notes === 'string') setNotes(d.notes);
  }, [DRAFT_KEY]);

  const submit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      // بنحفظ قبل الطلب: لو الجلسة انتهت (٤٠١) الشل هيحوّل للدخول، والمسودة بترجع بعدها.
      saveDraft(DRAFT_KEY, { filedAt, referenceNo, authority, kind, notes });
      try {
        await api(`/deadlines/${deadlineId}/filing`, {
          method: 'POST',
          body: { filedAt, referenceNo: referenceNo || undefined, authority: authority || undefined, kind, notes: notes || undefined },
        });
        clearDraft(DRAFT_KEY);
        onFiled?.({ filedAt, referenceNo });
        onDone();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [deadlineId, filedAt, referenceNo, authority, kind, notes, onDone, onFiled],
  );

  return (
    <form onInvalid={onInvalidName(setError)} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} className="space-y-2" onSubmit={submit}>
      <p className="text-sm text-[var(--warning-ink)]">
        تسجيل الإيداع بيقفل الميعاد ويوقف تذكيره — التذكيرات بتقرا المواعيد اللي لسه ما اتنفذتش بس.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="تاريخ الإيداع">
          <DateField value={filedAt} onChange={setFiledAt} required label="تاريخ الإيداع" />
        </Field>
        <Field label="النوع">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="FILING">إيداع</option>
            <option value="SERVICE">إعلان</option>
            <option value="DEPOSIT">أمانة</option>
          </select>
        </Field>
        <Field label="رقم الإيصال / المرجع">
          <input className="input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
        </Field>
        <Field label="الجهة">
          <input className="input" value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="قلم المحضرين…" />
        </Field>
      </div>
      <Field label="ملاحظات">
        <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error ? <p role="alert" className="text-sm text-[var(--danger-ink)]">{error}</p> : null}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'جارٍ التسجيل…' : 'سجّل الإيداع وأوقف التذكير'}</button>
    </form>
  );
}
