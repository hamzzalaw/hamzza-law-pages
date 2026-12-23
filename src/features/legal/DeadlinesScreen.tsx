'use client';

import { useCallback, useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '@/components';
import { ChipBar } from '@/features/ui/kit';
import { ScreenHeader, countdownTone } from './components/screen-header';
import { RenewalModal } from './components/renewal-modal';
import { RenewalHistory } from './components/renewal-history';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD } from '@/features/ui/format';
import { RuleApprovalCompare, type RuleApproval } from '@/components/RuleApprovalCompare';
import { CreateDeadlineForm, FilingForm, ReviewDeadlineForm } from '@/components/DeadlineForms';
import { draftKeys } from '@/lib/session-draft';
import { Modal } from '@/components/ds';
import { orUnknown, rawHint } from '../ui/labels';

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
  daysLeft: number | null;
  daysLeftProvisional?: number | null;
  holidayAdjusted: boolean;
  ruleName?: string | null;
  legalNotes?: string | null;
  holidayAdjustment?: { adjusted?: boolean; nearEstimatedHoliday?: boolean; note?: string | null } | null;
  actionTakenAt: string | null;
  dateFinality?: string | null;
  dateFinalityLabel?: string | null;
  dateFinalityReason?: string | null;
  lawNotice?: string | null;
  nearEstimatedHolidayName?: string | null;
  // حالة التجديد بعد الشطب — الخادم بيحسبها وبيرجّع الليبل العربي جاهز.
  // `urgency: null` معناها الميعاد اتقفل (اتجدد أو اتلغي)، ومفيش إجراء يتعرض.
  renewalUrgency?: { urgency: string | null; daysLeft: number | null; labelAr: string; warnDays: number } | null;
  // اعتماد نص القاعدة: النص المعتمد مقابل النص الحالي، والحالة اللي الخادم بيحسبها.
  ruleApproval?: RuleApproval | null;
};
type Response = {
  total: number;
  page?: number;
  limit?: number;
  truncated?: boolean;
  items: Deadline[];
  counters: { overdue: number; dueToday: number; dueSoon: number; awaitingReview: number };
  today: string;
};

const REVIEW: Record<string, { label: string; tone: 'warning' | 'success' | 'info' | 'neutral' }> = {
  // «محتاج مراجعة» حالة إجرائية مش وقت. الكهرماني في النظام معناه «الوقت
  // بيضغط» — ولما الشارتين يبقوا كهرماني جنب بعض، بيقولوا نفس الحاجة بصوت أعلى.
  // القيم اللي الخادم بيبعتها فعلًا (مقاسة على `/api/deadlines`): CALCULATED
  // وACTION_TAKEN. PENDING/UNDER_REVIEW كانوا تخمين، فالميعاد المحسوب مكانش
  // بياخد شارة ولا بيظهر عليه زرار المراجعة.
  CALCULATED: { label: 'محتاج مراجعة', tone: 'neutral' },
  PENDING: { label: 'محتاج مراجعة', tone: 'neutral' },
  UNDER_REVIEW: { label: 'تحت المراجعة', tone: 'info' },
  REVIEWED: { label: 'اتراجع', tone: 'info' },
  APPROVED: { label: 'معتمد', tone: 'success' },
  ESTIMATED: { label: 'تقديري', tone: 'neutral' },
  ACTION_TAKEN: { label: 'اتنفّذ', tone: 'success' },
  CANCELLED: { label: 'ملغي', tone: 'neutral' },
};

// لون الشارة من حالة الخادم، والنص من `labelAr` زي ما هو — مفيش نسخة تانية من الليبل.
const URGENCY_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  OK: 'success',
  DUE_SOON: 'warning',
  EXPIRED_NEEDS_DECISION: 'danger',
};

const PAGE_SIZE = 20;

// 'archived': مواعيد قضايا مؤرشفة. الخادم بقى بيستثنيها من القوايم الافتراضية،
// فمن غير شريحة صريحة تبقى غير قابلة للوصول من أي مكان.
type Filter = 'all' | 'overdue' | 'today' | 'soon' | 'review' | 'archived';

type Rule = { procedureKey: string; nameAr: string };

export function DeadlinesScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  // شرائح النوع: المفاتيح من `/deadlines/rules` — نفس المفاتيح اللي الخادم بيفلتر بيها،
  // مفيش قايمة مكتوبة في الواجهة.
  const [procedure, setProcedure] = useState('');
  const [page, setPage] = useState(1);
  // تسجيل الإيداع ومراجعة الميعاد: الفورمين كانوا مبنيين ومش موصولين، فالمحامي
  // مكانش عنده طريق يسجل إيداع أو يعتمد مراجعة من الشاشة خالص.
  // إنشاء ميعاد: الفورم كان مبني ومش موصول، يعني مفيش طريق في النظام كله
  // تسجّل ميعاد جديد من الشاشة. الميعاد هو المنتج، فده مش نقص رفاهية.
  const [creating, setCreating] = useState(false);
  const [filing, setFiling] = useState<{ id: string; label: string } | null>(null);
  // فيه مسودة إيداع محفوظة؟ (الجلسة انتهت والطلب رجع ٤٠١) — بنفتح البانل تاني لوحده
  // عشان المستخدم مايدوّرش على الميعاد ويكتب من الأول.
  useEffect(() => {
    const keys = draftKeys('deadline-filing:');
    if (keys.length === 0) return;
    const id = keys[0].slice('deadline-filing:'.length);
    if (id) setFiling({ id, label: 'مسودة محفوظة' });
  }, []);
  const [reviewing, setReviewing] = useState<{ id: string; label: string } | null>(null);
  const [renewing, setRenewing] = useState<Deadline | null>(null);
  const [flash, setFlash] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);
  const rules = useResource<{ items: Rule[] }>(
    useCallback(async () => api<{ items: Rule[] }>('/deadlines/rules'), []),
    [],
  );
  const procedures = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rules.data?.items ?? []) {
      if (r.procedureKey && !seen.has(r.procedureKey)) seen.set(r.procedureKey, r.nameAr || r.procedureKey);
    }
    return [...seen.entries()].map(([key, label]) => ({ key, label }));
  }, [rules.data]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('page', String(page));
    if (procedure) params.set('procedureKey', procedure);
    // The server filters by reviewStatus in `status`, and by an explicit flag
    // for overdue. Pagination is page/limit, and `total` is the office count.
    if (filter === 'overdue') params.set('overdue', '1');
    else if (filter === 'all') params.set('open', '1');
    if (filter === 'review') params.set('status', 'PENDING');
    if (filter === 'archived') params.set('includeArchived', '1');
    const qs = params.toString();
    return api<Response>(`/deadlines${qs ? `?${qs}` : ''}`);
  }, [filter, procedure, page]);

  const { data, error, loading, reload } = useResource(load, [filter, procedure, page]);
  const rows = data?.items ?? [];
  const counters = data?.counters;

  const chips: Array<{ key: Filter; label: string; count?: number }> = useMemo(
    () => [
      { key: 'all', label: 'الكل', count: data?.total },
      { key: 'overdue', label: 'فات ميعادها', count: counters?.overdue },
      { key: 'today', label: 'النهاردة', count: counters?.dueToday },
      { key: 'soon', label: 'قريب', count: counters?.dueSoon },
      { key: 'review', label: 'محتاج مراجعة', count: counters?.awaitingReview },
      { key: 'archived', label: 'قضايا مؤرشفة' },
    ],
    [data?.total, counters],
  );

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="المواعيد القانونية"
        title="المواعيد المحسوبة"
        hint="كل ميعاد محسوب من قواعد المكتب ومن العطلات الرسمية. الميعاد اللي لسه ما اتراجعش بيظهر كتقديري لحد ما المكتب يعتمده."
        primary={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="gold" onClick={() => setCreating(true)}>
              ميعاد جديد
            </Button>
            <Button variant="ghost" onClick={() => setFilter('review')}>
              راجع المواعيد المستنية
            </Button>
          </div>
        }
        secondary={
          <Button variant="ghost" onClick={() => reload()} loading={loading}>
            تحديث
          </Button>
        }
      />

      <ChipBar
        label="تصفية المواعيد"
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setPage(1);
        }}
        options={chips.map((c) => ({ value: c.key, label: c.label, count: c.count }))}
      />

      {procedures.length > 0 ? (
        <ChipBar
          label="نوع الإجراء"
          value={procedure}
          onChange={(v) => {
            setProcedure(v);
            setPage(1);
          }}
          options={[{ value: '', label: 'كل الإجراءات' }, ...procedures.map((p) => ({ value: p.key, label: p.label }))]}
        />
      ) : null}

      {flash ? (
        <Alert tone={flash.tone === 'warning' ? 'warning' : 'success'} onClose={() => setFlash(null)}>
          {flash.text}
        </Alert>
      ) : null}

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      {renewing ? (
        <RenewalModal
          open
          onClose={() => setRenewing(null)}
          deadlineId={renewing.id}
          caseId={renewing.caseId}
          caseLabel={`${renewing.caseNumber} / ${renewing.caseYear}`}
          onDone={({ outsideWindow, methodLabelAr }) => {
            setRenewing(null);
            setFlash(
              outsideWindow
                ? {
                    tone: 'warning',
                    text: 'اتسجل الإعلان بعد الميعاد — القرار للمحامي. الجلسة والإعلان هما اللي اتسجلوا، وحالة القضية زي ما هي.',
                  }
                : {
                    tone: 'success',
                    text: `اتسجل إعلان التجديد${methodLabelAr ? ` (${methodLabelAr})` : ''} والجلسة. حالة القضية زي ما هي.`,
                  },
            );
            reload();
          }}
        />
      ) : null}

      {/* الخطأ بيقفل القايمة والفاضي: `error` بيغلب `empty` — الشاشة ماينفعش
          تقول «مفيش مواعيد» والبيانات ماوصلتش أصلاً. */}
      {error ? null : loading ? (
        <Card>
          <div className="flex flex-col gap-2">
            <Skeleton h={46} />
            <Skeleton h={46} />
            <Skeleton h={46} />
          </div>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title="مفيش مواعيد في التصنيف ده"
            hint="المواعيد بتتولد لما جلسة تتسجل أو إجراء يتفتح على القضية، وبتحتاج اعتماد المكتب."
            action={
              <Button variant="ghost" onClick={() => setFilter('all')}>
                شوف كل المواعيد
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((d) => {
            const tone = countdownTone(d.daysLeft);
            // حالة مش معروفة في الواجهة ماتتعرضش ككود خام — بتفضل من غير شارة.
            const review = REVIEW[d.reviewStatus] ?? null;
            return (
              <Card key={d.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14.5px] font-bold">{d.procedureNameAr ?? d.procedureKey}</span>
                      <Badge tone={tone.tone} dot>
                        {tone.label}
                      </Badge>
                      {review ? <Badge tone={review.tone}>{review.label}</Badge> : null}
                      {/* `labelAr` فاضية لما الميعاد لسه في ميعاده (urgency: OK) — مفيش شارة من غير نص. */}
                      {d.renewalUrgency?.labelAr ? (
                        <Badge tone={URGENCY_TONE[d.renewalUrgency.urgency ?? ''] ?? 'neutral'}>{d.renewalUrgency.labelAr}</Badge>
                      ) : null}
                      {d.holidayAdjusted ? <Badge tone="info">اتظبط بالعطلات</Badge> : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      <Link
                        href={`/cases/view?id=${d.caseId}`}
                        className="no-underline"
                        style={{ color: 'var(--accent-ink)', fontWeight: 700 }}
                      >
                        قضية {d.caseNumber} / {d.caseYear}
                      </Link>
                      <span>— بدأ {dateYMD(d.startDate)}</span>
                      {d.endDate ? <span>— ينتهي {dateYMD(d.endDate)}</span> : null}
                      {d.actionTakenAt ? <span>— اتنفّذ {dateYMD(d.actionTakenAt)}</span> : null}
                    </div>
                  </div>
                  {/* لما النص القانوني يبقى متغيّر بعد الاعتماد، «المصدر القانوني» بتتفتح لوحدها:
                      // التنبيه بيقول «فيه تغيير» والمقارنة هي اللي بتقول «إيه». قفلها هنا معناه
                      // إننا بلّغنا عن مشكلة وقفلنا الحل. وفي الحالة العادية تفضل مطوية. */}
                  <details className="max-w-[46ch]" open={d.ruleApproval?.stale === true}>
                    <summary className="cursor-pointer text-[11.5px] font-bold" style={{ color: 'var(--accent-ink)' }}>
                      المصدر القانوني
                    </summary>
                    <div className="mt-1 text-[11.5px] leading-6" style={{ color: 'var(--text-muted)' }}>
                      <div title={rawHint(d.dateFinality)}>{d.dateFinalityLabel ?? orUnknown(d.dateFinality) ?? 'حساب المكتب'}</div>
                      {d.ruleName ? <div>القاعدة: {d.ruleName}</div> : null}
                      {d.dateFinalityReason ? <div>{d.dateFinalityReason}</div> : null}
                      {d.holidayAdjustment?.nearEstimatedHoliday ? (
                        <div>قريب من عطلة تقديرية{d.holidayAdjustment.note ? ` — ${d.holidayAdjustment.note}` : ''}</div>
                      ) : null}
                      {d.legalNotes ? <div>{d.legalNotes}</div> : null}
                      <RuleApprovalCompare rule={d.ruleApproval} />
                    </div>
                  </details>
                </div>
                {d.lawNotice ? (
                  <div className="mt-3">
                    <Alert tone="warning">{d.lawNotice}</Alert>
                  </div>
                ) : null}
                <RenewalHistory deadlineId={d.id} />
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {d.renewalUrgency && d.renewalUrgency.urgency !== null && d.reviewStatus !== 'CANCELLED' ? (
                    <Button variant="gold" onClick={() => setRenewing(d)}>
                      سجّل إعلان التجديد
                    </Button>
                  ) : null}
                  {d.reviewStatus !== 'CANCELLED' ? (
                    <>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setFiling({ id: d.id, label: `${d.caseNumber}/${d.caseYear} — ${d.procedureNameAr ?? d.procedureKey}` })
                        }
                      >
                        سجّل الإيداع
                      </Button>
                      {/* المراجعة مطلوبة كمان لما القاعدة اتغيّرت بعد الاعتماد:
                          الميعاد «معتمد» لكن الأساس اللي اتحسب عليه اتبدّل، وده
                          أخطر من ميعاد لسه ما اتراجعش. */}
                      {d.reviewStatus === 'CALCULATED' ||
                      d.reviewStatus === 'PENDING' ||
                      d.reviewStatus === 'UNDER_REVIEW' ||
                      d.ruleApproval?.stale === true ||
                      d.ruleApproval?.needsRederivation === true ? (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setReviewing({ id: d.id, label: `${d.caseNumber}/${d.caseYear} — ${d.procedureNameAr ?? d.procedureKey}` })
                          }
                        >
                          راجع الميعاد
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {creating ? (
        <Modal open onClose={() => setCreating(false)} title="ميعاد جديد" width={720}>
          <CreateDeadlineForm
            onDone={() => {
              setCreating(false);
              reload();
            }}
          />
        </Modal>
      ) : null}

      {filing ? (
        <Modal open onClose={() => setFiling(null)} title={`تسجيل الإيداع — ${filing.label}`}>
          <FilingForm
            deadlineId={filing.id}
            onDone={() => {
              setFiling(null);
              reload();
            }}
          />
        </Modal>
      ) : null}

      {reviewing ? (
        <Modal open onClose={() => setReviewing(null)} title={`مراجعة الميعاد — ${reviewing.label}`}>
          <ReviewDeadlineForm
            deadlineId={reviewing.id}
            onDone={() => {
              setReviewing(null);
              reload();
            }}
          />
        </Modal>
      ) : null}

      {page > 1 || data?.truncated ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={() => setPage((v) => Math.max(1, v - 1))} disabled={page === 1 || loading}>
            الصفحة السابقة
          </Button>
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            صفحة {page}
            {typeof data?.total === 'number' ? ` — ${data.total} ميعاد` : ''}
          </span>
          <Button variant="ghost" onClick={() => setPage((v) => v + 1)} disabled={!data?.truncated || loading}>
            الصفحة التالية
          </Button>
        </div>
      ) : null}
    </div>
  );
}
