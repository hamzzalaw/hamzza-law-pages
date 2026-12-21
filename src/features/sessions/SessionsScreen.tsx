'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD, timeHM } from '@/features/ui/format';
import { Card, ChipBar, EmptyState, LoadingRows, Notice, PageHeader, Pill } from '@/features/ui/kit';
import { ErrorState } from '@/components';
import { Drawer } from '@/components/ds';
import { DecisionForm, type DecisionResult } from '@/components/DecisionForm';
import { NewSessionForm } from '@/components/NewSessionForm';
import { CASE_STATUS, label } from '@/lib/enums';
import s from '@/features/ui/ui.module.css';
import { SESSION_FORMS, counted } from '@/lib/ar';

// عقد /sessions: الحقول دي بالظبط هي اللي بيرجّعها الخادم لكل جلسة.
type SessionRow = {
  id: string;
  caseId?: string | null;
  caseNumber?: string | number | null;
  caseSubject?: string | null;
  status?: string | null;
  statusLabel?: string | null;
  attendanceStatus?: string | null;
  attendanceLabel?: string | null;
  clientName?: string | null;
  courtroom?: string | null;
  courtName?: string | null;
  lawyerName?: string | null;
  decisionType?: string | null;
  decisionLabel?: string | null;
  nextRequiredAction?: string | null;
  caseYear?: number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  hasDecision?: boolean;
  caseArchived?: boolean;
  needsResult?: boolean;
};

// عقد /sessions: الترقيم بـpage/limit، و`total` عدد المكتب، و`nextPage` صفحة بعد دي.
type SessionsPayload = {
  items: SessionRow[];
  total?: number;
  page?: number;
  nextPage?: number | null;
  limited?: boolean;
};

const STATUS_FILTERS = [
  { value: 'all', label: 'الكل' },
  { value: 'SCHEDULED', label: 'مجدولة' },
  { value: 'COMPLETED', label: 'تمت' },
  { value: 'MISSED', label: 'لم تُحضَر' },
  { value: 'CANCELLED', label: 'ملغاة' },
] as const;

function caseRef(r: SessionRow): string {
  if (r.caseNumber === null || r.caseNumber === undefined || r.caseNumber === '') return '—';
  return r.caseYear ? `${r.caseNumber}/${r.caseYear}` : String(r.caseNumber);
}

const PAGE_SIZE = 20;

export function SessionsScreen() {
  // الشاشة بتفتح من زرار «احجز الجلسة» في شاشة التجديد على قضية معيّنة.
  const sp = useSearchParams();
  const caseId = sp.get('caseId') ?? '';
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('all');
  const [q, setQ] = useState('');
  const [onlyNeedsResult, setOnlyNeedsResult] = useState(false);
  const [deciding, setDeciding] = useState<SessionRow | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // TODO(pagination): العقد بيقبل cursor بس مش بيفعّل pagination؛ بنستخدم limit بس.
  //  لما الخادم ينشر pagination حقيقي، هنا مكان تحويله لزرار «التالي».
  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('page', String(page));
    if (caseId) params.set('caseId', caseId);
    if (status !== 'all') params.set('status', status);
    if (q.trim()) params.set('q', q.trim());
    return api<SessionsPayload>(`/sessions?${params.toString()}`);
  }, [status, q, page, caseId]);

  const { data, error, loading, reload } = useResource(load, [status, q, page, caseId]);

  const rows = useMemo(() => {
    const all = data?.items ?? [];
    return onlyNeedsResult ? all.filter((r) => r.needsResult === true) : all;
  }, [data, onlyNeedsResult]);

  // النص الفاضي بيوصف حالة المكتب الحقيقية: لو فيه قضايا، الفورم هو الحل والزرار يفتحه؛
  // ولو مفيش قضايا، الزرار يروّح للقضايا. جملة ثابتة «سجّل قضية الأول» كانت بتودّي محامي
  // عنده ٥٠ قضية يدور على قضية ناقصة بدل ما يشوف الزرار اللي فوقه.
  const { data: caseCount } = useResource(
    useCallback(() => api<{ items: unknown[]; total?: number }>('/cases?limit=1'), []),
    [],
  );
  const officeHasCases = (caseCount?.total ?? caseCount?.items?.length ?? 0) > 0;
  const limited = data?.limited === true;
  const hasRows = rows.length > 0;
  const filtered = Boolean(q.trim()) || status !== 'all' || onlyNeedsResult;

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const r of data?.items ?? []) {
      const k = r.status ?? '';
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  }, [data]);

  const needsResultCount = (data?.items ?? []).filter((r) => r.needsResult === true).length;
  // Recording a hearing is the first thing this screen is for: the form lives in components/NewSessionForm and
  // was left unwired, so the screen could only show hearings and never record one.
  const [adding, setAdding] = useState(false);

  return (
    <div className={s.page}>
      <PageHeader kicker="المواعيد" title="الجلسات" subtitle="كل جلسات المكتب بمواعيدها وحالتها، والجلسات اللي لسه محتاجة نتيجة." />

      <div className={s.toolbar}>
        <button type="button" className="btn btn-gold" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          {adding ? 'إغلاق' : 'جلسة جديدة'}
        </button>
      </div>

      {adding ? (
        <Card>
          <NewSessionForm
            onDone={() => {
              setAdding(false);
              reload();
            }}
          />
        </Card>
      ) : null}

      {caseId ? (
        <Notice tone="info">
          بتشوف جلسات القضية المحددة بس.{' '}
          <Link href="/sessions" className="font-bold underline">
            اعرض كل الجلسات
          </Link>
        </Notice>
      ) : null}

      <div className={s.toolbar}>
        <input
          className="input"
          style={{ maxWidth: 320 }}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="ابحث برقم القضية أو الموضوع أو الموكل"
          aria-label="بحث في الجلسات"
        />
        <ChipBar
          label="تصفية بالحالة"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={STATUS_FILTERS.map((f) => ({
            value: f.value,
            label: f.label,
            count: f.value === 'all' ? (data?.items ?? []).length : counts[f.value],
          }))}
        />
        {/* الفلتر ده على حقل بيرجّعه الخادم (needsResult) — مش إعادة حساب لقاعدة. */}
        <button
          type="button"
          className={onlyNeedsResult ? s.chipOn : s.chip}
          aria-pressed={onlyNeedsResult}
          onClick={() => setOnlyNeedsResult((v) => !v)}
        >
          تحتاج نتيجة
          {needsResultCount > 0 ? <span className={s.chipCount}>{needsResultCount}</span> : null}
        </button>
      </div>

      {limited ? <Notice tone="info">قايمة الجلسات مش متاحة لدورك.</Notice> : null}

      <Card>
        {loading ? (
          <LoadingRows rows={6} />
        ) : error ? (
          <ErrorState onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtered ? 'مفيش جلسات بالفلتر ده' : 'مفيش جلسات مسجلة بعد'}
            body={
              filtered
                ? 'جرّب حالة تانية أو امسح الفلاتر.'
                : officeHasCases
                  ? 'سجّل أول جلسة من الزرار اللي فوق، وهتلاقي مواعيدها هنا.'
                  : 'مفيش قضايا مسجلة — سجّل قضية الأول، وبعدها الجلسات بتتسجل عليها.'
            }
            action={
              filtered ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setQ('');
                    setStatus('all');
                    setOnlyNeedsResult(false);
                  }}
                >
                  مسح الفلاتر
                </button>
              ) : officeHasCases ? (
                <button type="button" className="btn btn-gold" onClick={() => setAdding(true)}>
                  سجّل أول جلسة
                </button>
              ) : (
                <Link href="/cases" className="btn btn-gold">
                  سجّل قضية الأول
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>الجلسة</th>
                    <th>القضية</th>
                    <th>الموكل</th>
                    <th>المحكمة</th>
                    <th>الحالة</th>
                    <th>النتيجة</th>
                    <th aria-label="إجراء" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {/* عنصرين سطر واحد جنب بعض بيلزقوا التاريخ في الوقت: «2026/12/2209:00 ص».
                            الاتنين بلوك، فالسطر بيتكسر حتى لو الـCSS ماكانش بيقول كده. */}
                        <div className={s.num}>{dateYMD(r.startsAt)}</div>
                        <div className={s.sub}>{timeHM(r.startsAt)}</div>
                      </td>
                      <td>
                        {r.caseId ? (
                          <Link href={`/cases/view?id=${r.caseId}`} className={s.rowLink}>
                            <span className={s.num}>{caseRef(r)}</span>
                            <span className={s.sub}>{r.caseSubject ?? '—'}</span>
                          </Link>
                        ) : (
                          <span className={s.num}>{caseRef(r)}</span>
                        )}
                      </td>
                      <td>{r.clientName ?? '—'}</td>
                      <td>{[r.courtName, r.courtroom].filter(Boolean).join(' — ') || '—'}</td>
                      <td>
                        <Pill tone={r.status === 'MISSED' ? 'red' : r.status === 'COMPLETED' ? 'ok' : 'navy'}>{r.statusLabel ?? '—'}</Pill>
                      </td>
                      <td>
                        {r.needsResult ? (
                          <Pill tone="warn" dot pulse>
                            محتاجة نتيجة
                          </Pill>
                        ) : r.decisionLabel ? (
                          <span>{r.decisionLabel}</span>
                        ) : (
                          <span className={s.sub}>{r.nextRequiredAction ?? '—'}</span>
                        )}
                      </td>
                      <td>
                        {r.hasDecision ? null : (
                          <button type="button" className={s.rowAction} onClick={() => setDeciding(r)}>
                            تسجيل القرار
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className={s.cards}>
              {rows.map((r) => (
                <li key={r.id} className={s.rowCard}>
                  <div className={s.rowBetween}>
                    {r.caseId ? (
                      <Link href={`/cases/view?id=${r.caseId}`} className={s.rowLink}>
                        <span className={s.num}>{caseRef(r)}</span>
                        <span className={s.sub}>{r.caseSubject ?? '—'}</span>
                      </Link>
                    ) : (
                      <span className={s.num}>{caseRef(r)}</span>
                    )}
                    {/* الحالة بتظهر دايمًا، والنتيجة المعلّقة بشارة تانية جنبها —
                        مش بدالها. الكارت على الموبايل لازم يقول نفس اللي الجدول بيقوله. */}
                    <div className={s.rowPills}>
                      <Pill tone={r.status === 'MISSED' ? 'red' : r.status === 'COMPLETED' ? 'ok' : 'navy'}>{r.statusLabel ?? '—'}</Pill>
                      {r.needsResult ? (
                        <Pill tone="warn" dot pulse>
                          محتاجة نتيجة
                        </Pill>
                      ) : null}
                    </div>
                  </div>
                  <div className={s.metaGrid}>
                    <span>
                      الموعد: {dateYMD(r.startsAt)} — {timeHM(r.startsAt)}
                    </span>
                    <span>الموكل: {r.clientName ?? '—'}</span>
                    <span>المحكمة: {[r.courtName, r.courtroom].filter(Boolean).join(' — ') || '—'}</span>
                    {!r.needsResult && (r.decisionLabel || r.nextRequiredAction) ? (
                      <span>النتيجة: {r.decisionLabel ?? r.nextRequiredAction}</span>
                    ) : null}
                  </div>
                  {r.hasDecision ? null : (
                    <button type="button" className={s.rowAction} onClick={() => setDeciding(r)}>
                      تسجيل قرار الجلسة
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {page > 1 || data?.nextPage ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn" disabled={page === 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}>
            الصفحة السابقة
          </button>
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            صفحة {page}
            {typeof data?.total === 'number' ? ` — ${counted(data.total, SESSION_FORMS)}` : ''}
          </span>
          <button type="button" className="btn" disabled={!data?.nextPage || loading} onClick={() => setPage((v) => v + 1)}>
            الصفحة التالية
          </button>
        </div>
      ) : null}

      {/* الموبايل: الزرار الثابت بيظهر بس لما فيه صفوف. في الحالة الفارغة
          الزرار جوه الكارت نفسه، عشان مايغطيش نص الحالة على ٣٦٠. */}
      {hasRows ? (
        <span className="sticky bottom-4 z-40 md:hidden self-start">
          <Link href="/cases" className="btn btn-gold">
            سجّل قضية الأول
          </Link>
        </span>
      ) : null}

      {flash ? <Notice tone="ok">{flash}</Notice> : null}

      <Drawer
        open={Boolean(deciding)}
        onClose={() => setDeciding(null)}
        title={deciding ? `قرار جلسة ${caseRef(deciding)}` : 'قرار الجلسة'}
      >
        {deciding ? (
          <DecisionForm
            key={deciding.id}
            sessionId={deciding.id}
            autoOpen
            onDone={(result: DecisionResult) => {
              setDeciding(null);
              setFlash(
                `تم تسجيل قرار الجلسة — المرحلة الحالية الآن: ${label(CASE_STATUS, result.caseStatus)}` +
                  (result.nextSessionId ? ' — الجلسة القادمة اتسجلت في الأجندة' : ''),
              );
              void reload();
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}
