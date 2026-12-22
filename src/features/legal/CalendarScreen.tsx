'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Skeleton, Tabs } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD, longDate, num, timeHM } from '@/features/ui/format';
import { orUnknown, rawHint } from '../ui/labels';
import { DAY_FORMS, counted } from '@/lib/ar';

// الحقول لكل نوع بند، زي ما `GET /api/agenda` بيبعتها فعلاً (legal/agenda.ts).
// صف المحكمة مالوش `expertName` لأن جلسة المحكمة مفيهاش خبير — وده مش نقص،
// فالشاشة مابتعرضش «—» مكانه. كل حقل هنا مأخوذ من الرد مش مخترع.
type AgendaRow = {
  id: string;
  type: string;
  typeLabel?: string | null;
  at: string;
  startsAtCairo?: string | null;
  // الإيداع بيحصل في **يوم** مش في ساعة: `allDay: true` و`on: "YYYY-MM-DD"`.
  allDay?: boolean | null;
  on?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  lastAction?: { kind?: string | null; at?: string | null; label?: string | null; detail?: string | null } | null;
  // COURT_SESSION
  lawyerName?: string | null;
  courtName?: string | null;
  courtroom?: string | null;
  sessionStatus?: string | null;
  needsResult?: boolean | null;
  hasConflict?: boolean | null;
  // EXPERT_SESSION
  expertName?: string | null;
  assignmentNumber?: string | null;
  nextAction?: string | null;
  // DEADLINE
  procedureNameAr?: string | null;
  reviewStatus?: string | null;
  actionTaken?: string | null;
  actionTakenOn?: string | null;
  nextReminderAt?: string | null;
  // FILING
  filingKind?: string | null;
  referenceNo?: string | null;
  authority?: string | null;
  // TASK
  title?: string | null;
  status?: string | null;
  priority?: string | null;
  assigneeName?: string | null;
};

const REVIEW_LABEL: Record<string, string> = { CALCULATED: 'محسوب', ACTION_TAKEN: 'اتخذ إجراء' };
// أولوية المهمة وحالتها: القيمة الخام إنجليزي، وممنوع تتكتب على الشاشة.
const PRIORITY_LABEL: Record<string, string> = { URGENT: 'عاجلة', HIGH: 'عالية', MEDIUM: 'متوسطة', LOW: 'منخفضة' };
const TASK_STATUS_LABEL: Record<string, string> = {
  OPEN: 'مفتوحة',
  IN_PROGRESS: 'جارية',
  DONE: 'منتهية',
  CANCELLED: 'ملغاة',
};

// تفاصيل الصف: الحقول اللي تخص نوعه بس، بترتيب ثابت، ومفيش «—» على حقل
// ما اتبعتش — الغياب معناه «النوع ده مالوش الحقل»، مش «الخادم نسي».
function rowMeta(row: AgendaRow): string[] {
  const out: string[] = [];
  if (row.caseNumber) out.push(`قضية ${row.caseNumber}`);
  if (row.courtName) out.push(row.courtName);
  if (row.courtroom) out.push(`قاعة ${row.courtroom}`);
  if (row.lawyerName) out.push(`المحامي ${row.lawyerName}`);
  if (row.expertName) out.push(`خبير ${row.expertName}`);
  if (row.assignmentNumber) out.push(`مأمورية ${row.assignmentNumber}`);
  if (row.procedureNameAr) out.push(row.procedureNameAr);
  if (row.reviewStatus) out.push(orUnknown(row.reviewStatus, REVIEW_LABEL, 'مراجعة غير مسجّلة') ?? '');
  if (row.filingKind) out.push(row.filingKind);
  if (row.referenceNo) out.push(`مرجع ${row.referenceNo}`);
  if (row.authority) out.push(row.authority);
  if (row.assigneeName) out.push(row.assigneeName);
  if (row.priority) out.push(orUnknown(row.priority, PRIORITY_LABEL, 'أولوية غير مسجّلة') ?? '');
  if (row.status) out.push(orUnknown(row.status, TASK_STATUS_LABEL, 'حالة غير مسجّلة') ?? '');
  // لو `nextAction` هو نفسه عنوان الصف (مفيش title)، مش بنكرره في سطر التفاصيل.
  if (row.nextAction && row.title) out.push(row.nextAction);
  if (row.needsResult) out.push('محتاج نتيجة');
  if (row.hasConflict) out.push('فيه تعارض');
  return out.filter(Boolean);
}
type Anomaly = { kind?: string | null; id: string; title?: string | null; note?: string | null };
type Agenda = { from?: string; to?: string; count?: number; items?: AgendaRow[]; anomalies?: Anomaly[] };

const TYPE_FILTERS = [
  { id: 'SESSION', label: 'الجلسات' },
  { id: 'EXPERT', label: 'الخبراء' },
  { id: 'DEADLINE', label: 'المواعيد' },
  { id: 'FILING', label: 'الإيداعات' },
  { id: 'TASK', label: 'المهام' },
];

// القيم الخمسة اللي `GET /api/agenda` بيرجّعها فعلًا — قياس حي ٢٢ ديسمبر.
const TYPE_LABEL: Record<string, string> = {
  SESSION: 'جلسة',
  EXPERT: 'مأمورية خبير',
  DEADLINE: 'ميعاد قانوني',
  FILING: 'إيداع',
  TASK: 'مهمة',
};

// قيم شُفناها في رد حي الساعة ١١:٤٧ النهاردة (`type: "COURT_SESSION"`). الخمسة اللي
// فوق هي المعتمدة، ودول احتياطي عشان صف قديم مايتعرضش «نوع غير مسجّل» — **مش
// بديل عن تأكيد الخادم**، والسؤال مفتوح في التقرير.
const LEGACY_TYPE_LABEL: Record<string, string> = {
  COURT_SESSION: 'جلسة محكمة',
  EXPERT_SESSION: 'جلسة خبير',
  JUDGMENT_ANNOUNCEMENT: 'النطق بالحكم',
  CLIENT_APPOINTMENT: 'موعد موكل',
  FILING_DEADLINE: 'ميعاد إيداع',
  TASK_DEADLINE: 'ميعاد مهمة',
  OTHER: 'حركة أخرى',
};

function typeLabelOf(row: { type: string; typeLabel?: string | null }): string {
  if (row.typeLabel) return row.typeLabel;
  return orUnknown(row.type, { ...LEGACY_TYPE_LABEL, ...TYPE_LABEL }, 'نوع غير مسجّل') ?? row.type;
}

const TYPE_TONE: Record<string, 'gold' | 'info' | 'warning' | 'danger' | 'neutral'> = {
  SESSION: 'gold',
  EXPERT: 'info',
  DEADLINE: 'warning',
  FILING: 'warning',
  TASK: 'neutral',
  COURT_SESSION: 'gold',
  EXPERT_SESSION: 'info',
  JUDGMENT_ANNOUNCEMENT: 'danger',
  CLIENT_APPOINTMENT: 'neutral',
  FILING_DEADLINE: 'warning',
  TASK_DEADLINE: 'warning',
  OTHER: 'neutral',
};

function isoDaysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function CalendarScreen() {
  const [range, setRange] = useState('30');
  const [types, setTypes] = useState<string[]>([]);

  const load = useCallback(async () => {
    const from = new Date().toISOString().slice(0, 10);
    const to = isoDaysAhead(Number(range));
    const qs = new URLSearchParams({ from, to });
    if (types.length > 0) qs.set('types', types.join(','));
    return api<Agenda>(`/agenda?${qs.toString()}`);
  }, [range, types]);

  const { data, error, loading, reload } = useResource(load, [range, types]);
  const rows = data?.items ?? [];

  const days = useMemo(() => {
    const map = new Map<string, AgendaRow[]>();
    for (const row of rows) {
      const key = dateYMD(row.at);
      const bucket = map.get(key) ?? [];
      bucket.push(row);
      map.set(key, bucket);
    }
    return Array.from(map.entries());
  }, [rows]);

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="التقويم"
        title="أجندة المكتب"
        hint="جلسات ومواعيد قانونية ومأموريات خبراء ومهام في تايم لاين واحد، من نفس المصدر اللي بيغذّي التنبيهات."
        primary={
          <Button variant="ghost" onClick={() => reload()} loading={loading}>
            تحديث
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          نوع البند
        </span>
        {TYPE_FILTERS.map((t) => {
          const on = types.includes(t.id);
          return (
            <Button
              key={t.id}
              variant={on ? 'gold' : 'secondary'}
              size="sm"
              onClick={() => setTypes((prev) => (prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]))}
            >
              {t.label}
            </Button>
          );
        })}
        {types.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={() => setTypes([])}>
            كل الأنواع
          </Button>
        ) : null}
      </div>

      <div className="max-w-[420px]">
        <Tabs
          tabs={[
            { id: '30', label: '٣٠ يوم' },
            { id: '60', label: '٦٠ يوم' },
            { id: '90', label: '٩٠ يوم' },
          ]}
          value={range}
          onChange={setRange}
        />
      </div>

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      {data?.anomalies?.length ? (
        <Alert tone="warning" title="محتاج مراجعة">
          {data.anomalies
            .slice(0, 3)
            .map((a) => a.title ?? a.kind ?? a.id)
            .join(' — ')}
        </Alert>
      ) : null}

      {loading ? (
        <Card>
          <div className="flex flex-col gap-2">
            <Skeleton h={40} />
            <Skeleton h={40} />
            <Skeleton h={40} />
          </div>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title={`مفيش حركة في ${counted(Number(range), DAY_FORMS)}`}
            hint="المدى ده فاضي من الجلسات والمواعيد والمهام. جرّب مدى أطول."
            action={
              <Button variant="ghost" onClick={() => setRange('90')}>
                شوف ٩٠ يوم
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {days.map(([day, list]) => (
            <Card key={day} pad={false}>
              <div
                className="flex items-center justify-between px-4 py-2.5"
                style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}
              >
                <span className="text-[12px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  {longDate(list[0].at)}
                </span>
                <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  {num(list.length)} حركة
                </span>
              </div>
              <ul className="m-0 flex list-none flex-col p-0">
                {list.map((row) => (
                  <li
                    key={`${row.type}-${row.id}`}
                    className="flex flex-wrap items-start gap-3 px-4 py-3"
                    style={{ borderTop: '1px solid var(--border)' }}
                  >
                    <span className="min-w-[62px] text-[12px] font-bold" style={{ color: 'var(--accent-ink)' }}>
                      {row.allDay ? 'طوال اليوم' : timeHM(row.at)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span title={row.typeLabel ? undefined : rawHint(row.type)}>
                          <Badge tone={TYPE_TONE[row.type] ?? 'neutral'}>{typeLabelOf(row)}</Badge>
                        </span>
                        <span className="text-[13.5px] font-semibold">
                          {row.title ?? row.procedureNameAr ?? row.nextAction ?? row.lastAction?.label ?? 'حركة'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        {row.caseNumber && row.caseId ? (
                          <Link
                            href={`/cases/view?id=${row.caseId}`}
                            className="no-underline"
                            style={{ color: 'var(--accent-ink)', fontWeight: 700 }}
                          >
                            قضية {row.caseNumber}
                          </Link>
                        ) : row.caseNumber ? (
                          <span>قضية {row.caseNumber}</span>
                        ) : null}
                        {rowMeta(row)
                          .filter((t) => !(row.caseNumber && t === `قضية ${row.caseNumber}`))
                          .map((t) => (
                            <span key={t}>— {t}</span>
                          ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
