'use client';

// One page for every bookmark, because they are the same thing: a scoped list the
// server already computed, with the columns that matter for that bookmark.
//
// GET /api/bookmarks/:kind returns { key, title, count, caseCount, rows, limit, offset }.
// Every number in the header is the server's own: `count` is how many items the bookmark
// holds (a case can hold more than one, e.g. two appeal deadlines), `caseCount` is how many
// cases. The rows on this page are only the page it asked for, so the two never mix.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { CASE_STATUS, REVIEW_STATUS, label } from '@/lib/enums';
import { d, dt } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, Select, Skeleton, Table } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { CASE_FORMS, DAY_FORMS, arNum, counted, daysLeftText } from '@/lib/ar';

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

// The API sends instants as ISO with Z, and day-only fields (startDate, endDate,
// suspensionDate, reviewDate...) as YYYY-MM-DD with no time. A day-only value is printed as it
// came: adding a time to it would shift the day for anyone east or west of UTC.
const when = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? d(value) : dt(value));

const MUTED = { color: 'var(--text-muted)' } as const;

function CaseCell({ row }: { row: Row }) {
  const id = s(row, 'caseId');
  const number = s(row, 'caseNumber');
  const internal = s(row, 'internalNumber');
  const body = (
    <span className="block">
      <span className="font-semibold">{number || internal || 'القضية'}</span>
      {number && internal ? (
        <span className="block text-[11px]" style={MUTED}>
          {internal}
        </span>
      ) : null}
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
      <span className="text-[11.5px] font-semibold" style={{ color: 'var(--warning)' }}>
        قاعدة غير معتمدة{s(row, 'ruleName') ? ` — ${s(row, 'ruleName')}` : ''}
      </span>
    );
  }
  const end = s(row, 'endDate');
  if (!end) return <span style={MUTED}>لسه متحددش</span>;
  const staleRule = (row.ruleApproval as { stale?: boolean } | undefined)?.stale === true;
  return (
    <span>
      {d(end)}
      {staleRule ? (
        <span className="ms-2 text-[11px]" style={MUTED}>
          اعتماد القاعدة على نص سابق
        </span>
      ) : null}
    </span>
  );
}

function Remaining({ row }: { row: Row }) {
  if (s(row, 'dateStatus') === 'PENDING_APPROVAL') return <span style={MUTED}>—</span>;
  const days = row.daysRemaining;
  if (typeof days !== 'number') return <span style={MUTED}>—</span>;
  const color = days < 0 ? 'var(--danger)' : days <= 7 ? 'var(--warning)' : 'var(--text-muted)';
  const text =
    days === 0 ? 'النهاردة' : days === 1 ? 'بكرة' : days > 0 ? daysLeftText(days) : `فات من ${counted(Math.abs(days), DAY_FORMS)}`;
  return (
    <span className="font-semibold" style={{ color }}>
      {text}
    </span>
  );
}

const SESSION_COLUMNS: Column[] = [
  { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
  { key: 'client', label: 'الموكل' },
  {
    key: 'court',
    label: 'المحكمة / القاعة',
    render: (row) => <span>{[s(row, 'court'), s(row, 'circuit'), s(row, 'courtroom')].filter(Boolean).join(' — ') || '—'}</span>,
  },
  { key: 'startsAt', label: 'الجلسة', render: (row) => <span>{s(row, 'startsAt') ? when(s(row, 'startsAt')) : '—'}</span> },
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
          <Link href={`/cases/view?id=${s(row, 'caseId')}#session-${s(row, 'sessionId')}`}>
            <Button variant="ghost" size="sm">
              سجّل النتيجة
            </Button>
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
    { key: 'reviewStatus', label: 'المراجعة', render: (row) => <span>{label(REVIEW_STATUS, s(row, 'reviewStatus'))}</span> },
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
          {s(row, 'expertOffice') ? (
            <span className="block text-[11px]" style={MUTED}>
              {s(row, 'expertOffice')}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'appointmentAt',
      label: 'المأمورية',
      render: (row) => <span>{s(row, 'appointmentAt') ? when(s(row, 'appointmentAt')) : 'لسه متحددش'}</span>,
    },
    {
      key: 'deposit',
      label: 'الأمانة',
      render: (row) => (
        <span>
          {s(row, 'depositAmount') ? <span className="block">{money(s(row, 'depositAmount'))}</span> : null}
          <span className="block text-[11px]" style={MUTED}>
            {DEPOSIT[s(row, 'depositStatus')] ?? s(row, 'depositStatus') ?? '—'}
          </span>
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
    { key: 'reservedOn', label: 'تاريخ الحجز', render: (row) => <span>{s(row, 'reservedOn') ? d(s(row, 'reservedOn')) : '—'}</span> },
    { key: 'reservedAt', label: 'وقت الجلسة', render: (row) => <span>{s(row, 'reservedAt') ? when(s(row, 'reservedAt')) : '—'}</span> },
    {
      key: 'judgmentAnnouncementAt',
      label: 'النطق بالحكم',
      render: (row) => <span>{s(row, 'judgmentAnnouncementAt') ? when(s(row, 'judgmentAnnouncementAt')) : 'لسه متحددش'}</span>,
    },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
  ],
  'needs-action': [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'status', label: 'الحالة', render: (row) => <Badge>{label(CASE_STATUS, s(row, 'status'))}</Badge> },
    { key: 'requiredAction', label: 'المطلوب', render: (row) => <span>{s(row, 'requiredAction') || '—'}</span> },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
  ],
  stale: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'status', label: 'الحالة', render: (row) => <Badge>{label(CASE_STATUS, s(row, 'status'))}</Badge> },
    { key: 'lawyer', label: 'المحامي', render: (row) => <span>{s(row, 'lawyer') || '—'}</span> },
    {
      key: 'lastUpdatedAt',
      label: 'آخر تحديث',
      render: (row) => <span>{s(row, 'lastUpdatedAt') ? d(s(row, 'lastUpdatedAt')) : '—'}</span>,
    },
  ],
  archive: [
    { key: 'case', label: 'القضية', render: (row) => <CaseCell row={row} /> },
    { key: 'client', label: 'الموكل' },
    { key: 'archivedAt', label: 'تاريخ الأرشفة', render: (row) => <span>{s(row, 'archivedAt') ? when(s(row, 'archivedAt')) : '—'}</span> },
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
        if (!type && !reason) return <span style={MUTED}>غير مسجل</span>;
        return <span>{[SUSPENSION[type] ?? type, reason].filter(Boolean).join(' — ')}</span>;
      },
    },
    {
      key: 'suspensionDate',
      label: 'تاريخ الوقف',
      render: (row) => <span>{s(row, 'suspensionDate') ? d(s(row, 'suspensionDate')) : '—'}</span>,
    },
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

export function BookmarksViewScreen() {
  const sp = useSearchParams();
  const kind = (sp.get('kind') ?? '').trim();
  const known = kind === 'today' || kind === 'tomorrow' || (KINDS as readonly string[]).includes(kind);

  const [data, setData] = useState<BookmarkResponse | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [days, setDays] = useState('30');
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
  const subtitle = data
    ? data.count === data.caseCount
      ? `${counted(data.count, CASE_FORMS)}`
      : `${arNum(data.count)} بند — ${counted(data.caseCount, CASE_FORMS)}`
    : undefined;

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="العلامات المرجعية"
        title={title}
        hint={subtitle}
        primary={
          <Link href="/bookmarks">
            <Button variant="ghost">كل العلامات</Button>
          </Link>
        }
      />

      {kind === 'stale' ? (
        <div className="max-w-[220px]">
          <Select
            label="من غير حركة من"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            options={[
              { value: '30', label: '30 يوم' },
              { value: '60', label: '60 يوم' },
              { value: '90', label: '90 يوم' },
            ]}
          />
        </div>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} h={44} />
          ))}
        </div>
      ) : null}
      {!loading && error ? <ErrorState hint={error} onRetry={load} /> : null}

      {!loading && !error && rows.length === 0 ? (
        <EmptyState title="مفيش حاجة هنا دلوقتي" hint="القايمة بتتحدّث من الخادم لحظة الفتح." />
      ) : null}

      {rows.length > 0 ? (
        <>
          {/* A bookmark carries eight columns at its widest; on a phone the table only
              scrolls sideways and wraps every cell to three lines, so the same rows are
              laid out as cards below the tablet width. */}
          <div className="flex flex-col gap-2 lg:hidden">
            {rows.map((row, index) => (
              <Card key={`m-${s(row, 'caseId')}-${index}`}>
                <div className="flex flex-col gap-1.5">
                  {columns.map((column) => {
                    const value = column.render ? column.render(row) : s(row, column.key) || '—';
                    if (!column.label) {
                      return (
                        <div key={column.key} className="pt-1">
                          {value}
                        </div>
                      );
                    }
                    return (
                      <div key={column.key} className="flex items-start justify-between gap-3">
                        <span className="shrink-0 text-[11.5px] font-semibold" style={MUTED}>
                          {column.label}
                        </span>
                        <span className="text-end text-[13px]">{value}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>

          <div className="hidden lg:block">
            <Table columns={columns.map((c) => ({ key: c.key, label: c.label }))} empty="مفيش حاجة هنا دلوقتي">
              {rows.map((row, index) => (
                <tr
                  key={`${s(row, 'caseId')}-${s(row, 'deadlineId')}-${s(row, 'sessionId')}-${index}`}
                  className="border-t border-[var(--border)]"
                >
                  {columns.map((column) => (
                    <td key={column.key} className="px-3 py-2.5 align-top">
                      {column.render ? column.render(row) : s(row, column.key) || <span style={MUTED}>—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </Table>
          </div>

          {remaining > 0 ? (
            <div className="flex justify-center">
              <Button variant="ghost" onClick={more} loading={loadingMore}>
                عرض المزيد ({remaining} باقي)
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
