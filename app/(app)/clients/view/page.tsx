'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d, dt } from '@/lib/format';
import { Empty, Section, Spinner, StatusBadge } from '@/components/ui';

type ClientDetail = {
  client: {
    id: string;
    fileNumber?: string | null;
    fullName: string;
    clientType?: string | null;
    clientTypeLabel?: string | null;
    nationalId?: string | null;
    primaryPhone?: string | null;
    secondaryPhone?: string | null;
    email?: string | null;
    address?: string | null;
    governorate?: string | null;
    notes?: string | null;
    createdAt?: string | null;
  };
  cases: Array<{ id: string; caseNumber: string; caseYear: number; subject?: string | null; status: string; role?: string | null; legalCapacity?: string | null; isPrimary?: boolean }>;
  notes: Array<{ id: string; body: string; createdAt: string }>;
};

function ClientInner() {
  const sp = useSearchParams();
  const id = sp.get('id') ?? '';
  const [data, setData] = useState<ClientDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setError('الموكل غير محدد.');
      return;
    }
    let alive = true;
    api<ClientDetail>(`/clients/${id}`)
      .then((res) => {
        if (alive) setData(res);
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/clients" className="btn-ghost">← كل الموكلين</Link>
        <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div>
      </div>
    );
  }
  if (!data) return <div className="card"><Spinner /></div>;

  const c = data.client;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-navy">{c.fullName}</h1>
            {c.clientTypeLabel || c.clientType ? <span className="pill pill-gold">{c.clientTypeLabel ?? c.clientType}</span> : null}
          </div>
          <p className="muted mt-1">رقم الملف: {c.fileNumber ?? '—'} · مسجل من {d(c.createdAt)}</p>
        </div>
        <Link href="/clients" className="btn-ghost">كل الموكلين</Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card card-pad lg:col-span-2">
          <h2 className="h-title mb-3">بيانات الاتصال</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            {[
              ['التليفون', c.primaryPhone ?? '—'],
              ['تليفون آخر', c.secondaryPhone ?? '—'],
              ['البريد', c.email ?? '—'],
              ['المحافظة', c.governorate ?? '—'],
              ['الرقم القومي', c.nationalId ?? '—'],
              ['العنوان', c.address ?? '—'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-slate-400">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {c.notes ? <div className="mt-4 text-sm text-slate-600"><span className="text-xs text-slate-400">ملاحظات: </span>{c.notes}</div> : null}
        </div>

        <div className="card card-pad">
          <h2 className="h-title mb-2">ملاحظات المكتب</h2>
          {data.notes.length === 0 ? <div className="muted">مفيش ملاحظات.</div> : (
            <ul className="space-y-2 text-sm">
              {data.notes.map((n) => (
                <li key={n.id} className="border-r-2 border-gold/50 pr-2">
                  <div>{n.body}</div>
                  <div className="text-[11px] text-slate-400">{dt(n.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Section title={`قضايا الموكل (${data.cases.length})`}>
        {data.cases.length === 0 ? <Empty>مفيش قضايا مسجلة للموكل.</Empty> : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>رقم القضية</th><th>الموضوع</th><th>صفة الموكل</th><th>الحالة</th></tr>
              </thead>
              <tbody>
                {data.cases.map((cs) => (
                  <tr key={cs.id}>
                    <td className="whitespace-nowrap font-semibold">
                      <Link href={`/cases/view?id=${cs.id}`} className="text-navy hover:text-gold">{cs.caseNumber} / {cs.caseYear}</Link>
                    </td>
                    <td className="max-w-[22rem] truncate">{cs.subject ?? '—'}</td>
                    <td className="text-xs">{cs.legalCapacity ?? cs.role ?? '—'}{cs.isPrimary ? ' · أصيل' : ''}</td>
                    <td><StatusBadge status={cs.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

export default function ClientViewPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <ClientInner />
    </Suspense>
  );
}
