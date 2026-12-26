'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, errorText } from '@/lib/api';
import { dt, STATUS_LABEL } from '@/lib/format';
import { DECISION_TYPE, label } from '@/lib/enums';
import { DateField, TimeField } from '@/components/DateField';
import { Notice } from '@/features/ui/kit';

export type DecisionResult = { decisionId: string; nextSessionId: string | null; caseStatus: string };

const TYPES = ['ADJOURNED', 'RESERVED_FOR_JUDGMENT', 'REFERRED_TO_EXPERT', 'SUSPENDED', 'STRUCK_OFF', 'JUDGMENT', 'OTHER'];

const ATTENDANCE: Array<[string, string]> = [
  ['ATTENDED', 'حضر'],
  ['DELEGATED', 'أناب غيره'],
  ['NOT_ATTENDED', 'لم يحضر'],
];

type Clash = { id: string; title?: string | null; startsAt: string; caseNumber?: string | number | null; caseYear?: number | null; courtName?: string | null };

export function DecisionForm({
  sessionId,
  onDone,
  autoOpen = false,
  defaultAttendance = 'ATTENDED',
}: {
  sessionId: string;
  onDone?: (result: DecisionResult) => void;
  autoOpen?: boolean;
  // A session the office missed must not be recorded as attended by default.
  defaultAttendance?: string;
}) {
  const [open, setOpen] = useState(autoOpen);
  // Nothing is preselected: recording an adjournment must be a deliberate choice.
  const [type, setType] = useState('');
  const [attendance, setAttendance] = useState(defaultAttendance);
  const [whatHappened, setWhatHappened] = useState('');
  const [reason, setReason] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [nextTime, setNextTime] = useState('09:00');
  const [nextRequiredAction, setNextRequiredAction] = useState('');
  const [announcementAt, setAnnouncementAt] = useState('');
  const [judgmentDate, setJudgmentDate] = useState('');
  const [judgmentType, setJudgmentType] = useState('');
  const [judgmentDetails, setJudgmentDetails] = useState('');
  const [appealRoute, setAppealRoute] = useState('');
  const [inAbsentia, setInAbsentia] = useState(false);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [expertAppointmentAt, setExpertAppointmentAt] = useState('');
  const [requiredDocuments, setRequiredDocuments] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateMissing, setDateMissing] = useState(false);
  const [result, setResult] = useState<DecisionResult | null>(null);
  // مسح المسودة بعد تسجيل القرار: فشله مايتقالش عليه «خلص».
  const [draftLeftBehind, setDraftLeftBehind] = useState<string | null>(null);
  // A clash with another session of the same lawyer: the server lists what it
  // clashed with, and the only way past it is a written reason on the record.
  const [clashes, setClashes] = useState<Clash[]>([]);
  const [overrideReason, setOverrideReason] = useState('');
  // A session decision is typed in a hurry between hearings. The server keeps a
  // draft, so a closed tab costs nothing: it is saved while typing, read back
  // when the form opens, and cleared once the decision itself is recorded.
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const draftLoaded = useRef(false);

  useEffect(() => {
    if (draftLoaded.current) return;
    draftLoaded.current = true;
    let alive = true;
    api<{ draft?: { whatHappened?: string | null; reason?: string | null; decisionType?: string | null; savedAt?: string | null } | null }>(`/sessions/${sessionId}/draft`)
      .then((res) => {
        if (!alive || !res?.draft) return;
        const dft = res.draft;
        if (dft.whatHappened) setWhatHappened(dft.whatHappened);
        // The adjournment reason is typed in the same hurry as the rest: a draft
        // that kept only «ما حدث» would lose exactly the field the server refuses
        // to record without.
        if (dft.reason) setReason(dft.reason);
        if (dft.decisionType) setType(dft.decisionType);
        setDraftNote(`رجّعنا مسودة محفوظة${dft.savedAt ? ` من ${dt(dft.savedAt)}` : ''} — كمّل منها.`);
      })
      .catch(() => {
        /* no draft is not an error */
      });
    return () => {
      alive = false;
    };
  }, [sessionId]);

  const saveDraft = useCallback(async () => {
    if ((!whatHappened.trim() && !reason.trim()) || result) return;
    try {
      await api(`/sessions/${sessionId}/draft`, { method: 'PUT', body: { whatHappened, reason, decisionType: type || null } });
      setDraftSavedAt(dt(new Date().toISOString()));
    } catch {
      /* a draft that fails to save must not interrupt the person typing */
    }
  }, [sessionId, whatHappened, reason, type, result]);

  useEffect(() => {
    if ((!whatHappened.trim() && !reason.trim()) || result) return;
    const timer = setInterval(() => {
      void saveDraft();
    }, 25000);
    return () => clearInterval(timer);
  }, [whatHappened, reason, result, saveDraft]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // An empty field must say so in the office's words, not fail silently.
    if (!type) {
      setError('اختر نوع القرار أولًا.');
      return;
    }
    if (type === 'ADJOURNED' && !nextDate) {
      setDateMissing(true);
      setError('تاريخ الجلسة الجديدة مطلوب.');
      document.getElementById('next-session-date')?.querySelector('input')?.focus();
      return;
    }
    setDateMissing(false);
    // The server refuses an adjournment with no reason (400). Saying it here, in
    // the same words, keeps the person from filling the form and losing it.
    if (type === 'ADJOURNED' && reason.trim().length === 0) {
      setError('سبب التأجيل مطلوب — اكتب سبب التأجيل قبل ما تسجّل القرار.');
      return;
    }
    setBusy(true);
    const body: Record<string, unknown> = {
      decisionType: type,
      attendanceStatus: attendance,
      whatHappened: whatHappened || null,
      nextRequiredAction: nextRequiredAction || null,
      reason: reason || null,
    };
    if (type === 'ADJOURNED') {
      body.nextSessionDate = nextDate;
      body.nextSessionTime = nextTime || '09:00';
    }
    if (type === 'RESERVED_FOR_JUDGMENT') body.judgmentAnnouncementAt = announcementAt || null;
    if (type === 'REFERRED_TO_EXPERT') {
      body.expertAppointmentAt = expertAppointmentAt || null;
      body.requiredDocuments = requiredDocuments || null;
    }
    if (type === 'SUSPENDED') {
      body.suspensionReason = suspensionReason || null;
      body.reviewDate = reviewDate || null;
    }
    if (type === 'JUDGMENT') {
      body.judgment = {
        date: judgmentDate,
        type: judgmentType,
        details: judgmentDetails,
        appealRoute: appealRoute || null,
        inAbsentia,
      };
    }
    const send = async (override: boolean) => {
      const payload: Record<string, unknown> = { ...body };
      if (override) {
        payload.overrideConflict = true;
        payload.overrideReason = overrideReason.trim();
      }
      return api<DecisionResult>(`/sessions/${sessionId}/decision`, { body: payload });
    };
    try {
      const res = await send(false);
      setResult(res);
      // القرار اتسجل فعلًا. المسودة بقت بلا لزوم — بس «خلص» ماتتقالش قبل ما
      // السيرفر يأكد المسح. مسح فاشل بصمت بيسيب مسودة على السيرفر والمستخدم فاكرها راحت.
      await dropDraft();
      setClashes([]);
      setOpen(false);
      onDone?.(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const list = (err.body?.conflicts ?? []) as Clash[];
        if (Array.isArray(list) && list.length > 0) {
          setClashes(list);
          setError(err.body?.message ?? 'فيه تعارض مع موعد تاني للمحامي.');
          return;
        }
      }
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitOverride() {
    if (overrideReason.trim().length === 0) {
      setError('لازم تكتب سبب لتجاوز التعارض.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<DecisionResult>(`/sessions/${sessionId}/decision`, {
        body: {
          decisionType: type,
          attendanceStatus: attendance,
          whatHappened: whatHappened || null,
          nextRequiredAction: nextRequiredAction || null,
          reason: reason || null,
          nextSessionDate: type === 'ADJOURNED' ? nextDate : undefined,
          nextSessionTime: type === 'ADJOURNED' ? nextTime || '09:00' : undefined,
          overrideConflict: true,
          overrideReason: overrideReason.trim(),
        },
      });
      setResult(res);
      setClashes([]);
      setOpen(false);
      onDone?.(res);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const dropDraft = useCallback(async () => {
    try {
      await api(`/sessions/${sessionId}/draft`, { method: 'DELETE' });
      setDraftLeftBehind(null);
    } catch (e) {
      setDraftLeftBehind(errorText(e));
    }
  }, [sessionId]);

  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    // The form replaces the button in place; bring it into view so pressing the
    // button never looks like nothing happened.
    if (open) formRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  if (result) {
    return (
      <div className="mt-3 rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] p-3 text-sm text-ok">
        <div className="font-semibold">تم تسجيل قرار الجلسة</div>
        <div className="mt-1 text-xs">
          حالة القضية الآن: {STATUS_LABEL[result.caseStatus] ?? result.caseStatus}
          {result.nextSessionId ? ' — الجلسة القادمة اتسجلت في الأجندة' : ''}
        </div>
        {draftLeftBehind ? (
          <div className="mt-2">
            <Notice
              tone="error"
              action={
                <button type="button" className="btn-ghost" onClick={() => void dropDraft()}>
                  إعادة المحاولة
                </button>
              }
            >
              مسح المسودة فشل — المسودة لسه محفوظة على السيرفر. القرار نفسه اتسجل.
            </Notice>
          </div>
        ) : null}
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-gold mt-3">
        تسجيل قرار الجلسة
      </button>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      // The browser's own "please fill out this field" arrives in English. Every
      // refusal on this screen is written in the office's words, including this one.
      onInvalid={(e) => {
        const el = e.target as HTMLInputElement;
        el.setCustomValidity(el.value.trim() ? '' : 'املأ الحقل ده الأول');
      }}
      onInput={(e) => {
        const el = e.target as HTMLInputElement;
        el.setCustomValidity?.('');
      }}
      className="mt-3 space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] p-3"
    >
      <div>
        <span className="label">قرار الجلسة</span>
        <div className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${type === t ? 'bg-navy text-white' : 'bg-white text-[var(--text-muted)]'}`}
              style={type === t ? undefined : { border: '1px solid var(--line)' }}
            >
              {label(DECISION_TYPE, t)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="label">حضور المحامي</span>
          <select value={attendance} onChange={(e) => setAttendance(e.target.value)} className="input">
            {ATTENDANCE.map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">ما حدث في الجلسة (اختياري)</span>
          <input value={whatHappened} onChange={(e) => setWhatHappened(e.target.value)} className="input" placeholder="ملخص ما تم أمام المحكمة" />
        </label>
      </div>

      {type === 'ADJOURNED' ? (
        <div className="grid gap-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3 md:grid-cols-3">
          <label className="block">
            <span className="label">سبب التأجيل *</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input"
              placeholder="للمرافعة / للاطلاع / للإعلان"
            />
          </label>
          <label className="block">
            <span className="label">تاريخ الجلسة الجديدة *</span>
            <div id="next-session-date">
              <DateField value={nextDate} onChange={(v) => { setNextDate(v); if (v) setDateMissing(false); }} label="تاريخ الجلسة الجديدة" />
            </div>
            {dateMissing ? <span className="mt-1 block text-[11.5px] font-semibold text-[var(--danger)]">تاريخ الجلسة الجديدة مطلوب</span> : null}
          </label>
          <label className="block">
            <span className="label">وقت الجلسة</span>
            <TimeField value={nextTime} onChange={setNextTime} label="وقت الجلسة" />
          </label>
        </div>
      ) : null}

      {type === 'RESERVED_FOR_JUDGMENT' ? (
        <label className="block">
          <span className="label">تاريخ النطق بالحكم (لو محدد)</span>
          <DateField value={announcementAt} onChange={setAnnouncementAt} label="تاريخ النطق بالحكم" />
        </label>
      ) : null}

      {type === 'REFERRED_TO_EXPERT' ? (
        <div className="grid gap-3 rounded-lg border border-[var(--info-border)] bg-[var(--info-bg)] p-3 md:grid-cols-2">
          <label className="block">
            <span className="label">موعد جلسة الخبرة</span>
            <DateField value={expertAppointmentAt} onChange={setExpertAppointmentAt} label="موعد جلسة الخبرة" />
          </label>
          <label className="block">
            <span className="label">المستندات المطلوبة</span>
            <input value={requiredDocuments} onChange={(e) => setRequiredDocuments(e.target.value)} className="input" />
          </label>
        </div>
      ) : null}

      {type === 'SUSPENDED' ? (
        <div className="grid gap-3 rounded-lg border border-[var(--border-strong)]  p-3 md:grid-cols-2">
          <label className="block">
            <span className="label">سبب الوقف</span>
            <input value={suspensionReason} onChange={(e) => setSuspensionReason(e.target.value)} className="input" />
          </label>
          <label className="block">
            <span className="label">تاريخ المراجعة القادمة</span>
            <DateField value={reviewDate} onChange={setReviewDate} label="تاريخ المراجعة القادمة" />
          </label>
        </div>
      ) : null}

      {type === 'JUDGMENT' ? (
        <div className="grid gap-3 rounded-lg border border-[var(--info-border)] bg-[var(--info-bg)] p-3 md:grid-cols-2">
          <label className="block">
            <span className="label">تاريخ الحكم *</span>
            <DateField value={judgmentDate} onChange={setJudgmentDate} required label="تاريخ الحكم" />
          </label>
          <label className="block">
            <span className="label">نوع الحكم *</span>
            <input value={judgmentType} onChange={(e) => setJudgmentType(e.target.value)} required className="input" placeholder="حكم أول درجة / تمهيدي" />
          </label>
          <label className="block md:col-span-2">
            <span className="label">منطوق الحكم *</span>
            <textarea value={judgmentDetails} onChange={(e) => setJudgmentDetails(e.target.value)} rows={2} required className="input" />
          </label>
          <label className="block">
            <span className="label">طريق الطعن المحتمل</span>
            <input value={appealRoute} onChange={(e) => setAppealRoute(e.target.value)} className="input" placeholder="استئناف / نقض" />
          </label>
          <label className="flex items-center gap-2 self-end text-sm">
            <input type="checkbox" checked={inAbsentia} onChange={(e) => setInAbsentia(e.target.checked)} /> حكم غيابي
          </label>
        </div>
      ) : null}

      <label className="block">
        <span className="label">الإجراء المطلوب قبل الجلسة القادمة</span>
        <input value={nextRequiredAction} onChange={(e) => setNextRequiredAction(e.target.value)} className="input" />
      </label>

      {clashes.length > 0 ? (
        <div className="space-y-2 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">
          <div className="font-semibold">الموعد الجديد بيتعارض مع مواعيد تانية للمحامي</div>
          <ul className="list-inside list-disc text-xs">
            {clashes.map((c) => (
              <li key={c.id}>
                {dt(c.startsAt)}
                {c.caseNumber ? ` — قضية ${c.caseNumber}${c.caseYear ? `/${c.caseYear}` : ''}` : ''}
                {c.courtName ? ` — ${c.courtName}` : ''}
                {c.title ? ` — ${c.title}` : ''}
              </li>
            ))}
          </ul>
          <label className="block">
            <span className="label">سبب تجاوز التعارض *</span>
            <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="input" placeholder="مثال: الجلستان في نفس المبنى وتم التنسيق مع المحامي" />
          </label>
          <p className="text-xs">السبب هيتسجل على الجلسة باسمك، وبيظهر جنب الجلسة في سجل القضية.</p>
          <button type="button" className="btn-gold" disabled={busy || overrideReason.trim().length === 0} onClick={submitOverride}>
            {busy ? 'جارٍ الحفظ…' : 'سجّل رغم التعارض'}
          </button>
        </div>
      ) : null}

      {draftNote ? <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">{draftNote}</div> : null}
      {draftSavedAt ? <p className="muted text-xs">المسودة اتحفظت {draftSavedAt} — لو الصفحة اتقفلت هتلاقيها هنا.</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}

      <div className="flex gap-2">
        <button className="btn-primary" type="submit" disabled={busy || clashes.length > 0 || !type}>{busy ? 'جارٍ الحفظ…' : 'حفظ القرار'}</button>
        <button className="btn-ghost" type="button" onClick={() => setOpen(false)} disabled={busy}>إلغاء</button>
      </div>
    </form>
  );
}
