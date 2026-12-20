'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '@/components';
import { ChipBar } from '@/features/ui/kit';
import { ScreenHeader, countdownTone } from './components/screen-header';
import { RenewalModal } from './components/renewal-modal';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD } from '@/features/ui/format';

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
};
type Response = {
  total: number;
  items: Deadline[];
  counters: { overdue: number; dueToday: number; dueSoon: number; awaitingReview: number };
  today: string;
};

const REVIEW: Record<string, { label: string; tone: 'warning' | 'success' | 'info' | 'neutral' }> = {
  PENDING: { label: 'محتاج مراجعة', tone: 'warning' },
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

type Filter = 'all' | 'overdue' | 'today' | 'soon' | 'review';

type Rule = { procedureKey: string; nameAr: string };

export function DeadlinesScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  // شرائح النوع: المفاتيح من `/deadlines/rules` — نفس المفاتيح اللي الخادم بيفلتر بيها،
  // مفيش قايمة مكتوبة في الواجهة.
  const [procedure, setProcedure] = useState('');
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
    if (procedure) params.set('procedureKey', procedure);
    // The server filters by reviewStatus in `status`, and by an explicit flag
    // for overdue. `page` is refused outright, so nothing here paginates.
    if (filter === 'overdue') params.set('overdue', '1');
    else if (filter === 'all') params.set('open', '1');
    if (filter === 'review') params.set('status', 'PENDING');
    const qs = params.toString();
    return api<Response>(`/deadlines${qs ? `?${qs}` : ''}`);
  }, [filter, procedure]);

  const { data, error, loading, reload } = useResource(load, [filter, procedure]);
  const rows = data?.items ?? [];
  const counters = data?.counters;

  const chips: Array<{ key: Filter; label: string; count?: number }> = useMemo(
    () => [
      { key: 'all', label: 'الكل', count: data?.total },
      { key: 'overdue', label: 'فات ميعادها', count: counters?.overdue },
      { key: 'today', label: 'النهاردة', count: counters?.dueToday },
      { key: 'soon', label: 'قريب', count: counters?.dueSoon },
      { key: 'review', label: 'محتاج مراجعة', count: counters?.awaitingReview },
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
          <Button variant="gold" onClick={() => setFilter('review')}>
            راجع المواعيد المستنية
          </Button>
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
        onChange={setFilter}
        options={chips.map((c) => ({ value: c.key, label: c.label, count: c.count }))}
      />

      {procedures.length > 0 ? (
        <ChipBar
          label="نوع الإجراء"
          value={procedure}
          onChange={(v) => setProcedure(v)}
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

      {loading ? (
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
                      <span>· بدأ {dateYMD(d.startDate)}</span>
                      {d.endDate ? <span>· ينتهي {dateYMD(d.endDate)}</span> : null}
                      {d.actionTakenAt ? <span>· اتنفّذ {dateYMD(d.actionTakenAt)}</span> : null}
                    </div>
                  </div>
                  <details className="max-w-[46ch]">
                    <summary className="cursor-pointer text-[11.5px] font-bold" style={{ color: 'var(--accent-ink)' }}>
                      المصدر القانوني
                    </summary>
                    <div className="mt-1 text-[11.5px] leading-6" style={{ color: 'var(--text-muted)' }}>
                      <div>{d.dateFinalityLabel ?? d.dateFinality ?? 'حساب المكتب'}</div>
                      {d.ruleName ? <div>القاعدة: {d.ruleName}</div> : null}
                      {d.dateFinalityReason ? <div>{d.dateFinalityReason}</div> : null}
                      {d.holidayAdjustment?.nearEstimatedHoliday ? (
                        <div>قريب من عطلة تقديرية{d.holidayAdjustment.note ? ` — ${d.holidayAdjustment.note}` : ''}</div>
                      ) : null}
                      {d.legalNotes ? <div>{d.legalNotes}</div> : null}
                    </div>
                  </details>
                </div>
                {d.lawNotice ? (
                  <div className="mt-3">
                    <Alert tone="warning">{d.lawNotice}</Alert>
                  </div>
                ) : null}
                {d.renewalUrgency && d.renewalUrgency.urgency !== null && d.reviewStatus !== 'CANCELLED' ? (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <Button variant="gold" onClick={() => setRenewing(d)}>
                      سجّل إعلان التجديد
                    </Button>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
