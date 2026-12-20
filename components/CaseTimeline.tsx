'use client';

// A88 — الخط الزمني لملف القضية: كل حدث بتاريخه في مكان واحد.
// المصادر: الجلسات، المواعيد، المستندات، الأحكام، وفتح القضية. مفيش حدث مخترع:
// كل صف بيقول مصدره، ولو التاريخ مش موجود الصف مايتعرضش بدل ما يتحط تاريخ غلط.

import { useMemo } from 'react';
import { DECISION_TYPE, label } from '@/lib/enums';
import { d } from '@/lib/format';

export type TimelineSession = { id: string; startsAt: string; status: string; decisionType?: string | null; courtName?: string | null };
export type TimelineDeadline = { id: string; endDate?: string | null; procedureNameAr?: string | null; reviewStatus?: string | null };
export type TimelineDoc = { id: string; title?: string | null; name?: string | null; createdAt?: string | null };
export type TimelineJudgment = { id: string; judgmentDate?: string | null; type?: string | null };

type Event = { key: string; date: string; kind: string; title: string; detail?: string | null; tone: string };

const SESSION_STATUS: Record<string, string> = {
  SCHEDULED: 'مجدولة',
  COMPLETED: 'تمت',
  MISSED: 'لم تُحضَر',
  CANCELLED: 'ملغاة',
  POSTPONED: 'مؤجلة',
};

export function CaseTimeline({
  createdAt,
  pronouncementDate,
  reservedForJudgmentAt,
  pronouncementExtendedTo,
  pronouncementExtensionReason,
  suspendedAt,
  suspendedUntil,
  suspensionReason,
  sessions,
  deadlines,
  documents,
  judgments,
}: {
  createdAt?: string | null;
  pronouncementDate?: string | null;
  reservedForJudgmentAt?: string | null;
  pronouncementExtendedTo?: string | null;
  pronouncementExtensionReason?: string | null;
  suspendedAt?: string | null;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  sessions: TimelineSession[];
  deadlines: TimelineDeadline[];
  documents: TimelineDoc[];
  judgments: TimelineJudgment[];
}) {
  const events = useMemo<Event[]>(() => {
    const out: Event[] = [];
    if (createdAt) out.push({ key: 'case', date: createdAt, kind: 'قضية', title: 'فتح ملف القضية', tone: 'bg-[var(--brand-navy)]' });
    // أحداث الحجز والوقف: التاريخ بيعيش هنا حتى لو حقول الحالة اتفضّت بعد كده،
    // لأن سؤال المحامي «القضية دي اتوقفت قبل كده؟» إجابته في السجل مش في الحالة.
    if (reservedForJudgmentAt) out.push({ key: 'res', date: reservedForJudgmentAt, kind: 'حجز', title: 'حجز القضية للحكم', tone: 'bg-[var(--accent-strong)]' });
    if (pronouncementDate) out.push({ key: 'pron', date: pronouncementDate, kind: 'نطق', title: 'موعد النطق', tone: 'bg-[var(--accent)]' });
    if (pronouncementExtendedTo) {
      out.push({
        key: 'pronx',
        date: pronouncementExtendedTo,
        kind: 'مد أجل',
        title: 'مد أجل النطق',
        detail: pronouncementExtensionReason ? `السبب: ${pronouncementExtensionReason}` : null,
        tone: 'bg-[var(--accent-soft)]',
      });
    }
    if (suspendedAt) out.push({ key: 'susp', date: suspendedAt, kind: 'وقف', title: 'وقف القضية', detail: suspensionReason ?? null, tone: 'bg-[var(--warning)]' });
    if (suspendedUntil) out.push({ key: 'susp-end', date: suspendedUntil, kind: 'تعجيل', title: 'نهاية الوقف', tone: 'bg-[var(--warning)]' });
    for (const s of sessions) {
      out.push({
        key: `s-${s.id}`,
        date: s.startsAt,
        kind: 'جلسة',
        title: SESSION_STATUS[s.status] ?? 'جلسة',
        detail: [s.decisionType ? `قرار: ${label(DECISION_TYPE, s.decisionType)}` : null, s.courtName].filter(Boolean).join(' — ') || null,
        tone: s.status === 'MISSED' ? 'bg-danger' : s.status === 'SCHEDULED' ? 'bg-[var(--accent)]' : 'bg-[var(--success)]',
      });
    }
    for (const dl of deadlines) {
      if (!dl.endDate) continue;
      out.push({
        key: `d-${dl.id}`,
        date: dl.endDate,
        kind: 'ميعاد',
        title: dl.procedureNameAr ?? 'ميعاد قانوني',
        detail: dl.reviewStatus ? `المراجعة: ${dl.reviewStatus}` : null,
        tone: 'bg-[var(--warning)]',
      });
    }
    for (const doc of documents) {
      if (!doc.createdAt) continue;
      out.push({ key: `f-${doc.id}`, date: doc.createdAt, kind: 'مستند', title: doc.title ?? doc.name ?? 'مستند', detail: null, tone: 'bg-[var(--text-muted)]' });
    }
    for (const j of judgments) {
      if (!j.judgmentDate) continue;
      out.push({ key: `j-${j.id}`, date: j.judgmentDate, kind: 'حكم', title: j.type ?? 'حكم', detail: null, tone: 'bg-[var(--success)]' });
    }
    return out.sort((a, b) => +new Date(b.date) - +new Date(a.date));
  }, [createdAt, pronouncementDate, reservedForJudgmentAt, pronouncementExtendedTo, pronouncementExtensionReason, suspendedAt, suspendedUntil, suspensionReason, sessions, deadlines, documents, judgments]);

  if (events.length === 0) {
    return <p className="text-sm text-[var(--text-muted)]">مفيش أحداث على القضية لسه.</p>;
  }

  return (
    <div>
      <p className="mb-3 text-[11.5px] text-[var(--text-subtle)]">{events.length} حدث — الأحدث أولًا.</p>
      <ol className="relative ms-2 border-s border-[var(--border)] ps-4">
        {events.map((e) => (
          <li key={e.key} className="group relative pb-4 last:pb-0">
            <span className={`absolute -start-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${e.tone} ring-2 ring-[var(--surface)] transition-transform duration-200 group-hover:scale-125`} />
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-[12.5px] font-semibold tabular-nums text-[var(--text)]">{d(e.date)}</span>
              <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">{e.kind}</span>
              <span className="text-sm text-[var(--text)]">{e.title}</span>
            </div>
            {e.detail ? <p className="mt-0.5 text-[11.5px] text-[var(--text-subtle)]">{e.detail}</p> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
