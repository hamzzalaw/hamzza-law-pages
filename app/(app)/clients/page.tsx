'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';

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

export default function ClientsPage() {
  const [rows, setRows] = useState<Client[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    api<{ total: number; items: Client[] }>('/clients')
      .then((res) => alive && setRows(res.items ?? []))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim();
    const list = rows ?? [];
    if (!needle) return list;
    return list.filter((c) => [c.fullName, c.fileNumber, c.primaryPhone, c.governorate].filter(Boolean).some((v) => String(v).includes(needle)));
  }, [rows, q]);

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الموكلون</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">دفتر الموكلين</h1>
        <p className="muted mt-1">{rows ? `${rows.length} موكلًا مسجلًا` : 'جارٍ التحميل…'} — كل موكل له رقم ملف وقضاياه في مكان واحد.</p>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <div className="flex flex-wrap gap-2">
        <Link href="/clients/new" className="btn-gold">+ موكل جديد</Link>
      </div>

      <div className="card card-pad">
        <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="ابحث بالاسم أو رقم الملف أو التليفون…" />
      </div>

      {rows === null && !error ? <div className="card"><Spinner /></div> : null}
      {rows && filtered.length === 0 ? <Empty>مفيش موكلين مطابقين.</Empty> : null}

      {filtered.length > 0 ? (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr><th>رقم الملف</th><th>الاسم</th><th>النوع</th><th>التليفون</th><th>المحافظة</th><th>القضايا</th><th>مسجل من</th></tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap text-xs text-slate-400">{c.fileNumber ?? '—'}</td>
                  <td className="font-semibold">
                    <Link href={`/clients/view?id=${c.id}`} className="text-navy hover:text-gold">{c.fullName}</Link>
                  </td>
                  <td className="whitespace-nowrap text-xs">{c.clientTypeLabel ?? c.clientType ?? '—'}</td>
                  <td className="whitespace-nowrap" dir="ltr">{c.primaryPhone ?? '—'}</td>
                  <td className="whitespace-nowrap text-xs">{c.governorate ?? '—'}</td>
                  <td className="whitespace-nowrap text-xs">{c.caseCount ?? '—'}</td>
                  <td className="whitespace-nowrap text-xs">{c.createdAt ? d(c.createdAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
