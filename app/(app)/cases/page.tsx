'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, apiSafe, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { Empty, Spinner, StatusBadge } from '@/components/ui';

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
};

type CaseList = { total: number; page: number; items: CaseRow[] };
type Status = { key: string; label: string };

const PAGE_SIZE = 20;

function CasesInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const q = sp.get('q') ?? '';
  const status = sp.get('status') ?? '';
  const page = Number(sp.get('page') ?? '1') || 1;

  const [data, setData] = useState<CaseList | null>(null);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [qInput, setQInput] = useState(q);

  useEffect(() => setQInput(q), [q]);

  const load = useCallback(async () => {
    setError(null);
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    qs.set('page', String(page));
    try {
      const res = await api<CaseList>(`/cases?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(errorText(e));
      setData(null);
    }
  }, [q, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    apiSafe<{ statuses?: Status[] }>('/reference/bootstrap').then((b) => setStatuses(b?.statuses ?? []));
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (qInput.trim()) qs.set('q', qInput.trim());
    if (status) qs.set('status', status);
    router.push(`/cases${qs.toString() ? `?${qs}` : ''}`);
  }

  function pageHref(n: number) {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    qs.set('page', String(n));
    return `/cases?${qs.toString()}`;
  }

  const pages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">القضايا</h1>
          <p className="muted">{data ? `${data.total} قضية مطابقة للفلاتر الحالية` : 'جارٍ التحميل…'}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/cases/new" className="btn-gold">+ قضية جديدة</Link>
          <Link href="/calendar" className="btn-ghost">الأجندة المركزية</Link>
        </div>
      </div>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <form onSubmit={submit} className="card card-pad grid gap-3 md:grid-cols-4">
        <input value={qInput} onChange={(e) => setQInput(e.target.value)} name="q" className="input md:col-span-2" placeholder="رقم القضية، الموكل، الموضوع…" />
        <select
          name="status"
          value={status}
          onChange={(e) => {
            const qs = new URLSearchParams();
            if (q) qs.set('q', q);
            if (e.target.value) qs.set('status', e.target.value);
            router.push(`/cases${qs.toString() ? `?${qs}` : ''}`);
          }}
          className="input"
        >
          <option value="">كل الحالات</option>
          {statuses.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <button className="btn-primary flex-1" type="submit">بحث</button>
          <Link href="/cases" className="btn-ghost">مسح</Link>
        </div>
      </form>

      {data === null && !error ? (
        <div className="card"><Spinner /></div>
      ) : data && data.items.length === 0 ? (
        <Empty>مفيش قضايا مطابقة. جرّب تغيير الفلاتر.</Empty>
      ) : data ? (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>رقم القضية</th>
                <th>الموكل</th>
                <th>الموضوع</th>
                <th>المحكمة</th>
                <th>الحالة</th>
                <th>الجلسة القادمة</th>
                <th>آخر إجراء</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap font-semibold">
                    <Link href={`/cases/view?id=${c.id}`} className="text-navy hover:text-gold">{c.caseNumber} / {c.caseYear}</Link>
                    {c.internalNumber ? <div className="text-xs text-slate-400">{c.internalNumber}</div> : null}
                  </td>
                  <td>{c.clientName ?? '—'}</td>
                  <td className="max-w-[18rem] truncate">{c.subject ?? '—'}</td>
                  <td>{c.courtName ?? '—'}</td>
                  <td><StatusBadge status={c.status} label={c.statusLabel ?? undefined} /></td>
                  <td className="whitespace-nowrap">{c.nextSessionAt ? d(c.nextSessionAt) : '—'}</td>
                  <td className="max-w-[16rem] truncate text-xs">{c.latestAction ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {pages > 1 ? (
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: pages }).map((_, i) => (
            <Link key={i} href={pageHref(i + 1)} className={`rounded px-3 py-1 text-sm ${page === i + 1 ? 'bg-navy text-white' : 'bg-white text-slate-600'}`}>
              {i + 1}
            </Link>
          ))}
        </div>
      ) : null}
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
