'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, apiSafe, errorText } from '@/lib/api';
import { toast } from '@/components/Toast';
import { d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { copyText, downloadCsv } from '@/lib/csv';
import { Empty, Spinner, StatusBadge } from '@/components/ui';
import { ExportPair } from '@/components/ExportPair';
import { DataTable, type Col, type SortState } from '@/components/DataTable';

type CaseRow = {
  id: string;
  caseNumber: string;
  caseYear: number;
  internalNumber?: string | null;
  subject?: string | null;
  status: string;
  statusLabel?: string | null;
  registeredAt?: string | null;
  latestAction?: string | null;
  nextRequiredAction?: string | null;
  clientName?: string | null;
  courtName?: string | null;
  nextSessionAt?: string | null;
  archivedAt?: string | null;
  archivedByName?: string | null;
  archiveReason?: string | null;
};

type CaseList = { total: number; page: number; items: CaseRow[] };
type Status = { key: string; label: string };

const PAGE_SIZE = 20;

function CasesInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const q = sp.get('q') ?? '';
  const status = sp.get('status') ?? '';
  // الأرشيف مخفي افتراضيًا على مستوى الخادم؛ المفتاح ده هو اللي بيطلبه.
  const showArchived = sp.get('includeArchived') === '1';
  // A17: فلتر التصنيف القانوني (?category=) — بيتقرا من الخادم زي باقي الفلاتر.
  const category = sp.get('category') ?? '';
  const [categories, setCategories] = useState<Array<{ id: string; nameAr: string }>>([]);
  const page = Number(sp.get('page') ?? '1') || 1;
  const sortId = sp.get('sort') ?? '';
  const sortDir = sp.get('dir') === 'desc' ? 'desc' : 'asc';

  const [data, setData] = useState<CaseList | null>(null);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [qInput, setQInput] = useState(q);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => setQInput(q), [q]);

  const sort: SortState = sortId ? { id: sortId, dir: sortDir } : null;

  const load = useCallback(async () => {
    setError(null);
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    if (showArchived) qs.set('includeArchived', '1');
    if (category) qs.set('category', category);
    qs.set('page', String(page));
    try {
      const res = await api<CaseList>(`/cases?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, [q, status, page, showArchived, category]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    apiSafe<{ statuses?: Status[]; categories?: Array<{ id: string; nameAr: string }> }>('/reference/bootstrap').then((b) => {
      setStatuses(b?.statuses ?? []);
      setCategories(b?.categories ?? []);
    });
  }, []);

  function pushParams(next: { q?: string; status?: string; page?: number; sort?: SortState; includeArchived?: boolean; category?: string }) {
    const qs = new URLSearchParams();
    const nq = next.q ?? q;
    const nstatus = next.status ?? status;
    const nsort = next.sort === undefined ? sort : next.sort;
    if (nq) qs.set('q', nq);
    if (nstatus) qs.set('status', nstatus);
    if (next.includeArchived ?? showArchived) qs.set('includeArchived', '1');
    const ncat = next.category ?? category;
    if (ncat) qs.set('category', ncat);
    if (nsort) {
      qs.set('sort', nsort.id);
      qs.set('dir', nsort.dir);
    }
    if (next.page && next.page > 1) qs.set('page', String(next.page));
    router.push(`/cases${qs.toString() ? `?${qs}` : ''}`);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    pushParams({ q: qInput.trim(), page: 1 });
  }

  function pageHref(n: number) {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    if (showArchived) qs.set('includeArchived', '1');
    if (sort) {
      qs.set('sort', sort.id);
      qs.set('dir', sort.dir);
    }
    if (n > 1) qs.set('page', String(n));
    return `/cases${qs.toString() ? `?${qs}` : ''}`;
  }

  const pages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;

  const columns: Col<CaseRow>[] = useMemo(
    () => [
      {
        id: 'number',
        label: 'رقم القضية',
        nowrap: true,
        sort: (c) => `${c.caseYear}-${String(c.caseNumber).padStart(6, '0')}`,
        render: (c) => (
          <>
            {c.archivedAt ? (
              <span className="pill mr-1 bg-[var(--surface-sunken)] text-[10px] text-[var(--text-subtle)]">
                مؤرشف{c.archivedByName ? ` — ${c.archivedByName}` : ''}
              </span>
            ) : null}
            <Link href={`/cases/view?id=${c.id}`} className="font-semibold text-[var(--text)] hover:text-gold">
              {c.caseNumber}/{c.caseYear}
            </Link>
            {c.internalNumber ? <div className="text-xs text-[var(--text-subtle)]">{c.internalNumber}</div> : null}
          </>
        ),
      },
      { id: 'client', label: 'الموكل', sort: (c) => c.clientName ?? null, render: (c) => c.clientName ?? '—' },
      {
        id: 'subject',
        label: 'الموضوع',
        sort: (c) => c.subject ?? null,
        render: (c) => <span className="block max-w-[18rem] truncate">{c.subject ?? '—'}</span>,
      },
      { id: 'court', label: 'المحكمة', sort: (c) => c.courtName ?? null, render: (c) => c.courtName ?? '—', defaultHidden: false },
      {
        id: 'status',
        label: 'المرحلة الحالية',
        sort: (c) => c.statusLabel ?? c.status,
        render: (c) => <StatusBadge status={c.status} label={c.statusLabel ?? undefined} />,
      },
      {
        id: 'session',
        label: 'الجلسة القادمة',
        nowrap: true,
        sort: (c) => (c.nextSessionAt ? new Date(c.nextSessionAt).getTime() : null),
        render: (c) => (c.nextSessionAt ? d(c.nextSessionAt) : '—'),
      },
      {
        id: 'registered',
        label: 'تاريخ القيد',
        nowrap: true,
        defaultHidden: true,
        sort: (c) => (c.registeredAt ? new Date(c.registeredAt).getTime() : null),
        render: (c) => (c.registeredAt ? d(c.registeredAt) : '—'),
      },
      {
        id: 'action',
        label: 'الإجراء',
        nowrap: true,
        render: (c) => (
          <>
            <Link href={`/cases/view?id=${c.id}`} className="text-xs font-semibold text-[var(--accent-ink)] hover:underline">
              فتح القضية
            </Link>
            {c.latestAction ? <div className="mt-0.5 max-w-[14rem] truncate text-[11px] text-[var(--text-subtle)]">{c.latestAction}</div> : null}
            {/* المؤرشف بيتشال من هنا، من غير ما حد يفتح القضية الأولى. السبب اختياري
                ومش إجباري: المحامي بيرجّع القضية وهو عارف ليه. */}
            {c.archivedAt ? <RestoreCase id={c.id} onDone={load} /> : null}
          </>
        ),
      },
    ],
    [load]
  );

  async function copyNumbers(rows: CaseRow[]) {
    const ok = await copyText(rows.map((c) => `${c.caseNumber}/${c.caseYear}`).join('\n'));
    setNote(ok ? `تم نسخ ${arNum(rows.length)} رقم قضية.` : 'المتصفح منع النسخ. جرّب تصدير CSV.');
  }

  const filterForm = (
    <form onSubmit={submit} className="card card-pad grid gap-3 md:grid-cols-4">
          <label className="block text-xs font-semibold text-[var(--text-muted)] md:col-span-2">
            بحث
            <input className="input mt-1" value={qInput} onChange={(e) => setQInput(e.target.value)} name="q" placeholder="داخل القضايا: رقم القضية أو الموضوع" />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            المرحلة الحالية
            <select name="status" value={status} onChange={(e) => pushParams({ status: e.target.value, page: 1 })} className="input mt-1">
              <option value="">كل الحالات</option>
              {statuses.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </label>
          {categories.length > 0 ? (
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              التصنيف
              <select value={category} onChange={(e) => pushParams({ category: e.target.value, page: 1 })} className="input mt-1">
                <option value="">كل التصنيفات</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameAr}</option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" type="submit">بحث</button>
            <Link href="/cases" className="btn-ghost">مسح</Link>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] md:col-span-4">
            <input type="checkbox" checked={showArchived} onChange={(e) => pushParams({ includeArchived: e.target.checked, page: 1 })} />
            اعرض الأرشيف
            <span className="font-normal text-[var(--text-subtle)]">— القضايا المؤرشفة مخفية افتراضيًا.</span>
          </label>
    </form>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">القضايا</h1>
          <p className="muted">{data ? 'كل قضية بموكلها ومحكمتها وجلستها القادمة.' : 'جارٍ التحميل…'}</p>
        </div>
        <div className="flex gap-2">
          <ExportPair basePath="/cases/export" nameBase="القضايا" />
          <Link href="/cases/new" className="btn-gold">+ قضية جديدة</Link>
          <Link href="/calendar" className="btn-ghost">الأجندة المركزية</Link>
        </div>
      </div>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {note ? <div className="rounded-lg bg-[var(--surface-sunken)] px-4 py-2 text-xs text-[var(--text)]">{note}</div> : null}

      {filterForm}

      {data === null && !error ? (
        <div className="card"><Spinner /></div>
      ) : data ? (
        <>
          {data.total > data.items.length ? (
            <p className="text-[11.5px] text-[var(--text-subtle)]">
              الترتيب والتحديد بيتطبقوا على {arNum(data.items.length)} قضية في الصفحة دي من أصل {arNum(data.total)}.
            </p>
          ) : null}
          <DataTable
            storageKey="cases"
            caption="قائمة القضايا"
            columns={columns}
            rows={data.items}
            rowKey={(c) => c.id}
            emptyText="لا توجد قضايا مطابقة للفلاتر الحالية."
            emptyNode={
              q || status ? (
                <Empty
                  title="مفيش قضايا مطابقة للفلاتر دي"
                  hint="جرّب كلمة أوسع، أو شيل فلتر الحالة، أو امسح الفلاتر كلها."
                  action={<Link href="/cases" className="btn-ghost">امسح الفلاتر</Link>}
                />
              ) : (
                <Empty
                  title="لسه مفيش قضايا مسجلة"
                  hint="القضايا هي قلب المكتب: كل موكل وجلسة ومستند بيتعلقوا بقضية. سجّل أول قضية وهتلاقيها هنا بمواعيدها."
                  action={<Link href="/cases/new" className="btn-gold">+ سجّل أول قضية</Link>}
                />
              )
            }
            
            sort={sort}
            onSort={(s) => pushParams({ sort: s, page: 1 })}
            filters={{ q, status, category }}
            onApplyView={(f, s) => pushParams({ q: f.q ?? '', status: f.status ?? '', sort: s, page: 1 })}
            bulkActions={[
              {
                label: 'تصدير المحدد',
                run: (rows) =>
                  downloadCsv(
                    'cases-selected.csv',
                    ['رقم القضية', 'الموكل', 'الموضوع', 'المحكمة', 'المرحلة الحالية', 'الجلسة القادمة'],
                    rows.map((c) => [`${c.caseNumber}/${c.caseYear}`, c.clientName, c.subject, c.courtName, c.statusLabel ?? c.status, c.nextSessionAt ? d(c.nextSessionAt) : ''])
                  ),
              },
              { label: 'نسخ الأرقام', run: copyNumbers },
            ]}
            renderCard={(c) => (
              <Link href={`/cases/view?id=${c.id}`} className="block">
                <div className="flex items-start justify-between gap-2">
                  <span className="num text-[13px] font-bold text-[var(--text)]">{c.caseNumber}/{c.caseYear}</span>
                  <StatusBadge status={c.status} label={c.statusLabel ?? undefined} />
                </div>
                <div className="mt-1 text-[12.5px] font-semibold leading-5 text-[var(--text)]">{c.subject ?? 'بدون موضوع'}</div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                  <span>{c.clientName ?? 'بدون موكل'}</span>
                  <span>{c.courtName ?? 'بدون محكمة'}</span>
                  <span>{c.nextSessionAt ? d(c.nextSessionAt) : 'لا جلسة قادمة'}</span>
                </div>
                {c.internalNumber ? <div className="mt-1 text-[11px] text-[var(--text-subtle)]">{c.internalNumber}</div> : null}
              </Link>
            )}
          />
        </>
      ) : null}

      {pages > 1 ? (
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: pages }).map((_, i) => (
            <Link key={i} href={pageHref(i + 1)} className={`rounded px-3 py-1 text-sm ${page === i + 1 ? 'bg-navy text-white' : 'bg-white text-[var(--text-muted)]'}`}>
              {i + 1}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// استرجاع قضية مؤرشفة من صف القايمة نفسها.
function RestoreCase({ id, onDone }: { id: string; onDone: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/cases/${id}/restore`, { method: 'POST', body: reason.trim() ? { reason: reason.trim() } : {} });
      toast('اترجعت القضية من الأرشيف.');
      setOpen(false);
      setReason('');
      await onDone();
    } catch (e) {
      // رفض الخادم بيتعرض بكلامه هو.
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="mt-1 block text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => setOpen(true)}>
        استرجاع
      </button>
    );
  }

  return (
    <div className="mt-1 space-y-1">
      <input className="input text-xs" placeholder="سبب الاسترجاع (اختياري)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="flex gap-1">
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run()}>
          {busy ? 'جارٍ الاسترجاع…' : 'أكّد الاسترجاع'}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setErr(null); }}>إلغاء</button>
      </div>
      {err ? <div className="text-[11px] font-semibold" style={{ color: 'var(--danger)' }}>{err}</div> : null}
    </div>
  );
}

export default function CasesPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <CasesInner />
    </Suspense>
  );
}
