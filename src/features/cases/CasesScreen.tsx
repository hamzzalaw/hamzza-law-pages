'use client';

import { useCallback, useMemo, useState } from 'react';
import { SavedViewsBar, type CaseColumn } from '@/components/SavedViewsBar';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD } from '@/features/ui/format';
import { CASE_FORMS, counted } from '@/lib/ar';
import { Card, ChipBar, ConfirmSheet, EmptyState, LoadingRows, Notice, PageHeader, Pill } from '@/features/ui/kit';
import { ErrorState } from '@/components';
import s from '@/features/ui/ui.module.css';

// عقد /cases: الحقول دي بالظبط هي اللي بيرجّعها الخادم.
type CaseRow = {
  id: string;
  caseNumber: string;
  internalNumber?: string | null;
  subject: string;
  status: string;
  statusLabel: string;
  nextRequiredAction?: string | null;
  archiveReason?: string | null;
  clientName?: string | null;
  clientPhone?: string | null;
  caseType?: string | null;
  courtroom?: string | null;
  circuitName?: string | null;
  courtName?: string | null;
  caseYear: number;
  registeredAt?: string | null;
  archivedAt?: string | null;
  nextSessionAt?: string | null;
  lastAction?: { kind: string; at?: string; label: string; detail?: string } | null;
};

type CasesPayload = {
  items: CaseRow[];
  total?: number;
  returned?: number;
  hasMore?: boolean;
  limited?: boolean;
  apiPath?: string | null;
};

const STATUS_FILTERS = [
  { value: 'all', label: 'الكل' },
  { value: 'NEW', label: 'جديدة' },
  { value: 'IN_PROGRESS', label: 'قيد النظر' },
  { value: 'ADJOURNED', label: 'مؤجلة' },
  { value: 'JUDGMENT_ISSUED', label: 'صدر الحكم' },
  { value: 'ARCHIVED', label: 'مؤرشفة' },
] as const;

export function CasesScreen() {
  const [status, setStatus] = useState<string>('all');
  const [q, setQ] = useState('');
  const [confirmFor, setConfirmFor] = useState<CaseRow | null>(null);
  const [busy, setBusy] = useState(false);
  // الأعمدة اللي بتظهر: بتتغيّر من العرض المحفوظ، والافتراضي كل الأعمدة.
  const [cols, setCols] = useState<CaseColumn[]>(['client', 'court', 'status', 'nextSession']);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('limit', '50');
    if (status !== 'all') params.set('status', status);
    if (q.trim()) params.set('q', q.trim());
    if (status === 'ARCHIVED') params.set('includeArchived', '1');
    return api<CasesPayload>(`/cases?${params.toString()}`);
  }, [status, q]);

  const { data, error, loading, reload } = useResource(load, [status, q]);

  const rows = data?.items ?? [];
  const limited = data?.limited === true;
  // `hasMore` بيرجع من الخادم ومحدش كان بيقراه: الشاشة بتطلب ٥٠ قضية، فمكتب فيه
  // ٨٠ قضية كان المحامي شايف ٥٠ ومفيش أي إشارة إن فيه ٣٠ كمان. الرقم من الخادم مش محسوب هنا.
  const hasMore = data?.hasMore === true;
  const hasRows = rows.length > 0;

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const r of rows) out[r.status] = (out[r.status] ?? 0) + 1;
    return out;
  }, [rows]);

  async function archive(row: CaseRow) {
    setBusy(true);
    setErr(null);
    try {
      await api(`/cases/${row.id}/archive`, { method: 'POST', body: { reason: 'أرشفة من قائمة القضايا' } });
      setConfirmFor(null);
      reload();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="السجل"
        title="القضايا"
        subtitle="كل قضية في المكتب برقمها ومحكمتها وموكلها، وحالتها الحالية."
        actions={
          hasRows ? (
            <span className="hidden md:inline-block">
              <Link href="/cases/new" className="btn btn-gold">
                قضية جديدة
              </Link>
            </span>
          ) : null
        }
      />

      <div className={s.toolbar}>
        <input
          className="input"
          style={{ maxWidth: 320 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث برقم القضية أو الموضوع أو الموكل"
          aria-label="بحث في القضايا"
        />
        <ChipBar
          label="تصفية بالحالة"
          value={status}
          onChange={setStatus}
          options={STATUS_FILTERS.map((f) => ({
            value: f.value,
            label: f.label,
            count: f.value === 'all' ? rows.length : counts[f.value],
          }))}
        />
      </div>

      <div className="mt-3">
        <SavedViewsBar
          status={status}
          q={q}
          columns={cols}
          onApply={(v) => {
            setStatus(v.status);
            setQ(v.q);
            setCols(v.columns);
          }}
        />
      </div>

      {limited ? <Notice tone="info">قايمة القضايا مش متاحة لدورك. الأرقام بتظهر لمدير المكتب فقط.</Notice> : null}
      {hasMore ? (
        <Notice tone="warn">
          في قضايا أكتر من الـ٥٠ المعروضة — ضيّق الفلتر أو دوّر باسم القضية عشان تشوفها.
          {typeof data?.total === 'number' ? ` إجمالي المكتب ${counted(data.total, CASE_FORMS)}.` : ''}
        </Notice>
      ) : null}

      <Card>
        {loading ? (
          <LoadingRows rows={6} />
        ) : error ? (
          <ErrorState onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={q || status !== 'all' ? 'مفيش نتائج بالفلتر ده' : 'مفيش قضايا مسجلة بعد'}
            body={q || status !== 'all' ? 'جرّب كلمة بحث تانية أو غيّر الفلتر.' : 'أول قضية تتسجل هتظهر هنا بكل تفاصيلها.'}
            action={
              q || status !== 'all' ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setQ('');
                    setStatus('all');
                  }}
                >
                  مسح الفلاتر
                </button>
              ) : (
                <span className="hidden md:inline-block">
                  <Link href="/cases/new" className="btn btn-gold">
                    تسجيل أول قضية
                  </Link>
                </span>
              )
            }
          />
        ) : (
          <>
            {/* ديسكتوب: جدول */}
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>القضية</th>
                    {cols.includes('client') ? <th>الموكل</th> : null}
                    {cols.includes('court') ? <th>المحكمة</th> : null}
                    {cols.includes('status') ? <th>الحالة</th> : null}
                    {cols.includes('nextSession') ? <th>الجلسة القادمة</th> : null}
                    <th aria-label="خيارات" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/cases/view?id=${r.id}`} className={s.rowLink}>
                          <span className={s.num}>
                            {r.caseNumber}/{r.caseYear}
                          </span>
                          <span className={s.sub}>{r.subject}</span>
                        </Link>
                      </td>
                      {cols.includes('client') ? <td>{r.clientName ?? '—'}</td> : null}
                      {cols.includes('court') ? <td>{[r.courtName, r.circuitName].filter(Boolean).join(' — ') || '—'}</td> : null}
                      {cols.includes('status') ? (
                        <td>
                          <Pill tone="navy">{r.statusLabel}</Pill>
                        </td>
                      ) : null}
                      {cols.includes('nextSession') ? <td className={s.num}>{r.nextSessionAt ? dateYMD(r.nextSessionAt) : '—'}</td> : null}
                      <td>
                        {/* القضية المؤرشفة مفيهاش زرار أرشفة: الإجراء مش موجود أصلاً،
                            وزرار بيعمل حاجة مش موجودة أسوأ من مفيش زرار. */}
                        {r.status === 'ARCHIVED' ? (
                          <span className={s.mutedCell}>مؤرشفة</span>
                        ) : (
                          <button type="button" className={s.dangerLink} onClick={() => setConfirmFor(r)}>
                            أرشفة
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* موبايل: كروت */}
            <ul className={s.cards}>
              {rows.map((r) => (
                <li key={r.id} className={s.rowCard}>
                  <div className={s.rowBetween}>
                    <Link href={`/cases/view?id=${r.id}`} className={s.rowLink}>
                      <span className={s.num}>
                        {r.caseNumber}/{r.caseYear}
                      </span>
                      <span className={s.sub}>{r.subject}</span>
                    </Link>
                    <Pill tone="navy">{r.statusLabel}</Pill>
                  </div>
                  <div className={s.metaGrid}>
                    <span>الموكل: {r.clientName ?? '—'}</span>
                    <span>المحكمة: {r.courtName ?? '—'}</span>
                    <span>الجلسة القادمة: {r.nextSessionAt ? dateYMD(r.nextSessionAt) : '—'}</span>
                  </div>
                  {r.status === 'ARCHIVED' ? (
                    <span className={s.mutedCell}>مؤرشفة</span>
                  ) : (
                    <button type="button" className={s.dangerLink} onClick={() => setConfirmFor(r)}>
                      أرشفة القضية
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {/* الموبايل: فعل أساسي واحد ثابت تحت، مش سطر معلّق في النص. */}
      <span className="sticky bottom-4 z-40 md:hidden self-start">
        <Link href="/cases/new" className="btn btn-gold">
          قضية جديدة
        </Link>
      </span>

      <ConfirmSheet
        open={Boolean(confirmFor)}
        onClose={() => {
          setConfirmFor(null);
          setErr(null);
        }}
        onConfirm={() => confirmFor && archive(confirmFor)}
        title="أرشفة القضية"
        body={
          <>
            القضية{' '}
            <strong>
              {confirmFor?.caseNumber}/{confirmFor?.caseYear}
            </strong>{' '}
            هتتشال من القايمة النشطة وتتحفظ في الأرشيف مع تاريخها. مش بتتمسح، ويمكن استرجاعها لاحقًا.
          </>
        }
        confirmWord="أرشفة"
        confirmLabel="أرشف القضية"
        busy={busy}
        error={err}
      />
    </div>
  );
}
