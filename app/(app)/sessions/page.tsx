'use client';

// شاشة الجلسات: كل جلسات المكتب في مدى واحد، من مصدر واحد (lib/sessions.ts).
// أهم حقل فيها needsResult — جلسة فاتت ومفيش نتيجة مسجّلة — وليه علامة وفلتر.
// قرار الجلسة (ومنه التأجيل: سبب إلزامي + تاريخ جلسة جديدة + تجاوز تعارض ٤٠٩)
// بيتسجّل من درج على نفس الشاشة.

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CASE_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { errorText } from '@/lib/api';
import { d, t } from '@/lib/format';
import { DateField } from '@/components/DateField';
import { arNum } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';
import { Drawer } from '@/components/ds';
import { DataTable, type Col } from '@/components/DataTable';
import { DecisionForm, type DecisionResult } from '@/components/DecisionForm';
import { CancelSession } from '@/components/CancelSession';
import { fetchSessions, sessionInstant, sessionStatusText, type SessionRow } from '@/lib/sessions';

const STATUS_FILTER: Array<{ key: string; label: string }> = [
  { key: '', label: 'كل الحالات' },
  { key: 'SCHEDULED', label: 'مجدولة' },
  { key: 'COMPLETED', label: 'تمت' },
  { key: 'MISSED', label: 'لم تُحضَر' },
  { key: 'CANCELLED', label: 'ملغاة' },
];

function cairoToday(): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}`;
}

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function SessionsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const today = cairoToday();
  const from = sp.get('from') || today;
  const to = sp.get('to') || addDays(today, 30);
  const status = sp.get('status') ?? '';
  const q = sp.get('q') ?? '';
  const showArchived = sp.get('includeArchived') === '1';
  const needsOnly = sp.get('needsResult') === '1';
  const page = Number(sp.get('page') ?? '1') || 1;

  const [list, setList] = useState<Awaited<ReturnType<typeof fetchSessions>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qInput, setQInput] = useState(q);
  const [deciding, setDeciding] = useState<SessionRow | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => setQInput(q), [q]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetchSessions({ from, to, status: status || undefined, q: q || undefined, page, perPage: 20, includeArchived: showArchived });
      setList(res);
    } catch (e) {
      setList(null);
      setError(errorText(e));
    }
  }, [from, to, status, q, page, showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  // فلتر «محتاجة نتيجة» على الصفحة المحمّلة: الخادم مش بياخده كبارامتر في العقد.
  const visible = useMemo(() => {
    const items = list?.items ?? [];
    return needsOnly ? items.filter((r) => r.needsResult) : items;
  }, [list, needsOnly]);

  function push(next: Partial<{ from: string; to: string; status: string; q: string; includeArchived: boolean; needsResult: boolean; page: number }>) {
    const qs = new URLSearchParams();
    const nf = next.from ?? from;
    const nt = next.to ?? to;
    const ns = next.status ?? status;
    const nq = next.q ?? q;
    const na = next.includeArchived ?? showArchived;
    const nn = next.needsResult ?? needsOnly;
    const np = next.page ?? page;
    if (nf) qs.set('from', nf);
    if (nt) qs.set('to', nt);
    if (ns) qs.set('status', ns);
    if (nq) qs.set('q', nq);
    if (na) qs.set('includeArchived', '1');
    if (nn) qs.set('needsResult', '1');
    if (np > 1) qs.set('page', String(np));
    router.push(`/sessions${qs.toString() ? `?${qs}` : ''}`);
  }

  const columns: Col<SessionRow>[] = useMemo(
    () => [
      {
        id: 'date',
        label: 'التاريخ',
        nowrap: true,
        sort: (r) => +new Date(sessionInstant(r)),
        render: (r) => <span className="text-[12.5px] font-semibold text-[var(--text)]">{d(sessionInstant(r))}</span>,
      },
      {
        id: 'time',
        label: 'الوقت',
        nowrap: true,
        render: (r) => <span className="text-[12.5px] font-semibold text-[var(--text)]">{t(sessionInstant(r))}</span>,
      },
      {
        id: 'case',
        label: 'القضية',
        nowrap: true,
        sort: (r) => `${r.caseYear ?? ''}${r.caseNumber ?? ''}`,
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1">
            {r.caseArchived ? <span className="pill bg-[var(--surface-sunken)] text-[10px] text-[var(--text-subtle)]">قضية مؤرشفة</span> : null}
            {r.caseId ? (
              <Link href={`/cases/view?id=${encodeURIComponent(r.caseId)}#session-${r.id}`} className="font-semibold text-[var(--text)] hover:text-gold">
                {r.caseNumber}/{r.caseYear}
              </Link>
            ) : (
              <span className="text-xs text-[var(--text-subtle)]">—</span>
            )}
          </div>
        ),
      },
      { id: 'subject', label: 'الموضوع', render: (r) => <span className="text-xs">{r.caseSubject ?? '—'}</span> },
      { id: 'client', label: 'الموكل', defaultHidden: true, render: (r) => <span className="text-xs">{r.clientName ?? '—'}</span> },
      {
        id: 'court',
        label: 'المحكمة والقاعة',
        render: (r) => (
          <span className="text-xs">
            {r.courtName ?? '—'}
            {r.courtroom ? <span className="text-[var(--text-subtle)]"> · {r.courtroom}</span> : null}
          </span>
        ),
      },
      { id: 'lawyer', label: 'المحامي', defaultHidden: true, render: (r) => <span className="text-xs">{r.lawyerName ?? '—'}</span> },
      {
        id: 'status',
        label: 'الحالة',
        nowrap: true,
        sort: (r) => r.status ?? null,
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1">
            <span className={`pill ${r.status === 'COMPLETED' ? 'pill-green' : r.status === 'MISSED' ? 'pill-gold' : r.status === 'CANCELLED' ? 'pill-red' : ''}`}>
              {sessionStatusText(r)}
            </span>
            {r.attendanceLabel ? <span className="text-[10.5px] text-[var(--text-subtle)]">{r.attendanceLabel}</span> : null}
            {r.needsResult ? <span className="pill bg-amber-100 text-[10px] text-amber-900">محتاجة نتيجة</span> : null}
          </div>
        ),
      },
      {
        id: 'decision',
        label: 'آخر قرار',
        // decisionType ممكن يكون null: معناها «مفيش قرار»، وبتتعرض «—» مش جملة.
        render: (r) => <span className="text-xs">{r.decisionLabel ?? '—'}</span>,
      },
      {
        id: 'next',
        label: 'المطلوب قبل الجلسة',
        defaultHidden: true,
        render: (r) => <span className="text-xs">{r.nextRequiredAction ?? '—'}</span>,
      },
      {
        id: 'action',
        label: 'الإجراء',
        nowrap: true,
        render: (r) => (
          <span className="inline-flex flex-wrap items-center gap-2">
            <button type="button" className="text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => { setFlash(null); setDeciding(r); }}>
              تسجيل القرار
            </button>
            <CancelSession
              sessionId={r.id}
              status={r.status}
              hasDecision={!!r.decisionType || r.hasDecision}
              onDone={() => void load()}
            />
          </span>
        ),
      },
    ],
    []
  );

  const total = list?.total ?? 0;
  const pages = list && list.perPage > 0 ? Math.ceil(total / list.perPage) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">الجلسات</h1>
          <p className="muted">كل جلسات المكتب في مدى واحد، ومن هنا يتسجّل قرار الجلسة أو التأجيل.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={() => push({ from: today, to: addDays(today, 30), page: 1 })}>الشهر الجاي</button>
          <button type="button" className="btn-ghost" onClick={() => push({ from: addDays(today, -30), to: today, page: 1 })}>آخر شهر</button>
          <Link href="/sessions/worklist" className="btn-ghost">جلسات فائتة بلا قرار</Link>
          <Link href="/calendar" className="btn-ghost">الأجندة المركزية</Link>
        </div>
      </div>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {flash ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-4 py-3 text-sm text-ok">{flash}</div> : null}

      <form
        className="card card-pad grid gap-3 md:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          push({ q: qInput.trim(), page: 1 });
        }}
      >
        <label className="block text-xs font-semibold text-[var(--text-muted)] md:col-span-2">
          بحث
          <input value={qInput} onChange={(e) => setQInput(e.target.value)} className="input mt-1" placeholder="رقم القضية أو الموضوع أو الموكل" />
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          من تاريخ
          <div className="mt-1"><DateField value={from} onChange={(v) => push({ from: v, page: 1 })} placeholder="من تاريخ" label="من تاريخ" /></div>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          إلى تاريخ
          <div className="mt-1"><DateField value={to} onChange={(v) => push({ to: v, page: 1 })} placeholder="إلى تاريخ" label="إلى تاريخ" /></div>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          الحالة
          <select value={status} onChange={(e) => push({ status: e.target.value, page: 1 })} className="input mt-1">
            {STATUS_FILTER.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2 md:col-span-1">
          <button type="submit" className="btn-primary flex-1">بحث</button>
          <Link href="/sessions" className="btn-ghost">مسح</Link>
        </div>
        <div className="flex flex-wrap items-center gap-4 md:col-span-4">
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <input type="checkbox" checked={needsOnly} onChange={(e) => push({ needsResult: e.target.checked, page: 1 })} />
            محتاجة نتيجة بس
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <input type="checkbox" checked={showArchived} onChange={(e) => push({ includeArchived: e.target.checked, page: 1 })} />
            اعرض الأرشيف
            <span className="font-normal text-[var(--text-subtle)]">— جلسات القضايا المؤرشفة مخفية افتراضيًا.</span>
          </label>
        </div>
      </form>

      {list === null && !error ? <div className="card"><Spinner /></div> : null}

      {list ? (
        <>
          <p className="text-[11.5px] text-[var(--text-subtle)]">
            {arNum(total)} جلسة — من {d(`${from}T12:00:00`)} إلى {d(`${to}T12:00:00`)}
            {list.source === 'agenda' ? ' (مصدر مؤقت لحد ما قايمة الجلسات تنشر على الخادم)' : ''}
          </p>
          <DataTable
            storageKey="sessions"
            caption="جلسات المكتب"
            columns={columns}
            rows={visible}
            rowKey={(r) => r.id}
            filters={{ from, to, status, q }}
            emptyNode={
              <Empty
                title="مفيش جلسات في المدى ده"
                hint="وسّع المدى، أو شيل فلتر «محتاجة نتيجة»، أو سجّل جلسة جديدة من الأجندة المركزية."
                action={<Link href="/calendar" className="btn-ghost">الأجندة المركزية</Link>}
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
      ) : null}

      <Drawer
        open={!!deciding}
        onClose={() => setDeciding(null)}
        title={deciding ? `قرار جلسة ${deciding.caseNumber ?? ''}/${deciding.caseYear ?? ''}` : 'قرار الجلسة'}
      >
        {deciding ? (
          <DecisionForm
            key={deciding.id}
            sessionId={deciding.id}
            autoOpen
            onDone={(result: DecisionResult) => {
              setDeciding(null);
              setFlash(`تم تسجيل قرار الجلسة · المرحلة الحالية الآن: ${label(CASE_STATUS, result.caseStatus)}` + (result.nextSessionId ? ' · الجلسة القادمة اتسجلت في الأجندة' : ''));
              void load();
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

export default function SessionsPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <SessionsInner />
    </Suspense>
  );
}
