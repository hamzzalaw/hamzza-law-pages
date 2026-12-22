'use client';

// A29 — قائمة المعالجة: الجلسات اللي عدّت ومفيش قرار مسجّل عليها.
// الخادم بيحسبها في `needsResult` على /sessions، والشاشة دي بتجيب مدى واسع
// وتفلترها — كل صف ليه «تسجيل القرار» (ومنه التأجيل) على طول.

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CASE_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import { errorText } from '@/lib/api';
import { d, t } from '@/lib/format';
import { counted, SESSION_FORMS } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';
import { Drawer } from '@/components/ds';
import { DataTable, type Col } from '@/components/DataTable';
import { DecisionForm, type DecisionResult } from '@/components/DecisionForm';
import { fetchSessions, sessionInstant, sessionStatusText, type SessionRow } from '@/lib/sessions';

function cairoToday(): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}`;
}

function addDays(isoDate: string, days: number): string {
  const [y, m, dd] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, dd));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function WorklistInner() {
  const today = cairoToday();
  const from = addDays(today, -90);
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<SessionRow | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetchSessions({ from, to: today, perPage: 100 });
      setRows(res.items.filter((r) => r.needsResult));
    } catch (e) {
      setRows(null);
      setError(errorText(e));
    }
  }, [from, today]);

  useEffect(() => {
    load();
  }, [load]);

  const columns: Col<SessionRow>[] = useMemo(
    () => [
      {
        id: 'date',
        label: 'التاريخ',
        nowrap: true,
        sort: (r) => +new Date(sessionInstant(r)),
        render: (r) => <span className="text-[12.5px] font-semibold text-[var(--text)]">{d(sessionInstant(r))}</span>,
      },
      { id: 'time', label: 'الوقت', nowrap: true, render: (r) => <span className="text-[12.5px]">{t(sessionInstant(r))}</span> },
      {
        id: 'case',
        label: 'القضية',
        nowrap: true,
        render: (r) =>
          r.caseId ? (
            <Link href={`/cases/view?id=${encodeURIComponent(r.caseId)}#session-${r.id}`} className="font-semibold text-[var(--text)] hover:text-gold">
              {r.caseNumber}/{r.caseYear}
            </Link>
          ) : (
            <span className="text-xs text-[var(--text-subtle)]">—</span>
          ),
      },
      { id: 'subject', label: 'الموضوع', render: (r) => <span className="text-xs">{r.caseSubject ?? '—'}</span> },
      { id: 'client', label: 'الموكل', defaultHidden: true, render: (r) => <span className="text-xs">{r.clientName ?? '—'}</span> },
      { id: 'court', label: 'المحكمة', render: (r) => <span className="text-xs">{r.courtName ?? '—'}</span> },
      { id: 'status', label: 'الحالة', nowrap: true, render: (r) => <span className="pill">{sessionStatusText(r)}</span> },
      {
        id: 'action',
        label: 'الإجراء',
        nowrap: true,
        render: (r) => (
          <button type="button" className="text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => { setFlash(null); setDeciding(r); }}>
            تسجيل القرار
          </button>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">جلسات فائتة بلا قرار</h1>
          <p className="muted">كل جلسة عدّت ومفيش قرار مسجّل عليها — آخر 90 يوم. سجّل القرار أو التأجيل من هنا على طول.</p>
        </div>
        <Link href="/sessions" className="btn-ghost">كل الجلسات</Link>
      </div>

      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}
      {flash ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">{flash}</div> : null}

      {rows === null && !error ? <div className="card"><Spinner /></div> : null}

      {rows ? (
        <>
          <p className="text-[11.5px] text-[var(--text-subtle)]">
            {counted(rows.length, SESSION_FORMS)} بلا قرار — من {d(`${from}T12:00:00`)} إلى {d(`${today}T12:00:00`)}.
          </p>
          <DataTable
            storageKey="sessions-worklist"
            caption="جلسات بلا قرار"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            emptyNode={
              <Empty
                title="مفيش جلسات فائتة من غير قرار"
                hint="كل جلسة في آخر ٩٠ يوم مسجّل عليها قرار. عمل جيد."
                action={<Link href="/sessions" className="btn-ghost">كل الجلسات</Link>}
              />
            }
          />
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
              setFlash(`تم تسجيل قرار الجلسة — المرحلة الحالية الآن: ${label(CASE_STATUS, result.caseStatus)}` + (result.nextSessionId ? ' — الجلسة القادمة اتسجلت في الأجندة' : ''));
              void load();
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

export default function SessionsWorklistPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <WorklistInner />
    </Suspense>
  );
}
