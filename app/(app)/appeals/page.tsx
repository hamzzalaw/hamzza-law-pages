'use client';

// الطعون: قايمة القضايا المربوطة بأصل (استئناف/نقض/التماس/تنفيذ) وميعاد الطعن
// المحسوب والمعتمد. الميعاد الغايب بيقول «لم يُحسب بعد» — مش فراغ.

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';
import { DataTable, type Col } from '@/components/DataTable';
import { DateField } from '@/components/DateField';
import { RELATION_LABEL, REVIEW_STATUS, STATUS_TEXT, fetchAppeals, type AppealRow } from '@/lib/appeals';

const KIND_FILTER: Array<{ key: string; label: string }> = [
  { key: '', label: 'كل الطعون' },
  { key: 'APPEAL', label: 'استئناف' },
  { key: 'CASSATION', label: 'نقض' },
  { key: 'REVIEW', label: 'التماس' },
  { key: 'EXECUTION', label: 'تنفيذ' },
];

function AppealsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const relationKind = sp.get('relationKind') ?? '';
  const status = sp.get('status') ?? '';
  const from = sp.get('from') ?? '';
  const to = sp.get('to') ?? '';
  const showArchived = sp.get('includeArchived') === '1';
  const page = Number(sp.get('page') ?? '1') || 1;

  const [list, setList] = useState<Awaited<ReturnType<typeof fetchAppeals>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetchAppeals({ relationKind: relationKind || undefined, status: status || undefined, from: from || undefined, to: to || undefined, page, perPage: 20, includeArchived: showArchived });
      setList(res);
    } catch (e) {
      setList(null);
      setError(errorText(e));
    }
  }, [relationKind, status, from, to, page, showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  function push(next: Partial<{ relationKind: string; status: string; from: string; to: string; includeArchived: boolean; page: number }>) {
    const qs = new URLSearchParams();
    const nk = next.relationKind ?? relationKind;
    const ns = next.status ?? status;
    const nf = next.from ?? from;
    const nt = next.to ?? to;
    const na = next.includeArchived ?? showArchived;
    const np = next.page ?? page;
    if (nk) qs.set('relationKind', nk);
    if (ns) qs.set('status', ns);
    if (nf) qs.set('from', nf);
    if (nt) qs.set('to', nt);
    if (na) qs.set('includeArchived', '1');
    if (np > 1) qs.set('page', String(np));
    router.push(`/appeals${qs.toString() ? `?${qs}` : ''}`);
  }

  const columns: Col<AppealRow>[] = useMemo(
    () => [
      {
        id: 'number',
        label: 'رقم الطعن',
        nowrap: true,
        sort: (r) => `${r.caseYear ?? ''}${r.caseNumber ?? ''}`,
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1">
            {r.caseArchived ? <span className="pill bg-[var(--surface-sunken)] text-[10px] text-[var(--text-subtle)]">مؤرشف</span> : null}
            <Link href={`/cases/view?id=${encodeURIComponent(r.id)}`} className="font-semibold text-[var(--text)] hover:text-gold">
              {r.caseNumber}/{r.caseYear}
            </Link>
          </div>
        ),
      },
      {
        id: 'kind',
        label: 'النوع',
        nowrap: true,
        sort: (r) => r.relationKind ?? null,
        render: (r) => <span className="pill pill-gold text-[10.5px]">{r.relationLabel ?? RELATION_LABEL[r.relationKind ?? ''] ?? '—'}</span>,
      },
      {
        id: 'parent',
        label: 'القضية الأصلية',
        nowrap: true,
        render: (r) =>
          r.parentCaseId ? (
            <Link href={`/cases/view?id=${encodeURIComponent(r.parentCaseId)}`} className="text-xs text-[var(--accent-ink)] hover:underline">
              {r.parentCaseNumber ?? '—'}
            </Link>
          ) : (
            <span className="text-xs text-[var(--text-subtle)]">—</span>
          ),
      },
      { id: 'subject', label: 'الموضوع', render: (r) => <span className="text-xs">{r.subject ?? '—'}</span> },
      { id: 'client', label: 'الموكل', defaultHidden: true, render: (r) => <span className="text-xs">{r.clientName ?? '—'}</span> },
      { id: 'court', label: 'المحكمة', defaultHidden: true, render: (r) => <span className="text-xs">{r.courtName ?? '—'}</span> },
      {
        id: 'status',
        label: 'الحالة',
        nowrap: true,
        sort: (r) => r.status ?? null,
        // أي enum مش معروف بيتعرض «—» مش خام بالإنجليزي.
        render: (r) => <span className="pill">{r.statusLabel ?? (r.status && STATUS_TEXT[r.status]) ?? '—'}</span>,
      },
      {
        id: 'deadline',
        label: 'ميعاد الطعن',
        nowrap: true,
        render: (r) => {
          const dl = r.appealDeadline;
          if (!dl) return <span className="text-xs text-[var(--text-subtle)]">لم يُحسب بعد</span>;
          return (
            <div className="text-xs">
              {dl.approvedEndDate ? (
                <div className="font-semibold text-[var(--text)]">المعتمد: {d(dl.approvedEndDate)}</div>
              ) : null}
              {dl.dueDate ? <div className="text-[var(--text-subtle)]">المحسوب: {d(dl.dueDate)}</div> : null}
              {!dl.approvedEndDate && !dl.dueDate ? <span className="text-[var(--text-subtle)]">لم يُحسب بعد</span> : null}
              {dl.reviewStatus ? <div className="text-[10.5px] text-[var(--text-subtle)]">{REVIEW_STATUS[dl.reviewStatus] ?? '—'}</div> : null}
            </div>
          );
        },
      },
      {
        id: 'next',
        label: 'الجلسة القادمة',
        nowrap: true,
        defaultHidden: true,
        render: (r) => <span className="text-xs">{r.nextSessionAt ? d(r.nextSessionAt) : '—'}</span>,
      },
    ],
    []
  );

  const total = list?.total ?? 0;
  const pages = list && list.perPage > 0 ? Math.ceil(total / list.perPage) : 1;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text)]">الطعون</h1>
        <p className="muted">الطعن قضية مربوطة بأصلها، وميعاد الطعن المحسوب والمعتمد في مكان واحد.</p>
      </div>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <form className="card card-pad grid gap-3 md:grid-cols-5" onSubmit={(e) => e.preventDefault()}>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          النوع
          <select value={relationKind} onChange={(e) => push({ relationKind: e.target.value, page: 1 })} className="input mt-1">
            {KIND_FILTER.map((k) => (
              <option key={k.key} value={k.key}>{k.label}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          من تاريخ
          <div className="mt-1"><DateField value={from} onChange={(v) => push({ from: v, page: 1 })} placeholder="من تاريخ" label="من تاريخ" /></div>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          إلى تاريخ
          <div className="mt-1"><DateField value={to} onChange={(v) => push({ to: v, page: 1 })} placeholder="إلى تاريخ" label="إلى تاريخ" /></div>
        </label>
        <div className="flex items-end">
          <Link href="/appeals" className="btn-ghost w-full">مسح</Link>
        </div>
        <label className="flex items-end gap-2 pb-1 text-xs font-semibold text-[var(--text-muted)]">
          <input type="checkbox" checked={showArchived} onChange={(e) => push({ includeArchived: e.target.checked, page: 1 })} />
          اعرض الأرشيف
        </label>
      </form>

      {list === null && !error ? <div className="card"><Spinner /></div> : null}

      {list ? (
        list.notDeployed ? (
          <Empty
            title="الطعون لسه مش متاحة"
            hint="الشاشة جاهزة على عقد الخادم، بس قايمة الطعون لسه مش منشورة عليه. أول ما تنشر، الصفحة دي بتشتغل من غير أي تعديل."
            action={<Link href="/cases" className="btn-ghost">القضايا</Link>}
          />
        ) : (
          <>
            <p className="text-[11.5px] text-[var(--text-subtle)]">{arNum(total)} طعن</p>
            <DataTable
              storageKey="appeals"
              caption="الطعون"
              columns={columns}
              rows={list.items}
              rowKey={(r) => r.id}
              filters={{ relationKind, status, from, to }}
              emptyNode={
                <Empty
                  title="مفيش طعون في الفلتر ده"
                  hint="غيّر النوع أو وسّع المدى، أو اربط قضية أصلها من صفحة القضية."
                  action={<Link href="/cases" className="btn-ghost">القضايا</Link>}
                />
              }
            />
            {pages > 1 ? (
              <div className="flex items-center justify-between text-xs">
                <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => push({ page: page - 1 })}>السابق</button>
                <span className="text-[var(--text-subtle)]">صفحة {arNum(page)} من {arNum(pages)}</span>
                <button type="button" className="btn-ghost" disabled={page >= pages} onClick={() => push({ page: page + 1 })}>التالي</button>
              </div>
            ) : null}
          </>
        )
      ) : null}
    </div>
  );
}

export default function AppealsPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <AppealsInner />
    </Suspense>
  );
}
