'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d, dt, t, DECISION_LABEL, STATUS_LABEL } from '@/lib/format';
import { Empty, Section, Spinner, StatusBadge } from '@/components/ui';
import { DownloadButton } from '@/components/DownloadButton';
import { DecisionForm } from '@/components/DecisionForm';
import { StatusForm } from '@/components/StatusForm';
import { UploadForm } from '@/components/UploadForm';
import { CaseArchive } from '@/components/CaseArchive';

type Party = { id: string; name: string; role: 'CLIENT' | 'OPPONENT'; legalCapacity?: string | null; isPrimary?: boolean; notes?: string | null };
type Session = {
  id: string;
  status: string;
  attendanceStatus?: string | null;
  whatHappened?: string | null;
  nextRequiredAction?: string | null;
  startsAt: string;
  endsAt?: string | null;
  title?: string | null;
  eventStatus?: string | null;
  courtName?: string | null;
  lawyerName?: string | null;
};
type Doc = {
  id: string;
  title: string;
  fileName: string;
  byteSize: number;
  uploadedAt: string;
  version: number;
  visibleToClient?: boolean;
  uploadedByName?: string | null;
};

type CaseDetail = {
  case: {
    id: string;
    caseNumber: string;
    caseYear: number;
    internalNumber?: string | null;
    subject?: string | null;
    status: string;
    statusLabel?: string | null;
    claims?: string | null;
    claimAmount?: number | string | null;
    registeredAt?: string | null;
    latestAction?: string | null;
    nextRequiredAction?: string | null;
    notes?: string | null;
    courtName?: string | null;
    categoryName?: string | null;
    clientName?: string | null;
    courtAddress?: string | null;
    courtBuilding?: string | null;
    courtroom?: string | null;
  };
  parties: Party[];
  sessions: Session[];
  lawyers: Array<{ role: string; name: string }>;
};

const ROLE_LABEL: Record<string, string> = { RESPONSIBLE: 'المحامي المسؤول', LEAD: 'المحامي المسؤول', ASSISTANT: 'محامٍ مساعد' };

function CaseInner() {
  const sp = useSearchParams();
  const id = sp.get('id') ?? '';
  const [data, setData] = useState<CaseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setError('القضية غير محددة.');
      return;
    }
    try {
      const res = await api<CaseDetail>(`/cases/${id}`);
      setData(res);
      setError(null);
      const dres = await api<{ items: Doc[] }>(`/documents?caseId=${id}`).catch(() => null);
      setDocs(dres?.items ?? []);
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const sessions = data?.sessions ?? [];
  const scheduled = useMemo(
    () => sessions.filter((s) => s.status === 'SCHEDULED').sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)),
    [sessions],
  );
  const history = useMemo(
    () => sessions.filter((s) => s.status !== 'SCHEDULED').sort((a, b) => +new Date(b.startsAt) - +new Date(a.startsAt)),
    [sessions],
  );

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/cases" className="btn-ghost">← كل القضايا</Link>
        <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div>
      </div>
    );
  }
  if (!data) return <div className="card"><Spinner /></div>;

  const c = data.case;
  const clients = data.parties.filter((p) => p.role === 'CLIENT');
  const opponents = data.parties.filter((p) => p.role === 'OPPONENT');
  const lead = data.lawyers.find((l) => l.role === 'RESPONSIBLE' || l.role === 'LEAD')?.name ?? data.lawyers[0]?.name ?? null;
  // A session left as SCHEDULED after its date has passed is stale data; the
  // next session is the earliest one that is still ahead.
  const nextSession = scheduled.find((s) => +new Date(s.startsAt) >= Date.now()) ?? scheduled[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-navy">قضية {c.caseNumber} / {c.caseYear}</h1>
            <StatusBadge status={c.status} label={c.statusLabel ?? undefined} />
          </div>
          <p className="muted mt-1">
            {c.clientName ?? (clients.map((x) => x.name).join('، ') || '—')}
            {c.categoryName ? ` — ${c.categoryName}` : ''}
            {c.courtName ? ` — ${c.courtName}` : ''}
          </p>
          <p className="mt-1 text-xs text-slate-400">رقم الملف الداخلي: {c.internalNumber ?? '—'} · تاريخ القيد: {d(c.registeredAt)}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/cases" className="btn-ghost">كل القضايا</Link>
          <Link href="/calendar" className="btn-ghost">الأجندة</Link>
        </div>
      </div>

      {flash ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-4 py-3 text-sm text-ok">{flash}</div> : null}

      <div className="gap-4 lg:grid-cols-3 grid">
        <div className="card card-pad lg:col-span-2">
          <h2 className="h-title mb-3">البيانات الأساسية</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            {[
              ['تاريخ القيد', d(c.registeredAt)],
              ['المحكمة', c.courtName ?? '—'],
              ['المبنى', c.courtBuilding ?? '—'],
              ['قاعة الجلسة', c.courtroom ?? '—'],
              ['المحامي المسؤول', lead ?? '—'],
              ['قيمة المطالبة', c.claimAmount ? `${c.claimAmount} ج.م` : '—'],
              ['الجلسة القادمة', nextSession ? dt(nextSession.startsAt) : '—'],
              ['آخر إجراء', c.latestAction ?? '—'],
              ['التصنيف', c.categoryName ?? '—'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-slate-400">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 space-y-2 text-sm">
            <div><span className="text-xs text-slate-400">الموضوع: </span>{c.subject ?? '—'}</div>
            {c.claims ? <div><span className="text-xs text-slate-400">الطلبات: </span>{c.claims}</div> : null}
            {c.nextRequiredAction ? (
              <div className="rounded-lg bg-amber-50 p-2 text-amber-800"><span className="text-xs">المطلوب قبل الجلسة: </span>{c.nextRequiredAction}</div>
            ) : null}
            {c.notes ? <div className="text-slate-600"><span className="text-xs text-slate-400">ملاحظات: </span>{c.notes}</div> : null}
            {c.courtAddress ? <div className="text-xs text-slate-500">عنوان المحكمة: {c.courtAddress}</div> : null}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card card-pad">
            <h2 className="h-title mb-2">الموكلون</h2>
            {clients.length === 0 ? <div className="muted">—</div> : (
              <ul className="space-y-1 text-sm">
                {clients.map((p) => (
                  <li key={p.id} className="font-semibold">
                    {p.name}
                    {p.legalCapacity ? <span className="text-xs text-slate-400"> — {p.legalCapacity}</span> : null}
                    {p.isPrimary ? <span className="pill pill-gold ms-2">أساسي</span> : null}
                  </li>
                ))}
              </ul>
            )}
            <h2 className="h-title mb-2 mt-4">الخصوم</h2>
            {opponents.length === 0 ? <div className="muted">—</div> : (
              <ul className="space-y-1 text-sm">
                {opponents.map((p) => (
                  <li key={p.id}>
                    {p.name}
                    {p.legalCapacity ? <span className="text-xs text-slate-400"> — {p.legalCapacity}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card card-pad">
            <h2 className="h-title mb-2">تغيير الحالة</h2>
            <StatusForm caseId={c.id} current={c.status} onDone={load} />
          </div>

          <CaseArchive caseId={c.id} status={c.status} onDone={load} />

          <div className="card card-pad">
            <h2 className="h-title mb-2">فريق القضية</h2>
            {data.lawyers.length === 0 ? <div className="muted">—</div> : (
              <ul className="space-y-1 text-sm">
                {data.lawyers.map((l, i) => (
                  <li key={`${l.name}-${i}`} className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{l.name}</span>
                    <span className="text-xs text-slate-400">{ROLE_LABEL[l.role] ?? l.role}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <Section title={`المستندات (${(docs ?? []).length})`}>
        <UploadForm caseId={c.id} onDone={load} />
        {docs === null ? <Spinner /> : docs.length === 0 ? (
          <Empty>مفيش مستندات مرفوعة للقضية.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>المستند</th><th>الحجم</th><th>رفعه</th><th>التاريخ</th><th /></tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td className="font-semibold">
                      {doc.title}
                      <span className="block text-xs text-slate-400">{doc.fileName}{doc.version > 1 ? ` · إصدار ${doc.version}` : ''}</span>
                    </td>
                    <td className="whitespace-nowrap text-xs">{Math.max(1, Math.round(doc.byteSize / 1024))} ك.ب</td>
                    <td className="text-xs">{doc.uploadedByName ?? '—'}</td>
                    <td className="whitespace-nowrap text-xs">{d(doc.uploadedAt)}</td>
                    <td className="whitespace-nowrap"><DownloadButton documentId={doc.id} fileName={doc.fileName} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="سجل الجلسات" action={<span className="text-xs text-slate-400">{scheduled.length} قادمة · {history.length} سابقة</span>}>
        {scheduled.length === 0 && history.length === 0 ? <Empty>مفيش جلسات مسجلة للقضية.</Empty> : null}

        {scheduled.map((s) => (
          <div key={s.id} id={`session-${s.id}`} className="mb-3 rounded-xl border border-gold/40 bg-amber-50/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-navy">جلسة قادمة — {dt(s.startsAt)}</div>
                <div className="text-xs text-slate-500">
                  {s.courtName ?? c.courtName ?? '—'}
                  {s.lawyerName ? ` · ${s.lawyerName}` : ''}
                </div>
              </div>
              <span className="badge bg-amber-100 text-amber-800">بانتظار النتيجة</span>
            </div>
            {s.nextRequiredAction ? <div className="mt-2 text-xs text-slate-600">المطلوب: {s.nextRequiredAction}</div> : null}
            <DecisionForm
              sessionId={s.id}
              onDone={(res) => {
                setFlash(
                  `تم تسجيل قرار الجلسة · حالة القضية: ${STATUS_LABEL[res.caseStatus] ?? res.caseStatus}` +
                    (res.nextSessionId ? ' · الجلسة القادمة اتسجلت في الأجندة' : ''),
                );
                load();
              }}
            />
          </div>
        ))}

        <div className="space-y-2">
          {history.map((s) => (
            <div key={s.id} id={`session-${s.id}`} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold">{d(s.startsAt)} — {t(s.startsAt)}</div>
                <div className="flex items-center gap-2 text-xs">
                  {s.eventStatus ? <span className="badge bg-slate-100 text-slate-700">{DECISION_LABEL[s.eventStatus] ?? s.eventStatus}</span> : null}
                  <span className={`badge ${s.status === 'MISSED' ? 'bg-red-50 text-danger' : 'bg-emerald-50 text-ok'}`}>
                    {s.status === 'MISSED' ? 'بدون نتيجة' : s.status === 'COMPLETED' ? 'تم تسجيلها' : s.status}
                  </span>
                </div>
              </div>
              {s.whatHappened ? <div className="mt-1 text-xs text-slate-600">{s.whatHappened}</div> : null}
              {s.nextRequiredAction ? <div className="mt-1 text-xs text-slate-500">المطلوب: {s.nextRequiredAction}</div> : null}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

export default function CaseViewPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <CaseInner />
    </Suspense>
  );
}
