'use client';

// The office agenda: one timeline built from GET /api/agenda, which returns
// sessions, expert assignments, deadlines, filings and tasks together. Two rules
// from the contract shape this screen: an all-day row carries a plain date and is
// never rendered as a time, and `anomalies` (calendar entries with no session
// behind them) is shown, not swallowed — a calendar that hides its mess looks
// like a calendar that invented hearings.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CASE_STATUS, PRIORITY, label } from '@/lib/enums';
import Link from 'next/link';
import { api, apiSafe, errorText } from '@/lib/api';
import { fullDate, t, STATUS_LABEL } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';
import { DecisionForm } from '@/components/DecisionForm';
import { canRecordDecision, sessionStatusLabel } from '@/lib/sessionDecision';
import { NewSessionForm } from '@/components/NewSessionForm';
import { arNum, counted, EVENT_FORMS } from '@/lib/ar';

type AgendaRow = {
  id: string;
  type: 'SESSION' | 'EXPERT' | 'DEADLINE' | 'FILING' | 'TASK' | string;
  typeLabel?: string | null;
  at: string;
  startsAt?: string | null;
  allDay?: boolean;
  title?: string | null;
  // Sessions
  endsAt?: string | null;
  eventStatus?: string | null;
  sessionStatus?: string | null;
  needsResult?: boolean;
  whatHappened?: string | null;
  courtName?: string | null;
  courtroom?: string | null;
  lawyerName?: string | null;
  // Experts
  assignmentNumber?: string | null;
  nextAction?: string | null;
  expertName?: string | null;
  // Deadlines
  procedureKey?: string | null;
  procedureNameAr?: string | null;
  reviewStatus?: string | null;
  // Filings
  kind?: string | null;
  referenceNo?: string | null;
  authority?: string | null;
  // Tasks
  status?: string | null;
  priority?: string | null;
  assigneeName?: string | null;
  // A task may belong to no case at all; these are null then.
  caseId?: string | null;
  caseNumber?: string | number | null;
  caseYear?: number | null;
};

type Anomaly = {
  kind?: string | null;
  id: string;
  title?: string | null;
  at?: string | null;
  status?: string | null;
  note?: string | null;
};

type Agenda = {
  from?: string;
  to?: string;
  types?: string[];
  count?: number;
  items?: AgendaRow[];
  anomalies?: Anomaly[];
};

// One word, Arabic, per row type. The API's `typeLabel` is the Latin enum, so
// printing it put «إيداع FILING» on the row: the type twice, once in a language
// the office does not write in.
const TYPE_CHIP: Record<string, string> = {
  SESSION: 'جلسة',
  EXPERT: 'خبير',
  DEADLINE: 'ميعاد',
  FILING: 'إيداع',
  TASK: 'مهمة',
};

const TYPES: Array<{ key: string; label: string }> = [
  { key: 'SESSION', label: 'جلسات' },
  { key: 'EXPERT', label: 'خبراء' },
  { key: 'DEADLINE', label: 'مواعيد قانونية' },
  { key: 'FILING', label: 'إيداعات' },
  { key: 'TASK', label: 'مهام' },
];

const PRIORITY_LABEL: Record<string, string> = { LOW: 'منخفضة', NORMAL: 'عادية', HIGH: 'عالية', URGENT: 'عاجلة' };
const TASK_STATUS: Record<string, string> = { NEW: 'جديدة', IN_PROGRESS: 'قيد التنفيذ', COMPLETED: 'مكتملة', OVERDUE: 'متأخرة', CANCELLED: 'ملغاة' };
const REVIEW_LABEL: Record<string, string> = { PENDING: 'محتاج مراجعة', REVIEWED: 'اتراجع', APPROVED: 'معتمد', ESTIMATED: 'تقديري' };

function cairoParts(value: string): Record<string, string> {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value))) {
    p[part.type] = part.value;
  }
  return p;
}

function todayCairo(): string {
  const p = cairoParts(new Date().toISOString());
  return `${p.year}-${p.month}-${p.day}`;
}

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

// An all-day row carries a plain date ("2026-10-27"); everything else is a UTC
// instant that belongs in Cairo time.
function instantOf(row: AgendaRow): string {
  // A hearing carries `startsAt` (absolute, Z); other rows carry `at`. Both are
  // instants and both belong in Cairo time — never sliced and printed.
  return row.startsAt ?? row.at;
}

function dayKeyOf(row: AgendaRow): string {
  if (row.allDay) return String(row.at).slice(0, 10);
  const p = cairoParts(instantOf(row));
  return `${p.year}-${p.month}-${p.day}`;
}

function dateLabelOf(key: string): string {
  return fullDate(`${key}T12:00:00`);
}

function caseHref(row: AgendaRow): string | null {
  return row.caseId ? `/cases/view/?id=${encodeURIComponent(row.caseId)}` : null;
}

function mainLine(row: AgendaRow) {
  const href = caseHref(row);
  const caseText = row.caseNumber ? `قضية ${row.caseNumber}${row.caseYear ? `/${row.caseYear}` : ''}` : null;
  const label =
    row.type === 'SESSION' ? caseText ?? 'جلسة'
    : row.type === 'EXPERT' ? row.assignmentNumber ? `مأمورية خبير ${row.assignmentNumber}` : 'مأمورية خبير'
    : row.type === 'DEADLINE' ? row.procedureNameAr ?? row.title ?? 'ميعاد قانوني'
    // A filing's title is the Latin enum («FILING»); the chip already names the
    // type, so this line names the case it was filed on.
    : row.type === 'FILING' ? caseText ?? 'إيداع'
    : row.title ?? 'مهمة';
  return (
    <>
      {href ? (
        <Link href={href} className="text-[var(--text)] hover:text-gold">
          {label}
        </Link>
      ) : (
        <span className="text-[var(--text)]">{label}</span>
      )}
      {row.type === 'TASK' && row.caseNumber ? <span className="muted"> — {caseText}</span> : null}
    </>
  );
}

function subLine(row: AgendaRow): string {
  const parts: string[] = [];
  if (row.type === 'SESSION') {
    if (row.courtName) parts.push(row.courtName);
    // The stored name already carries its own label («قاعة ٧»), so prefixing it
    // again reads «قاعة قاعة ٧».
    if (row.courtroom) parts.push(row.courtroom);
    if (row.lawyerName) parts.push(row.lawyerName);
    if (row.sessionStatus) parts.push(sessionStatusLabel(row.sessionStatus));
  } else if (row.type === 'EXPERT') {
    if (row.expertName) parts.push(row.expertName);
    if (row.nextAction) parts.push(row.nextAction);
  } else if (row.type === 'DEADLINE') {
    if (row.reviewStatus) parts.push(REVIEW_LABEL[row.reviewStatus] ?? row.reviewStatus);
  } else if (row.type === 'FILING') {
    // The chip already says «إيداع»; the line carries the reference and who took
    // it, not the enum again.
    if (row.referenceNo) parts.push(`مرجع ${row.referenceNo}`);
    if (row.authority) parts.push(row.authority);
  } else if (row.type === 'TASK') {
    if (row.assigneeName) parts.push(row.assigneeName);
    if (row.status) parts.push(TASK_STATUS[row.status] ?? row.status);
    if (row.priority) parts.push(label(PRIORITY, row.priority));
  }
  return parts.filter(Boolean).join(' · ');
}

export default function CalendarPage() {
  const [data, setData] = useState<Agenda | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(30);
  const [types, setTypes] = useState<string[]>([]);
  // الأرشيف بيغطي كل أنواع الصفوف: قضية مؤرشفة بتشيل جلساتها ومأموريات خبرائها
  // ومواعيدها وإيداعاتها ومهامها معاها.
  const [showArchived, setShowArchived] = useState(false);
  // A25: فلاتر المحكمة والمحامي والحالة — بتتبعت للخادم، مش بتتفلتر في الواجهة.
  const [courtId, setCourtId] = useState('');
  const [lawyerId, setLawyerId] = useState('');
  const [sessionStatus, setSessionStatus] = useState('');
  const [courts, setCourts] = useState<Array<{ id: string; name: string }>>([]);
  const [lawyers, setLawyers] = useState<Array<{ id: string; name: string }>>([]);
  const [showAnomalies, setShowAnomalies] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const from = todayCairo();
      const to = addDays(from, days);
      const qs = new URLSearchParams({ from, to });
      if (types.length) qs.set('types', types.join(','));
      if (showArchived) qs.set('includeArchived', '1');
      if (courtId) qs.set('courtId', courtId);
      if (lawyerId) qs.set('lawyerId', lawyerId);
      if (sessionStatus) qs.set('status', sessionStatus);
      const res = await api<Agenda>(`/agenda?${qs.toString()}`);
      setData({ ...res, items: Array.isArray(res.items) ? res.items : [], anomalies: Array.isArray(res.anomalies) ? res.anomalies : [] });
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, [days, types, showArchived, courtId, lawyerId, sessionStatus]);

  // القوايم من الخادم: المحاكم من الـbootstrap، والمحامون من المستخدمين (لو مسموح).
  useEffect(() => {
    apiSafe<{ courts?: Array<{ id: string; name: string }> }>('/reference/bootstrap').then((r) => setCourts(r?.courts ?? []));
    apiSafe<Array<{ id: string; fullNameAr?: string; name?: string; roles?: string[]; isActive?: boolean }>>('/users?limit=500').then((list) => {
      const rows = Array.isArray(list) ? list : [];
      setLawyers(
        rows
          .filter((u) => u.isActive !== false && (u.roles ?? []).some((r) => r === 'LAWYER' || r === 'ADMIN'))
          .map((u) => ({ id: u.id, name: u.fullNameAr ?? u.name ?? '' }))
      );
    });
  }, []);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const anomalies = useMemo(() => data?.anomalies ?? [], [data]);

  const groups = useMemo(() => {
    const map = new Map<string, AgendaRow[]>();
    for (const row of items) {
      const k = dayKeyOf(row);
      const arr = map.get(k) ?? [];
      arr.push(row);
      map.set(k, arr);
    }
    // Rows arrive sorted by `at`; a day's all-day entries come first.
    for (const arr of map.values()) {
      arr.sort((a, b) => Number(Boolean(b.allDay)) - Number(Boolean(a.allDay)) || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    }
    return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [items]);

  function toggleType(key: string) {
    setTypes((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">الأجندة المركزية</h1>
          <p className="muted">
            {data ? `${counted(data.count ?? items.length, EVENT_FORMS)} في المدى المحدد` : 'جارٍ التحميل…'}
          </p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((n) => (
            <button key={n} onClick={() => setDays(n)} className={days === n ? 'btn-primary' : 'btn-ghost'}>
              {arNum(n)} يوم
            </button>
          ))}
        </div>
      </div>

      <NewSessionForm onDone={load} />

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTypes([])} className={types.length === 0 ? 'btn-gold text-xs' : 'btn-ghost text-xs'}>
          الكل
        </button>
        {TYPES.map((tp) => (
          <button
            key={tp.key}
            type="button"
            onClick={() => toggleType(tp.key)}
            className={types.includes(tp.key) ? 'btn-gold text-xs' : 'btn-ghost text-xs'}
          >
            {tp.label}
          </button>
        ))}
        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          اعرض الأرشيف
        </label>
      </div>

      <div className="card card-pad grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          المحكمة
          <select value={courtId} onChange={(e) => setCourtId(e.target.value)} className="input mt-1">
            <option value="">كل المحاكم</option>
            {courts.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        {lawyers.length > 0 ? (
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            المحامي
            <select value={lawyerId} onChange={(e) => setLawyerId(e.target.value)} className="input mt-1">
              <option value="">كل المحامين</option>
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          حالة الجلسة
          <select value={sessionStatus} onChange={(e) => setSessionStatus(e.target.value)} className="input mt-1">
            <option value="">كل الحالات</option>
            <option value="SCHEDULED">مجدولة</option>
            <option value="COMPLETED">تمت</option>
            <option value="MISSED">لم تُحضَر</option>
            <option value="CANCELLED">ملغاة</option>
          </select>
        </label>
      </div>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {flash ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-4 py-3 text-sm text-ok">{flash}</div> : null}

      {anomalies.length > 0 ? (
        <div className="rounded-lg border border-[var(--warning-border)] bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <button type="button" className="flex w-full items-center justify-between gap-3 text-start" onClick={() => setShowAnomalies((v) => !v)}>
            <span className="font-semibold">فيه {arNum(anomalies.length)} مواعيد في التقويم ملهاش جلسة مسجلة</span>
            <span className="text-xs">{showAnomalies ? 'إخفاء' : 'اعرض القائمة'}</span>
          </button>
          <p className="mt-1 text-xs">هذه المواعيد موجودة في تقويم المكتب بلا جلسة مسجلة خلفها — ولا تُحتسب كجلسات.</p>
          {showAnomalies ? (
            <ul className="mt-2 space-y-1">
              {anomalies.map((a) => (
                <li key={a.id} className="rounded border border-[var(--warning-border)] bg-[var(--surface)] px-2 py-1 text-xs">
                  <div className="font-semibold">{a.title ?? 'بدون عنوان'}</div>
                  <div className="muted">
                    {[a.at ? (a.at.length <= 10 ? dateLabelOf(a.at.slice(0, 10)) : `${dateLabelOf(dayKeyOf({ id: a.id, type: 'SESSION', at: a.at }))} — ${t(a.at)}`) : null, a.status, a.kind]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {a.note ? <div className="text-[11px]">{a.note}</div> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {data === null && !error ? <div className="card"><Spinner /></div> : null}
      {data && items.length === 0 ? <Empty>لا توجد مواعيد في المدى المحدد.</Empty> : null}

      <div className="space-y-4">
        {groups.map(([key, rows]) => (
          <section key={key} className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">{dateLabelOf(key)}</h2>
              <span className="muted">{counted(rows.length, EVENT_FORMS)}</span>
            </div>
            <div className="tl">
              {rows.map((row) => (
                <div key={`${row.type}-${row.id}`} className="tl-row">
                  <div className="tl-time">{row.allDay ? '' : t(instantOf(row))}</div>
                  <div className="tl-body">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-navy/15 px-2 py-0.5 text-[11px] text-[var(--text)]/70">{TYPE_CHIP[row.type] ?? row.typeLabel ?? row.type}</span>
                      <span className="font-semibold">{mainLine(row)}</span>
                    </div>
                    {subLine(row) ? <div className="muted mt-0.5">{subLine(row)}</div> : null}
                    {row.type === 'SESSION' && canRecordDecision({ status: row.sessionStatus, whatHappened: row.whatHappened, needsResult: row.needsResult }) ? (
                      <DecisionForm
                        sessionId={row.id}
                        onDone={(res) => {
                          setFlash(
                            `تم تسجيل قرار الجلسة · المرحلة الحالية: ${label(CASE_STATUS, res.caseStatus)}` +
                              (res.nextSessionId ? ' · الجلسة الجديدة اتسجلت في الأجندة' : ''),
                          );
                          load();
                        }}
                      />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
