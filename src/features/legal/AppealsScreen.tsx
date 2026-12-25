'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '@/components';
import { ChipBar } from '@/features/ui/kit';
import { RELATION_LABEL, REVIEW_STATUS, fetchAppeals, type AppealList } from '@/lib/appeals';
import { orUnknown } from '@/features/ui/labels';
import { ScreenHeader, countdownTone } from './components/screen-header';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD, num } from '@/features/ui/format';
import { APPEAL_FORMS, counted } from '@/lib/ar';

const RELATIONS = [
  { key: '', label: 'كل الطعون' },
  { key: 'APPEAL', label: RELATION_LABEL.APPEAL ?? 'استئناف' },
  { key: 'CASSATION', label: RELATION_LABEL.CASSATION ?? 'نقض' },
  { key: 'REVIEW', label: RELATION_LABEL.REVIEW ?? 'التماس إعادة نظر' },
  { key: 'EXECUTION', label: RELATION_LABEL.EXECUTION ?? 'تنفيذ' },
];

export function AppealsScreen() {
  const [relation, setRelation] = useState('');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  // البحث على الخادم بعد ما الكتابة تهدى: كل حرف بنداء = حمل على المكتب وبطء في الكتابة.
  const [qSent, setQSent] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQSent(q.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(t);
  }, [q]);

  const load = useCallback(
    async () =>
      fetchAppeals({
        q: qSent || undefined,
        relationKind: relation || undefined,
        page,
        perPage: 20,
      }),
    [qSent, relation, page],
  );

  const { data, error, loading, reload } = useResource<AppealList>(load, [qSent, relation, page]);
  const rows = data?.items ?? [];
  const pages = data ? Math.max(1, Math.ceil(data.total / (data.perPage || 20))) : 1;

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="الطعون"
        title="الطعون والاستئنافات"
        hint="كل طعن مربوط بقضيته الأصلية، وميعاده بيظهر من الميعاد المعتمد — واللي لسه ما اتراجعش بيظهر كتقديري."
        primary={
          <Button variant="ghost" onClick={() => reload()} loading={loading}>
            تحديث
          </Button>
        }
      />

      <div className="flex flex-col gap-2">
        <input
          className="input w-full"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث برقم الطعن أو رقم القضية أو الموضوع"
          aria-label="بحث في الطعون"
        />
      </div>

      <ChipBar
        label="نوع الطعن"
        value={relation}
        onChange={(v) => {
          setRelation(v);
          setPage(1);
        }}
        options={RELATIONS.map((r) => ({ value: r.key, label: r.label }))}
      />

      {error ? <ErrorState hint={error} onRetry={reload} /> : null}

      {loading ? (
        <Card>
          <div className="flex flex-col gap-2">
            <Skeleton h={48} />
            <Skeleton h={48} />
            <Skeleton h={48} />
          </div>
        </Card>
      ) : rows.length === 0 && !error ? (
        <Card>
          <EmptyState
            title={relation ? 'مفيش طعون في التصنيف ده' : 'مفيش طعون مسجلة'}
            hint={
              relation
                ? 'الطعن بيتسجل من صفحة القضية الأصلية، وبياخد ميعاده من القاعدة المطبقة على نوع الطعن. جرّب «كل الطعون» أو افتح القضية وسجّل الطعن منها.'
                : 'الطعن بيتسجل من صفحة القضية الأصلية، وبياخد ميعاده من القاعدة المطبقة على نوع الطعن.'
            }
            action={
              <Link href="/cases" className="hl-btn" style={{ textDecoration: 'none' }}>
                افتح القضايا وسجّل طعنًا
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {rows.map((row) => {
              const deadline = row.appealDeadline;
              const endDate = deadline?.approvedEndDate ?? deadline?.dueDate ?? null;
              const daysLeft = endDate ? Math.ceil((new Date(endDate).getTime() - Date.now()) / 86400000) : null;
              const tone = countdownTone(daysLeft);
              return (
                <Card key={row.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14.5px] font-bold">{row.subject ?? `طعن ${row.caseNumber ?? ''}`}</span>
                        {row.relationLabel ? <Badge tone="gold">{row.relationLabel}</Badge> : null}
                        {row.statusLabel ? <Badge tone="neutral">{row.statusLabel}</Badge> : null}
                        {endDate ? (
                          <Badge tone={tone.tone} dot>
                            {tone.label}
                          </Badge>
                        ) : null}
                        {deadline?.reviewStatus ? (
                          <Badge tone="info">{orUnknown(deadline.reviewStatus, REVIEW_STATUS, 'مراجعة غير مسجّلة')}</Badge>
                        ) : null}
                        {/* الحكم اللي الميعاد محسوب منه: وجوده حقيقة، وقيمته مش معروفة الشكل. */}
                        {deadline?.linkedToJudgment ? (
                          <span title="الميعاد محسوب من حكم">
                            <Badge tone="gold">مبني على حكم</Badge>
                          </span>
                        ) : null}
                        {deadline?.fromParentCase === true ? <Badge tone="neutral">ميعاد من القضية الأصلية</Badge> : null}
                        {/* الميعاد على قضية غير قضية الطعن: ده اللي بيخلي المحامي يعتمد على
                            ميعاد في ملف تاني. بنقوله صريح بدل ما يبقى رقم بتاريخ بلا سند. */}
                        {deadline?.onCaseId && deadline.onCaseId !== row.id ? (
                          <span
                            title={
                              deadline.onCaseId === row.parentCaseId
                                ? 'الميعاد مسجّل على القضية الأصلية'
                                : 'الميعاد مسجّل على قضية تانية غير الطعن وأصله'
                            }
                          >
                            <Badge tone={deadline.onCaseId === row.parentCaseId ? 'info' : 'warning'}>
                              {deadline.onCaseId === row.parentCaseId ? 'الميعاد على القضية الأصلية' : 'الميعاد على قضية تانية'}
                            </Badge>
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        {row.caseNumber ? (
                          <span className="font-semibold">
                            طعن {row.caseNumber} / {row.caseYear ?? ''}
                          </span>
                        ) : null}
                        {row.parentCaseNumber ? (
                          <Link
                            href={`/cases/view?id=${row.parentCaseId}`}
                            className="no-underline"
                            style={{ color: 'var(--accent-ink)', fontWeight: 700 }}
                          >
                            أصل النزاع {row.parentCaseNumber}
                          </Link>
                        ) : null}
                        {row.courtName ? <span>— {row.courtName}</span> : null}
                        {row.clientName ? <span>— {row.clientName}</span> : null}
                        {endDate ? <span>— الميعاد {dateYMD(endDate)}</span> : null}
                        {row.nextSessionAt ? <span>— جلسة {dateYMD(row.nextSessionAt)}</span> : null}
                      </div>
                    </div>
                    <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      {row.registeredAt ? `مسجل ${dateYMD(row.registeredAt)}` : ''}
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
          {pages > 1 ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                صفحة {num(page)} من {num(pages)} — {counted(data?.total ?? 0, APPEAL_FORMS)}
              </span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  السابق
                </Button>
                <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  التالي
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
