'use client';

import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { d, DECISION_LABEL, STATUS_LABEL } from '@/lib/format';

export type DecisionResult = { decisionId: string; nextSessionId: string | null; caseStatus: string };

const TYPES = ['ADJOURNED', 'RESERVED_FOR_JUDGMENT', 'REFERRED_TO_EXPERT', 'SUSPENDED', 'STRUCK_OFF', 'JUDGMENT', 'OTHER'];

const ATTENDANCE: Array<[string, string]> = [
  ['ATTENDED', 'حضر'],
  ['DELEGATED', 'أناب غيره'],
  ['NOT_ATTENDED', 'لم يحضر'],
];

export function DecisionForm({
  sessionId,
  onDone,
  autoOpen = false,
}: {
  sessionId: string;
  onDone?: (result: DecisionResult) => void;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [type, setType] = useState('ADJOURNED');
  const [attendance, setAttendance] = useState('ATTENDED');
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
  const [result, setResult] = useState<DecisionResult | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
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
    try {
      const res = await api<DecisionResult>(`/sessions/${sessionId}/decision`, { body });
      setResult(res);
      setOpen(false);
      onDone?.(res);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="mt-3 rounded-lg border border-ok/30 bg-emerald-50 p-3 text-sm text-ok">
        <div className="font-semibold">تم تسجيل قرار الجلسة</div>
        <div className="mt-1 text-xs">
          حالة القضية الآن: {STATUS_LABEL[result.caseStatus] ?? result.caseStatus}
          {result.nextSessionId ? ' · الجلسة القادمة اتسجلت في الأجندة' : ''}
        </div>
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
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div>
        <span className="label">قرار الجلسة</span>
        <div className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${type === t ? 'bg-navy text-white' : 'bg-white text-slate-600'}`}
              style={type === t ? undefined : { border: '1px solid var(--line)' }}
            >
              {DECISION_LABEL[t] ?? t}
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
          <span className="label">ما حدث في الجلسة</span>
          <input value={whatHappened} onChange={(e) => setWhatHappened(e.target.value)} className="input" placeholder="ملخص ما تم أمام المحكمة" />
        </label>
      </div>

      {type === 'ADJOURNED' ? (
        <div className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 md:grid-cols-3">
          <label className="block">
            <span className="label">سبب التأجيل</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="للمرافعة / للاطلاع / للإعلان" />
          </label>
          <label className="block">
            <span className="label">تاريخ الجلسة الجديدة *</span>
            <input value={nextDate} onChange={(e) => setNextDate(e.target.value)} type="date" required className="input" dir="ltr" />
          </label>
          <label className="block">
            <span className="label">وقت الجلسة</span>
            <input value={nextTime} onChange={(e) => setNextTime(e.target.value)} type="time" className="input" dir="ltr" />
          </label>
        </div>
      ) : null}

      {type === 'RESERVED_FOR_JUDGMENT' ? (
        <label className="block">
          <span className="label">تاريخ النطق بالحكم (لو محدد)</span>
          <input value={announcementAt} onChange={(e) => setAnnouncementAt(e.target.value)} type="date" className="input" dir="ltr" />
        </label>
      ) : null}

      {type === 'REFERRED_TO_EXPERT' ? (
        <div className="grid gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3 md:grid-cols-2">
          <label className="block">
            <span className="label">موعد جلسة الخبرة</span>
            <input value={expertAppointmentAt} onChange={(e) => setExpertAppointmentAt(e.target.value)} type="date" className="input" dir="ltr" />
          </label>
          <label className="block">
            <span className="label">المستندات المطلوبة</span>
            <input value={requiredDocuments} onChange={(e) => setRequiredDocuments(e.target.value)} className="input" />
          </label>
        </div>
      ) : null}

      {type === 'SUSPENDED' ? (
        <div className="grid gap-3 rounded-lg border border-slate-300 bg-white p-3 md:grid-cols-2">
          <label className="block">
            <span className="label">سبب الوقف</span>
            <input value={suspensionReason} onChange={(e) => setSuspensionReason(e.target.value)} className="input" />
          </label>
          <label className="block">
            <span className="label">تاريخ المراجعة القادمة</span>
            <input value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} type="date" className="input" dir="ltr" />
          </label>
        </div>
      ) : null}

      {type === 'JUDGMENT' ? (
        <div className="grid gap-3 rounded-lg border border-teal-200 bg-teal-50 p-3 md:grid-cols-2">
          <label className="block">
            <span className="label">تاريخ الحكم *</span>
            <input value={judgmentDate} onChange={(e) => setJudgmentDate(e.target.value)} type="date" required className="input" dir="ltr" />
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

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">{error}</div> : null}

      <div className="flex gap-2">
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ القرار'}</button>
        <button className="btn-ghost" type="button" onClick={() => setOpen(false)} disabled={busy}>إلغاء</button>
      </div>
    </form>
  );
}
