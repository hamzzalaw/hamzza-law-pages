'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d, fullDate, t, STATUS_LABEL } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';
import { DecisionForm } from '@/components/DecisionForm';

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

function dayKey(value: string): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value))) {
    p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}`;
}

export default function CalendarPage() {
  const [items, setItems] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(30);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<{ items: Session[] }>(`/sessions?days=${days}`);
      setItems(res.items ?? []);
    } catch (e) {
      setError(errorText(e));
    }
  }, [days]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const s of items ?? []) {
      const k = dayKey(s.startsAt);
      const arr = map.get(k) ?? [];
      arr.push(s);
      map.set(k, arr);
    }
    return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [items]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">الأجندة المركزية</h1>
          <p className="muted">{items ? `${items.length} جلسة في المدى المحدد` : 'جارٍ التحميل…'}</p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((n) => (
            <button key={n} onClick={() => setDays(n)} className={days === n ? 'btn-primary' : 'btn-ghost'}>
              {n} يوم
            </button>
          ))}
        </div>
      </div>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {flash ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-4 py-3 text-sm text-ok">{flash}</div> : null}
      {items === null && !error ? <div className="card"><Spinner /></div> : null}
      {items && items.length === 0 ? <Empty>مفيش جلسات في المدى المحدد.</Empty> : null}

      <div className="space-y-4">
        {groups.map(([key, rows]) => (
          <section key={key} className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3" style={{ borderColor: 'var(--line)' }}>
              <h2 className="h-title">{fullDate(rows[0].startsAt)}</h2>
              <span className="muted">{rows.length} جلسة</span>
            </div>
            <div className="tl">
              {rows.map((s) => (
                <div key={s.id} className="tl-row">
                  <div className="tl-time">{t(s.startsAt)}</div>
                  <div className="tl-body">
                    <div className="font-semibold">
                      <Link href={`/cases/view?id=${s.caseId}`} className="text-navy hover:text-gold">
                        قضية {s.caseNumber} / {s.caseYear}
                      </Link>
                      {s.subject ? <span className="muted"> — {s.subject}</span> : null}
                    </div>
                    <div className="muted mt-0.5">
                      {s.clientName ?? '—'}
                      {s.courtName ? ` · ${s.courtName}` : ''}
                      {s.lawyerName ? ` · ${s.lawyerName}` : ''}
                    </div>
                    {s.status === 'SCHEDULED' ? (
                      <DecisionForm
                        sessionId={s.id}
                        onDone={(res) => {
                          setFlash(
                            `تم تسجيل قرار الجلسة · حالة القضية: ${STATUS_LABEL[res.caseStatus] ?? res.caseStatus}` +
                              (res.nextSessionId ? ' · الجلسة الجديدة اتسجلت في الأجندة' : ''),
                          );
                          load();
                        }}
                      />
                    ) : null}
                  </div>
                  <div className="shrink-0 self-center text-xs text-slate-400">{d(s.startsAt)}</div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
