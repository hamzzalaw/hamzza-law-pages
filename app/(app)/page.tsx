'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, apiSafe } from '@/lib/api';
import { d, fullDate, t } from '@/lib/format';
import { useAuth } from '@/components/auth';
import { Empty, Spinner } from '@/components/ui';

type Session = {
  id: string;
  status: string;
  whatHappened?: string | null;
  startsAt: string;
  title?: string | null;
  caseId: string;
  caseNumber: string;
  caseYear: number;
  subject?: string | null;
  courtName?: string | null;
  lawyerName?: string | null;
  clientName?: string | null;
};

type Bootstrap = {
  counts?: { cases?: number; active?: number; upcoming?: number; clients?: number };
};

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(new Date()));
  return hour < 12 ? 'صباح الخير' : 'مساء الخير';
}

function todayKey(): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}`;
}

function dayKey(value: string): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value))) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}`;
}

export default function DashboardPage() {
  const { me } = useAuth();
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [b, s] = await Promise.all([apiSafe<Bootstrap>('/reference/bootstrap'), apiSafe<{ items: Session[] }>('/sessions?days=14')]);
      if (!alive) return;
      setBoot(b);
      setSessions(s?.items ?? []);
      if (!b || !s) setError('تعذّر تحميل بيانات اللوحة من الخادم.');
    })();
    return () => {
      alive = false;
    };
  }, []);

  const today = todayKey();
  const todayRows = useMemo(() => (sessions ?? []).filter((s) => dayKey(s.startsAt) === today), [sessions, today]);
  const upcoming = useMemo(() => (sessions ?? []).filter((s) => dayKey(s.startsAt) > today).slice(0, 6), [sessions, today]);
  const c = boot?.counts ?? {};
  const firstName = (me?.name ?? '').trim().split(/\s+/)[0];

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">لوحة اليوم · {fullDate(new Date())}</div>
        <h1 className="display mt-2 text-[30px] leading-tight sm:text-[38px]">
          {greeting()}
          {firstName ? `، أستاذ ${firstName}` : ''}
        </h1>
        <p className="muted mt-1.5">
          {todayRows.length} جلسات النهاردة · {c.active ?? 0} قضية شغالة · {c.upcoming ?? 0} جلسة قادمة
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/cases/new" className="btn-gold">+ قضية جديدة</Link>
          <Link href="/clients/new" className="btn-ghost">+ موكل جديد</Link>
          <Link href="/cases" className="btn-primary">§ جميع القضايا</Link>
          <Link href="/calendar" className="btn-ghost">الأجندة الكاملة</Link>
        </div>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <div className="card strip">
        {[
          { label: 'قضية شغالة', value: c.active ?? '—', href: '/cases' },
          { label: 'جلسات النهاردة', value: sessions ? todayRows.length : '—', href: '/calendar' },
          { label: 'جلسات قادمة', value: c.upcoming ?? '—', href: '/calendar' },
          { label: 'إجمالي القضايا', value: c.cases ?? '—', href: '/cases' },
        ].map((s) => (
          <Link key={s.label} href={s.href} className="stat transition hover:bg-[var(--soft)]">
            <b>{s.value}</b>
            <span>{s.label}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
            <div>
              <h2 className="h-title">خط النهار</h2>
              <p className="muted mt-0.5">جلسات اليوم بالترتيب الزمني.</p>
            </div>
            <Link href="/calendar" className="text-sm font-semibold text-gold">الأجندة ←</Link>
          </div>
          {sessions === null ? (
            <Spinner />
          ) : todayRows.length === 0 ? (
            <Empty>مفيش جلسات النهارده.</Empty>
          ) : (
            <div className="tl">
              {todayRows.map((s, i) => (
                <div key={s.id} className={`tl-row ${i === 0 ? 'next' : ''}`}>
                  <div className="tl-time">
                    {t(s.startsAt)}
                    <div className="mt-1 text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {i === 0 ? 'الجاية' : `#${i + 1}`}
                    </div>
                  </div>
                  <div className="tl-body">
                    <div className="font-semibold">
                      قضية {s.caseNumber} / {s.caseYear}
                      {s.subject ? <span className="muted"> — {s.subject}</span> : null}
                    </div>
                    <div className="muted mt-0.5">
                      {s.clientName ?? '—'}
                      {s.courtName ? ` · ${s.courtName}` : ''}
                      {s.lawyerName ? ` · ${s.lawyerName}` : ''}
                    </div>
                    <Link href={`/cases/view?id=${s.caseId}`} className="mt-1 inline-block text-xs font-semibold text-gold">
                      فتح القضية ←
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--line)' }}>
            <h2 className="h-title">الجلسات الجاية</h2>
            <Link href="/calendar" className="text-sm font-semibold text-gold">الكل ←</Link>
          </div>
          {sessions === null ? (
            <Spinner />
          ) : upcoming.length === 0 ? (
            <Empty>مفيش جلسات قادمة مسجلة.</Empty>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {upcoming.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">قضية {s.caseNumber} / {s.caseYear}</div>
                    <div className="muted truncate">{s.clientName ?? '—'}{s.courtName ? ` · ${s.courtName}` : ''}</div>
                  </div>
                  <div className="shrink-0 text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>{d(s.startsAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
