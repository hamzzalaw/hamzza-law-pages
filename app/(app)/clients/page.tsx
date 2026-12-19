'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { copyText, downloadCsv } from '@/lib/csv';
import { Empty, Spinner } from '@/components/ui';
import { ExportPair } from '@/components/ExportPair';
import { DataTable, type Col } from '@/components/DataTable';

type Client = {
  id: string;
  fileNumber?: string | null;
  fullName: string;
  clientType?: string | null;
  clientTypeLabel?: string | null;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  email?: string | null;
  governorate?: string | null;
  createdAt?: string | null;
  caseCount?: number;
};

function ClientsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const q = sp.get('q') ?? '';
  const justDeleted = sp.get('deleted') === '1';

  const [rows, setRows] = useState<Client[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qInput, setQInput] = useState(q);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => setQInput(q), [q]);

  // البحث بيروح للخادم (بيوحّد الهمزات والأرقام العربية) — الفلترة على الصفحة
  // المحمّلة كانت بتفوّت صفوف الخادم كان هيلاقيها.
  const load = useCallback(async () => {
    const needle = q.trim();
    const path = needle ? `/clients?q=${encodeURIComponent(needle)}` : '/clients';
    try {
      const res = await api<{ total: number; items: Client[] }>(path);
      setRows(res.items ?? []);
      setError(null);
    } catch (e) {
      setRows(null);
      setError(errorText(e));
    }
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  function search(next: string) {
    router.push(next ? `/clients?q=${encodeURIComponent(next)}` : '/clients');
  }

  const columns: Col<Client>[] = useMemo(
    () => [
      {
        id: 'file',
        label: 'رقم الملف',
        nowrap: true,
        sort: (c) => c.fileNumber ?? null,
        render: (c) => <span className="text-xs text-[var(--text-subtle)]">{c.fileNumber ?? '—'}</span>,
      },
      {
        id: 'name',
        label: 'الاسم',
        sort: (c) => c.fullName,
        render: (c) => (
          <Link href={`/clients/view?id=${c.id}`} className="font-semibold text-[var(--text)] hover:text-gold">
            {c.fullName}
          </Link>
        ),
      },
      { id: 'type', label: 'النوع', nowrap: true, sort: (c) => c.clientTypeLabel ?? c.clientType ?? null, render: (c) => <span className="text-xs">{c.clientTypeLabel ?? c.clientType ?? '—'}</span> },
      { id: 'phone', label: 'التليفون', nowrap: true, sort: (c) => c.primaryPhone ?? null, render: (c) => <span dir="ltr">{c.primaryPhone ?? '—'}</span> },
      { id: 'gov', label: 'المحافظة', nowrap: true, sort: (c) => c.governorate ?? null, render: (c) => <span className="text-xs">{c.governorate ?? '—'}</span> },
      {
        id: 'cases',
        label: 'القضايا',
        nowrap: true,
        sort: (c) => c.caseCount ?? null,
        render: (c) => <span className="text-xs">{c.caseCount != null ? arNum(c.caseCount) : '—'}</span>,
      },
      {
        id: 'created',
        label: 'مسجل من',
        nowrap: true,
        sort: (c) => (c.createdAt ? new Date(c.createdAt).getTime() : null),
        render: (c) => <span className="text-xs">{c.createdAt ? d(c.createdAt) : '—'}</span>,
      },
      {
        id: 'email',
        label: 'البريد',
        defaultHidden: true,
        nowrap: true,
        sort: (c) => c.email ?? null,
        render: (c) => <span className="text-xs" dir="ltr">{c.email ?? '—'}</span>,
      },
    ],
    []
  );

  async function copyPhones(list: Client[]) {
    const phones = list.map((c) => c.primaryPhone).filter(Boolean) as string[];
    if (!phones.length) {
      setNote('الصفوف المحددة مفيش فيها أرقام تليفون.');
      return;
    }
    const ok = await copyText(phones.join('\n'));
    setNote(ok ? `تم نسخ ${arNum(phones.length)} رقم تليفون.` : 'المتصفح منع النسخ. جرّب تصدير CSV.');
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الموكلون</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">دفتر الموكلين</h1>
        <p className="muted mt-1">كل موكل له رقم ملف وقضاياه في مكان واحد.</p>
      </header>

      {justDeleted ? <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">اتحذف الموكل من دفتر الموكلين.</div> : null}
      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {note ? <div className="rounded-lg bg-[var(--surface-sunken)] px-4 py-2 text-xs text-[var(--text)]">{note}</div> : null}

      <div className="flex flex-wrap gap-2">
        <ExportPair basePath="/clients/export" nameBase="الموكلون" />
        <Link href="/clients/new" className="btn-gold">+ موكل جديد</Link>
      </div>

      <form
        className="card card-pad"
        onSubmit={(e) => {
          e.preventDefault();
          search(qInput.trim());
        }}
      >
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          بحث
          <div className="mt-1 flex gap-2">
            <input value={qInput} onChange={(e) => setQInput(e.target.value)} className="input" placeholder="الاسم أو رقم الملف أو التليفون" />
            <button className="btn-primary" type="submit">بحث</button>
            {q ? <Link href="/clients" className="btn-ghost">مسح</Link> : null}
          </div>
        </label>
      </form>

      {rows === null && !error ? <div className="card"><Spinner /></div> : null}

      {rows ? (
        <DataTable
          storageKey="clients"
          caption="دفتر الموكلين"
          columns={columns}
          rows={rows}
          rowKey={(c) => c.id}
          filters={{ q }}
          onApplyView={(f) => search(f.q ?? '')}
          emptyNode={
            q ? (
              <Empty
                title="مفيش موكل بالاسم ده"
                hint="جرّب جزء من الاسم، أو رقم الملف، أو رقم التليفون."
                action={<Link href="/clients" className="btn-ghost">امسح البحث</Link>}
              />
            ) : (
              <Empty
                title="لسه مفيش موكلين"
                hint="دفتر الموكلين بيجمع كل موكل برقم ملفه وقضاياه. ابدأ بإضافة أول موكل."
                action={<Link href="/clients/new" className="btn-gold">+ أضف أول موكل</Link>}
              />
            )
          }
          bulkActions={[
            {
              label: 'تصدير المحدد',
              run: (list) =>
                downloadCsv(
                  'clients-selected.csv',
                  ['رقم الملف', 'الاسم', 'النوع', 'التليفون', 'المحافظة', 'القضايا'],
                  list.map((c) => [c.fileNumber, c.fullName, c.clientTypeLabel ?? c.clientType, c.primaryPhone, c.governorate, c.caseCount])
                ),
            },
            { label: 'نسخ التليفونات', run: copyPhones },
          ]}
          renderCard={(c) => (
            <Link href={`/clients/view?id=${c.id}`} className="block">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-bold text-[var(--text)]">{c.fullName}</span>
                <span className="pill shrink-0">{c.clientTypeLabel ?? c.clientType ?? '—'}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                {c.fileNumber ? <span>ملف {c.fileNumber}</span> : null}
                {c.primaryPhone ? <span dir="ltr">{c.primaryPhone}</span> : null}
                {c.governorate ? <span>{c.governorate}</span> : null}
                <span>{c.caseCount != null ? `${arNum(c.caseCount)} قضية` : 'بدون قضايا'}</span>
              </div>
            </Link>
          )}
        />
      ) : null}
    </div>
  );
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <ClientsInner />
    </Suspense>
  );
}
