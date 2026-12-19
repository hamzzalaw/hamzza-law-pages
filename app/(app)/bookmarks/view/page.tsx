'use client';

// Bookmark screens: one page for all of them, because they are the same thing — a scoped
// list the server already computed, with the columns that matter for that bookmark.
//
// GET /api/bookmarks/:kind returns { key, title, count, caseCount, rows, limit, offset }.
// Every number in the header is the server's own: `count` is how many items the bookmark
// holds (a case can hold more than one, e.g. two appeal deadlines), `caseCount` is how many
// cases. The rows this page holds are only the page it asked for, so the two never mix.

import { Suspense, useCallback, useEffect, useState } from 'react';
import { REVIEW_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d, dt } from '@/lib/format';
import { Empty, Spinner, StatusBadge } from '@/components/ui';

type Row = Record<string, unknown>;

type BookmarkResponse = {
  key: string;
  title: string;
  count: number;
  caseCount: number;
  rows: Row[];
  limit: number;
  offset: number;
};

type Column = { key: string; label: string; render?: (row: Row) => React.ReactNode };

const KINDS = ['missed', 'appeal', 'needs-action', 'experts', 'reserved', 'suspended', 'stale', 'archive'] as const;

const MONEY = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 0 });

// The deposit comes back as numeric text ("6000.00"); show it as the office writes money.
function money(value: string): string {
  const n = Number(value);
  return Number.isFinite(n) ? `${MONEY.format(n)} ج.م` : `${value} ج.م`;
}

const s = (row: Row, key: string) => (row[key] === null || row[key] === undefined ? '' : String(row[key]));

function CaseCell({ row }: { row: Row }) {
  const id = s(row, 'caseId');
  const number = s(row, 'caseNumber');
  const internal = s(row, 'internalNumber');
  const body = (
    <span className="block">
      <span className="font-semibold text-[var(--text)]">{number || internal || 'القضية'}</span>
      {number && internal ? <span className="block text-xs text-[var(--text)]/45">{internal}</span> : null}
    </span>
  );
  if (!id) return body;
  return (
    <Link className="hover:underline" href={`/cases/view?id=${id}`}>
      {body}
    </Link>
  );
}

const DEPOSIT: Record<string, string> = {
  NOT_REQUIRED: 'غير مطلوبة',
  UNPAID: 'غير مدفوعة',
  PARTIALLY_PAID: 'مدفوعة جزئيًا',
  PAID: 'مدفوعة',
};

const _REVIEW: Record<string, string> = {
  DRAFT: 'مسودة',
  CALCULATED: 'محسوب',
  UNDER_REVIEW: 'تحت المراجعة',
  APPROVED: 'معتمد',
  ACTION_TAKEN: 'اتنفذ',
  EXPIRED: 'فات',
  CANCELLED: 'ملغي',
};

const SUSPENSION: Record<string, string> = {
  BY_AGREEMENT: 'وقف بالاتفاق',
  BY_COURT: 'وقف من المحكمة',
  STATUTORY: 'وقف قانوني',
  OTHER: 'وقف',
};

// The marker follows who wrote the date, not the state of the rule. A date still sitting on an
// unapproved rule is not a date yet: the server marks it PENDING_APPROVAL, withholds
// daysRemaining, and we show the rule's name instead of a day the office must not act on. A date
// a lawyer amended by hand is authoritative whatever the rule's approval state says, so it is
// printed with its countdown and nothing else. The one quiet note left is a rule edited after it
// was approved, because then the approval no longer covers the rule's current text.
function DeadlineDate({ row }: { row: Row }) {
  const pending = s(row, 'dateStatus') === 'PENDING_APPROVAL';
  if (pending) {
    return (
      <span className="badge bg-amber-50 text-amber-900">
        قاعدة غير معتمدة{s(row, 'ruleName') ? ` — ${s(row, 'ruleName')}` : ''}
      </span>
    );
  }
  const end = s(row, 'endDate');
  if (!end) return <span>لسه متحددش</span>;
  const staleRule = (row.ruleApproval as { stale?: boolean } | undefined)?.stale === true;
  return (
    <span>
      {d(end)}
      {staleRule ? <span className="ms-2 text-xs text-[var(--text)]/45">اعتماد القاعدة على نص سابق</span> : null}
    </span>
  );
}

function Remaining({ row }: { row: Row }) {
  if (s(row, 'dateStatus') === 'PENDING_APPROVAL') return <span>—</span>;
  const days = row.daysRemaining;
  if (typeof days !== 'number') return <span>—</span>;
  const tone = days < 0 ? 'text-danger' : days <= 7 ? 'text-warn' : 'text-[var(--text)]/60';
  const text = days === 0 ? 'النهاردة' : days === 1 ? 'بكرة' : days > 0 ? `${days} يوم` : `فات من ${Math.abs(days)} يوم`;
  return <span className={tone}>{text}</span>;
}

const SESSION_COLUMNS: Column[] = [
  { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
  { key: 'client', label: 'الموكل' },
  {
    key: 'court',
    label: 'المحكمة / القاعة',
    render: (row) => <span>{[s(row, 'court'), s(row, 'circuit'), s(row, 'courtroom')].filter(Boolean).join(' — ') || '—'}</span>,
  },
  { key: 'startsAt', label: 'الجلسة', render: (row) => <span>{s(row, 'startsAt') ? dt(s(row, 'startsAt')) : '—'}</span> },
  { key: 'latestAction', label: 'آخر إجراء', render: (row) => <span>{s(row, 'latestAction') || '—'}</span> },
  { key: 'nextRequiredAction', label: 'المطلوب', render: (row) => <span>{s(row, 'nextRequiredAction') || '—'}</span> },
];

const COLUMNS: Record<string, Column[]> = {
  missed: [
    ...SESSION_COLUMNS,
    {
      key: 'record',
      label: '',
      render: (row) =>
        s(row, 'caseId') ? (
          <Link className="btn-ghost whitespace-nowrap text-xs" href={`/cases/view?id=${s(row, 'caseId')}#session-${s(row, 'sessionId')}`}>
            سجّل النتيجة
          </Link>
        ) : null,
    },
  ],
  today: SESSION_COLUMNS,
  tomorrow: SESSION_COLUMNS,
  appeal: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'ruleName', label: 'الميعاد', render: (row) => <span>{s(row, 'ruleName') || s(row, 'procedureKey')}</span> },
    { key: 'startDate', label: 'البداية', render: (row) => <span>{s(row, 'startDate') ? d(s(row, 'startDate')) : '—'}</span> },
    { key: 'endDate', label: 'آخر ميعاد', render: (row) => <DeadlineDate row={row} /> },
    { key: 'daysRemaining', label: 'الباقي', render: (row) => <Remaining row={row} /> },
    {
      key: 'reviewStatus',
      label: 'المراجعة',
      render: (row) => <span>{label(REVIEW_STATUS, s(row, 'reviewStatus'))}</span>,
    },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
  ],
  experts: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'court', label: 'المحكمة', render: (row) => <span>{s(row, 'court') || '—'}</span> },
    {
      key: 'expert',
      label: 'الخبير',
      render: (row) => (
        <span>
          <span className="block">{s(row, 'expertName') || 'لسه متعينش'}</span>
          {s(row, 'expertOffice') ? <span className="block text-xs text-[var(--text)]/45">{s(row, 'expertOffice')}</span> : null}
        </span>
      ),
    },
    { key: 'appointmentAt', label: 'المأمورية', render: (row) => <span>{s(row, 'appointmentAt') ? dt(s(row, 'appointmentAt')) : 'لسه متحددش'}</span> },
    {
      key: 'deposit',
      label: 'الأمانة',
      render: (row) => (
        <span>
          {s(row, 'depositAmount') ? <span className="block">{money(s(row, 'depositAmount'))}</span> : null}
          <span className="block text-xs text-[var(--text)]/45">{DEPOSIT[s(row, 'depositStatus')] ?? s(row, 'depositStatus') ?? '—'}</span>
        </span>
      ),
    },
    {
      key: 'reportSubmittedAt',
      label: 'التقرير',
      render: (row) => <span>{s(row, 'reportSubmittedAt') ? `اتسلّم ${d(s(row, 'reportSubmittedAt'))}` : 'لسه'}</span>,
    },
    { key: 'nextAction', label: 'المطلوب', render: (row) => <span>{s(row, 'nextAction') || '—'}</span> },
  ],
  reserved: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    {
      key: 'court',
      label: 'المحكمة / الدائرة',
      render: (row) => <span>{[s(row, 'court'), s(row, 'circuit')].filter(Boolean).join(' — ') || '—'}</span>,
    },
    { key: 'reservedAt', label: 'تاريخ الحجز', render: (row) => <span>{s(row, 'reservedAt') ? dt(s(row, 'reservedAt')) : '—'}</span> },
    {
      key: 'judgmentAnnouncementAt',
      label: 'النطق بالحكم',
      render: (row) => <span>{s(row, 'judgmentAnnouncementAt') ? dt(s(row, 'judgmentAnnouncementAt')) : 'لسه متحددش'}</span>,
    },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
  ],
  'needs-action': [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'status', label: 'الحالة', render: (row) => <StatusBadge status={s(row, 'status')} /> },
    { key: 'requiredAction', label: 'المطلوب', render: (row) => <span>{s(row, 'requiredAction') || '—'}</span> },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
  ],
  stale: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'status', label: 'الحالة', render: (row) => <StatusBadge status={s(row, 'status')} /> },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
    { key: 'lastUpdatedAt', label: 'آخر تحديث', render: (row) => <span>{s(row, 'lastUpdatedAt') ? d(s(row, 'lastUpdatedAt')) : '—'}</span> },
  ],
  archive: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'archivedAt', label: 'تاريخ الأرشفة', render: (row) => <span>{s(row, 'archivedAt') ? dt(s(row, 'archivedAt')) : '—'}</span> },
    { key: 'archiveReason', label: 'سبب الأرشفة', render: (row) => <span>{s(row, 'archiveReason') || '—'}</span> },
  ],
  suspended: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    {
      key: 'suspensionType',
      label: 'الوقف',
      render: (row) => {
        const type = s(row, 'suspensionType');
        const reason = s(row, 'suspensionReason');
        if (!type && !reason) return <span className="text-[var(--text)]/45">غير مسجل</span>;
        return <span>{[SUSPENSION[type] ?? type, reason].filter(Boolean).join(' — ')}</span>;
      },
    },
    { key: 'suspensionDate', label: 'تاريخ الوقف', render: (row) => <span>{s(row, 'suspensionDate') ? d(s(row, 'suspensionDate')) : '—'}</span> },
    { key: 'reviewDate', label: 'مراجعة التعجيل', render: (row) => <span>{s(row, 'reviewDate') ? d(s(row, 'reviewDate')) : '—'}</span> },
    { key: 'requiredProcedure', label: 'الإجراء المطلوب', render: (row) => <span>{s(row, 'requiredProcedure') || '—'}</span> },
  ],
};

const LABELS: Record<string, string> = {
  missed: 'جلسات بلا نتيجة',
  appeal: 'مواعيد الطعون',
  'needs-action': 'قضايا تحتاج إجراء',
  experts: 'قضايا الخبراء',
  reserved: 'محجوزة للحكم',
  suspended: 'القضايا الموقوفة',
  stale: 'قضايا لم تُحدَّث',
  archive: 'الأرشيف',
};

const PAGE = 50;

function BookmarkInner() {
  const sp = useSearchParams();
  const kind = (sp.get('kind') ?? '').trim();
  const known = kind === 'today' || kind === 'tomorrow' || (KINDS as readonly string[]).includes(kind);

  const [data, setData] = useState<BookmarkResponse | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [days, setDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const query = useCallback(
    (offset: number) => `/bookmarks/${kind}?limit=${PAGE}&offset=${offset}${kind === 'stale' ? `&days=${days}` : ''}`,
    [days, kind],
  );

  const load = useCallback(async () => {
    if (!known) {
      setError('علامة مرجعية غير معروفة.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api<BookmarkResponse>(query(0));
      setData(res);
      setRows(res.rows ?? []);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [known, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const more = useCallback(async () => {
    if (!data) return;
    setLoadingMore(true);
    try {
      const next = await api<BookmarkResponse>(query(rows.length));
      setRows((current) => [...current, ...(next.rows ?? [])]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoadingMore(false);
    }
  }, [data, query, rows.length]);

  const columns = COLUMNS[kind] ?? COLUMNS['needs-action'];
  const title = data?.title || LABELS[kind] || 'علامة مرجعية';
  const remaining = data ? Math.max(data.count - rows.length, 0) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="h-title">{title}</h1>
          {data ? (
            <p className="text-sm text-[var(--text)]/60">
              {data.count === data.caseCount ? `${data.count} قضية` : `${data.count} بند · ${data.caseCount} قضية`}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {kind === 'stale' ? (
            <label className="flex items-center gap-2 text-xs text-[var(--text)]/60">
              من غير حركة من
              <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                <option value={30}>30 يوم</option>
                <option value={60}>60 يوم</option>
                <option value={90}>90 يوم</option>
              </select>
            </label>
          ) : null}
          <Link className="btn-ghost" href="/bookmarks">
            كل العلامات
          </Link>
        </div>
      </div>

      {loading ? <Spinner label="جارٍ تحميل القائمة…" /> : null}
      {error ? <Empty>{error}</Empty> : null}

      {!loading && !error && rows.length === 0 ? <Empty>لا يوجد شيء في هذه القائمة الآن.</Empty> : null}

      {rows.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-right text-xs text-[var(--text)]/55">
                {columns.map((column) => (
                  <th key={column.key} className="whitespace-nowrap p-2 font-medium">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${s(row, 'caseId')}-${s(row, 'deadlineId')}-${s(row, 'sessionId')}-${index}`}
                  className="border-t border-[var(--border)]"
                >
                  {columns.map((column) => (
                    <td key={column.key} className="p-2 align-top">
                      {column.render ? column.render(row) : s(row, column.key) || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {remaining > 0 ? (
            <div className="border-t border-[var(--border)] p-3 text-center">
              <button className="btn-ghost" onClick={more} disabled={loadingMore}>
                {loadingMore ? 'جارٍ التحميل…' : `عرض المزيد (${remaining} باقي)`}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

    </div>
  );
}

export default function BookmarkPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <BookmarkInner />
    </Suspense>
  );
}
