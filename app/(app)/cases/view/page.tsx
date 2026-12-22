'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CASE_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorText, tryApi } from '@/lib/api';
import { asset } from '@/lib/base';
import { d, dt, money, t } from '@/lib/format';
import { arNum, daysLeftText } from '@/lib/ar';
import { Empty, Section, Spinner, StatusBadge } from '@/components/ui';
import { Badge } from '@/components/ds';
import { DownloadButton } from '@/components/DownloadButton';
import { CancelSession } from '@/components/CancelSession';
import { DecisionForm } from '@/components/DecisionForm';
import { eventStatusLabel, needsResult, sessionStatusLabel } from '@/lib/sessionDecision';
import { CaseExperts } from '@/components/CaseExperts';
import { counted } from '@/lib/ar';
import { CaseTimeline } from '@/components/CaseTimeline';
import { CaseZipButton } from '@/components/CaseZipButton';
import { CaseLegalState } from '@/components/CaseLegalState';
import { StatusForm } from '@/components/StatusForm';
import { UploadForm } from '@/components/UploadForm';
import { CaseArchive } from '@/components/CaseArchive';
import { CaseExportButton } from '@/components/CaseExportButton';
import { CaseDecisions, type CaseDecision } from '@/components/CaseDecisions';
import { Slot } from '@/components/slots';
import { signState, type SignFields } from '@/lib/doc-sign';
import { textStatusBadge } from '@/lib/text-status';

type Party = { id: string; name: string; role: 'CLIENT' | 'OPPONENT'; legalCapacity?: string | null; isPrimary?: boolean; notes?: string | null };

type CaseJudgment = {
  id: string;
  judgmentDate: string;
  type: string;
  details: string;
  degree?: string | null;
  appealCount: number;
};

type CaseDeadline = {
  id: string;
  procedureKey: string;
  procedureNameAr?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  reviewStatus?: string | null;
  daysLeft?: number | null;
  actionTakenAt?: string | null;
  actionReference?: string | null;
  dateAuthoritative?: boolean | null;
};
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
  decisionType?: string | null;
  conflictOverridden?: boolean | null;
  conflictOverrideReason?: string | null;
  conflictOverrideAt?: string | null;
  conflictOverrideBy?: string | null;
  needsResult?: boolean;
  decisions?: CaseDecision[] | null;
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
  // نفس حقل الأرشيف: حالة استخراج النص. المحامي بيبص على مستندات القضية أكتر
  // من الأرشيف، والمعلومة كانت في شاشة واحدة بس.
  textStatus?: string | null;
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
    // The server's own reading of what the case needs next, and the last thing
    // that actually happened on it. Both are shown as the server wrote them.
    nextRequiredActionComputed?: string | null;
    lastAction?: { kind?: string | null; at?: string | null; label?: string | null; detail?: string | null } | null;
    notes?: string | null;
    courtName?: string | null;
    categoryName?: string | null;
    responsibleLawyerName?: string | null;
    responsibleLawyerId?: string | null;
    clientName?: string | null;
    courtAddress?: string | null;
    courtMapUrl?: string | null;
    circuitName?: string | null;
    courtBuilding?: string | null;
    courtroom?: string | null;
  };
  parties: Party[];
  sessions: Session[];
  lawyers: Array<{ role: string; name: string }>;
};

const ROLE_LABEL: Record<string, string> = { RESPONSIBLE: 'المحامي المسؤول', LEAD: 'المحامي المسؤول', ASSISTANT: 'محامٍ مساعد', ON_HEARING: 'ظهر على جلسات القضية' };

// A past session with no decision is exactly what the «جلسات فاتت بدون نتيجة»
// bookmark points at, so the form has to be here for it, not only for a session
// that is still scheduled.


function CaseInner() {
  const sp = useSearchParams();
  const id = sp.get('id') ?? '';
  const [data, setData] = useState<CaseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  // تعديل فريق القضية: قايمة المحامين النشطين، والاختيار، وحالة الحفظ.
  // الطعن قضية تانية مربوطة بالأصل (`Case.parentCaseId`). الـAPI بيعملها في خطوة واحدة
  // (`POST /api/cases/:id/legal/appeal-link` بالوضع create)، والشاشة دي ماكانتش بتستدعيه خالص —
  // فصفحة الطعون كانت بتقول «الطعن بيتسجل من صفحة القضية» والقضية مفيهاش أي زرار.
  const [appealNumber, setAppealNumber] = useState('');
  const [appealYear, setAppealYear] = useState('');
  const [appealBusy, setAppealBusy] = useState(false);
  const [appealMsg, setAppealMsg] = useState<string | null>(null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamUsers, setTeamUsers] = useState<Array<{ id: string; name: string }>>([]);
  const [teamPick, setTeamPick] = useState<string[]>([]);
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamMsg, setTeamMsg] = useState<string | null>(null);
  // قايمة الفريق فاضية بعد فشل طلب = شيت مالوش لازمة، والمستخدم فاكر إن المكتب
  // مالوش محامين. بنقولها، وبنقفل الحفظ لأنه مش هيعمل اللي اتفتح عشانه.
  const [teamUsersErr, setTeamUsersErr] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  // فشل قسم واحد في القضية مش «مفيش»: كل قسم بيسجّل فشله ويعرضه.
  const [docsFailed, setDocsFailed] = useState(false);
  const [judgmentsFailed, setJudgmentsFailed] = useState(false);
  const [deadlinesFailed, setDeadlinesFailed] = useState(false);
  const [deadlines, setDeadlines] = useState<CaseDeadline[] | null>(null);
  // The judgment is the sentence the office exists to produce. It is read from
  // the case's own legal file, so nobody has to know a URL to see it.
  const [judgments, setJudgments] = useState<CaseJudgment[] | null>(null);
  // A notification about a deadline opens this page on that deadline. The hash
  // is the only thing carrying it, so the row is marked and brought into view.
  const [pinned, setPinned] = useState<string | null>(null);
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
      setDocsFailed(false);
      setJudgmentsFailed(false);
      setDeadlinesFailed(false);
      const dres = await tryApi<{ items: Doc[] }>(`/documents?caseId=${id}`);
      setDocs(dres.value?.items ?? []);
      setDocsFailed(!dres.ok);
      const dlres = await tryApi<{ items: CaseDeadline[] }>(`/deadlines?caseId=${id}&limit=50`);
      setDeadlines(dlres.value?.items ?? []);
      setDeadlinesFailed(!dlres.ok);
      const legal = await tryApi<{ judgments?: CaseJudgment[] }>(`/cases/${id}/legal`);
      setJudgments(legal.value?.judgments ?? []);
      setJudgmentsFailed(!legal.ok);
    } catch (e) {
      // Never leave the previously loaded case on screen under an error banner.
      setData(null);
      setDocs(null);
      setError(errorText(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!deadlines) return;
    function applyHash() {
      const h = typeof window === 'undefined' ? '' : window.location.hash;
      const target = h.startsWith('#deadline-') ? decodeURIComponent(h.slice('#deadline-'.length)) : null;
      setPinned(target);
      if (target) {
        const el = document.getElementById(`deadline-${target}`);
        if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [deadlines]);

  async function openTeam() {
    setTeamMsg(null);
    setTeamOpen(true);
    if (teamUsers.length === 0) {
      const users = await api<Array<{ id: string; fullNameAr?: string; name?: string; roles?: string[]; isActive?: boolean }>>('/users?limit=500').catch(() => {
        setTeamUsersErr('تعذّر تحميل قايمة المحامين — مش هينفع تعدّل الفريق دلوقتي. اقفل وجرّب تاني.');
        return null;
      });
      if (users === null) return;
      setTeamUsersErr(null);
      const rows = Array.isArray(users) ? users : [];
      setTeamUsers(
        rows
          .filter((u) => u.isActive !== false && (u.roles ?? []).some((x: string) => x === 'LAWYER' || x === 'ADMIN'))
          .map((u) => ({ id: u.id, name: u.fullNameAr ?? u.name ?? '' }))
      );
    }
    // المسؤول الحالي جزء من الفريق دايمًا، ومش بيتشال من هنا.
    const ids = (data?.lawyers ?? []).map((l: any) => l.userId).filter(Boolean) as string[];
    setTeamPick(Array.from(new Set([data?.case?.responsibleLawyerId ?? '', ...ids].filter(Boolean) as string[])));
  }

  async function saveTeam() {
    if (!data) return;
    const lead = data.case.responsibleLawyerId;
    if (!lead) {
      setTeamMsg('القضية بلا محامي مسؤول — عيّن مسؤولًا من «تعديل» الأول.');
      return;
    }
    if (!teamPick.includes(lead)) {
      setTeamMsg('المحامي المسؤول لازم يفضل في الفريق.');
      return;
    }
    setTeamBusy(true);
    setTeamMsg(null);
    try {
      await api(`/cases/${data.case.id}`, { method: 'PATCH', body: { lawyerIds: teamPick } });
      // الخادم هو اللي بيحكم: بنقرا القضية تاني ونعرض اللي رجع.
      const after = await api<CaseDetail>(`/cases/${data.case.id}`);
      setData(after);
      setTeamOpen(false);
      setTeamMsg(null);
    } catch (e) {
      setTeamMsg(errorText(e));
    } finally {
      setTeamBusy(false);
    }
  }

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
        <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div>
      </div>
    );
  }
  if (!data) return <div className="card"><Spinner /></div>;

  const c = data.case;
  const clients = data.parties.filter((p) => p.role === 'CLIENT');
  const opponents = data.parties.filter((p) => p.role === 'OPPONENT');
  // A responsible lawyer is a fact about the case, not a deduction from who
  // happened to attend a hearing. When none is recorded the line stays «—», and
  // the lawyers named on hearings are listed separately, labelled as such.
  const lead =
    data.case.responsibleLawyerName ??
    data.lawyers.find((l) => l.role === 'RESPONSIBLE' || l.role === 'LEAD')?.name ??
    null;
  const lastAction = data.case.lastAction ?? null;
  const lastActionText = lastAction?.label
    ? `${lastAction.label}${lastAction.detail ? ` — ${lastAction.detail}` : ''}${lastAction.at ? ` (${d(lastAction.at)})` : ''}`
    : '—';
  const hearingLawyers = data.lawyers.filter((l) => l.role === 'ON_HEARING');
  const teamLawyers = data.lawyers.filter((l) => l.role !== 'ON_HEARING');
  // A session left as SCHEDULED after its date has passed is stale data; the
  // next session is the earliest one that is still ahead.
  const nextSession = scheduled.find((s) => +new Date(s.startsAt) >= Date.now()) ?? scheduled[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--text)]">قضية {c.caseNumber}/{c.caseYear}</h1>
            <StatusBadge status={c.status} label={c.statusLabel ?? undefined} />
          </div>
          <p className="muted mt-1">
            {c.clientName ?? (clients.map((x) => x.name).join('، ') || '—')}
            {c.categoryName ? ` — ${c.categoryName}` : ''}
            {c.courtName ? ` — ${c.courtName}` : ''}
          </p>
          <p className="mt-1 text-xs text-[var(--text-subtle)]">رقم الملف الداخلي: {c.internalNumber ?? '—'} — تاريخ القيد: {d(c.registeredAt)}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/cases" className="btn-ghost">كل القضايا</Link>
          <Link href="/calendar" className="btn-ghost">الأجندة</Link>
          <Link href={`/cases/edit/?id=${encodeURIComponent(c.id)}`} className="btn-gold">تعديل القضية</Link>
        </div>
      </div>

      {flash ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">{flash}</div> : null}

      <div className="gap-4 lg:grid-cols-3 grid">
        <div className="card card-pad lg:col-span-2">
          <h2 className="h-title mb-3">البيانات الأساسية</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            {[
              ['تاريخ القيد', d(c.registeredAt)],
              ['المحكمة', c.courtName ?? '—'],
              ['الدائرة', c.circuitName ?? '—'],
              ['المبنى', c.courtBuilding ?? '—'],
              ['قاعة الجلسة', c.courtroom ?? '—'],
              ['المحامي المسؤول', lead ?? '—'],
              ['قيمة المطالبة', c.claimAmount ? `${money(c.claimAmount)} ج.م` : '—'],
              ['الجلسة القادمة', nextSession ? dt(nextSession.startsAt) : '—'],
              ['آخر إجراء', lastActionText],
              ['التصنيف', c.categoryName ?? '—'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-[var(--text-subtle)]">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 space-y-2 text-sm">
            <div><span className="text-xs text-[var(--text-subtle)]">الموضوع: </span>{c.subject ?? '—'}</div>
            {c.claims ? <div><span className="text-xs text-[var(--text-subtle)]">الطلبات: </span>{c.claims}</div> : null}
            {c.nextRequiredAction ? (
              <div className="rounded-lg bg-[var(--warning-bg)] p-2 text-[var(--warning-ink)]"><span className="text-xs">المطلوب قبل الجلسة: </span>{c.nextRequiredAction}</div>
            ) : null}
            {c.notes ? <div className="text-[var(--text-muted)]"><span className="text-xs text-[var(--text-subtle)]">ملاحظات: </span>{c.notes}</div> : null}
            {c.courtAddress ? <div className="text-xs text-[var(--text-muted)]">عنوان المحكمة: {c.courtAddress}</div> : null}
            {/* الخريطة رابط للخادم: courtMapUrl بيجي من الخادم، ومفيش لوجو ولا خريطة مرسومة هنا. */}
            {c.courtMapUrl ? (
              <div className="text-xs">
                <a href={c.courtMapUrl} target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent-ink)] hover:underline">
                  موقع المحكمة على الخريطة ↗
                </a>
              </div>
            ) : null}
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
                    {p.legalCapacity ? <span className="text-xs text-[var(--text-subtle)]"> — {p.legalCapacity}</span> : null}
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
                    {p.legalCapacity ? <span className="text-xs text-[var(--text-subtle)]"> — {p.legalCapacity}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card card-pad">
            <h2 className="h-title mb-2">تغيير المرحلة الحالية</h2>
            <StatusForm caseId={c.id} current={c.status} onDone={load} />
          </div>

          <CaseLegalState caseId={c.id} data={c as unknown as import('@/components/CaseLegalState').LegalState} onDone={load} />

          <CaseArchive caseId={c.id} status={c.status} onDone={load} />

          {/* case-detail:panels — other modules mount their panels here; nothing else to edit */}
          <Slot slot="case-detail:panels" props={{ caseId: c.id, case: c }} />

          <div className="card card-pad">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="h-title">فريق القضية</h2>
              <button type="button" className="btn-ghost text-xs" onClick={() => (teamOpen ? setTeamOpen(false) : openTeam())}>
                {teamOpen ? 'إلغاء' : 'تعديل الفريق'}
              </button>
            </div>

            {teamOpen ? (
              <div className="mb-3 space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                <p className="text-[var(--text-muted)]">اختار المحامين اللي شغالين على القضية. المسؤول بيفضل موجود دايمًا.</p>
                {teamUsersErr ? (
                  <p className="rounded-md border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[var(--warning-ink)]">
                    {teamUsersErr}
                  </p>
                ) : null}
                <ul className="space-y-1">
                  {teamUsers.map((u) => {
                    const lead = u.id === c.responsibleLawyerId;
                    const checked = teamPick.includes(u.id);
                    return (
                      <li key={u.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked || lead}
                          disabled={lead}
                          onChange={(e) =>
                            setTeamPick((cur) => (e.target.checked ? [...cur, u.id] : cur.filter((x) => x !== u.id)))
                          }
                        />
                        <span>{u.name || u.id}</span>
                        {lead ? <span className="text-[11px] text-[var(--text-subtle)]">— المسؤول</span> : null}
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-primary text-xs" disabled={teamBusy || !!teamUsersErr} onClick={saveTeam}>
                    {teamBusy ? '…' : 'حفظ الفريق'}
                  </button>
                  {teamMsg ? <span className="font-semibold text-danger">{teamMsg}</span> : null}
                </div>
              </div>
            ) : null}
            {data.lawyers.length === 0 ? <div className="muted">—</div> : (
              <ul className="space-y-1 text-sm">
                {teamLawyers.map((l, i) => (
                  <li key={`${l.name}-${i}`} className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{l.name}</span>
                    <span className="text-xs text-[var(--text-subtle)]">{ROLE_LABEL[l.role] ?? l.role}</span>
                  </li>
                ))}
              </ul>
            )}

            {hearingLawyers.length > 0 ? (
              <div className="mt-3">
                <div className="text-xs text-[var(--text-subtle)]">محامو الجلسات</div>
                <ul className="mt-1 space-y-1 text-sm">
                  {hearingLawyers.map((l, i) => (
                    <li key={`h-${l.name}-${i}`} className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{l.name}</span>
                      <span className="text-xs text-[var(--text-subtle)]">{ROLE_LABEL[l.role] ?? l.role}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-[11px] text-[var(--text-subtle)]">هذه الأسماء من جلسات القضية، وليست محاميًا مسؤولًا مسجلًا.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <Section
        title={docsFailed ? 'المستندات' : `المستندات (${(docs ?? []).length})`}
        action={
          <div className="flex items-center gap-2">
            <CaseZipButton caseId={c.id} caseNumber={c.caseNumber} />
            <CaseExportButton caseId={c.id} />
          </div>
        }
      >
        <UploadForm caseId={c.id} onDone={load} />
        {docs === null ? <Spinner /> : docsFailed ? (
          <Empty>تعذّر تحميل مستندات القضية — القسم ده مش عارف فيه مستندات ولا لأ.</Empty>
        ) : docs.length === 0 ? (
          <Empty>لا توجد مستندات مرفوعة لهذه القضية.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>المستند</th><th>الحجم</th><th>رفعه</th><th>التاريخ</th><th>التوقيع</th><th /></tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td className="font-semibold">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {doc.title}
                        {(() => {
                          const b = textStatusBadge(doc.textStatus);
                          return b ? (
                            <span title={b.hint}>
                              <Badge tone={b.tone}>{b.label}</Badge>
                            </span>
                          ) : null;
                        })()}
                      </span>
                      <span className="block text-xs text-[var(--text-subtle)]">{doc.fileName}{doc.version > 1 ? ` — إصدار ${doc.version}` : ''}</span>
                    </td>
                    <td className="whitespace-nowrap text-xs">{Math.max(1, Math.round(doc.byteSize / 1024))} ك.ب</td>
                    <td className="text-xs">{doc.uploadedByName ?? '—'}</td>
                    <td className="whitespace-nowrap text-xs">{d(doc.uploadedAt)}</td>
                    <td className="whitespace-nowrap text-xs">
                      {/* حالة التوقيع من نفس صف القايمة: مفيش توقيع / مستني فلان / موقّع. */}
                      {/* الحالة من صف الـAPI: isSigned / signedAt / pendingSigner.
                          لو الحقل مش موجود تبقى «—»، مش «مفيش توقيع». */}
                      {(() => {
                        const st = signState(doc as SignFields);
                        if (st.kind === 'unknown') return <span className="text-[var(--text-subtle)]">—</span>;
                        if (st.kind === 'signed')
                          return (
                            <span className="font-semibold text-ok">
                              موقّع
                              {st.at ? <span className="block text-[11px] font-normal text-[var(--text-subtle)]">{d(st.at)}</span> : null}
                            </span>
                          );
                        if (st.kind === 'pending') return <span>{st.label}</span>;
                        return <span className="text-[var(--text-subtle)]">مفيش توقيع</span>;
                      })()}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <DownloadButton documentId={doc.id} fileName={doc.fileName} />
                        <a className="btn-ghost" href={asset(`/documents/sign/?id=${encodeURIComponent(doc.id)}&name=${encodeURIComponent(doc.fileName ?? '')}`)}>
                          توقيع
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <CaseExperts caseId={c.id} />

      <Section title="تاريخ القضية" action={<span className="text-xs text-[var(--text-subtle)]">كل حدث بتاريخه في مكان واحد</span>}>
        <CaseTimeline
          createdAt={(c as { createdAt?: string | null }).createdAt ?? null}
          pronouncementDate={(c as { pronouncementDate?: string | null }).pronouncementDate ?? null}
          reservedForJudgmentAt={(c as { reservedForJudgmentAt?: string | null }).reservedForJudgmentAt ?? null}
          pronouncementExtendedTo={(c as { pronouncementExtendedTo?: string | null }).pronouncementExtendedTo ?? null}
          pronouncementExtensionReason={(c as { pronouncementExtensionReason?: string | null }).pronouncementExtensionReason ?? null}
          suspendedAt={(c as { suspendedAt?: string | null }).suspendedAt ?? null}
          suspendedUntil={(c as { suspendedUntil?: string | null }).suspendedUntil ?? null}
          suspensionReason={(c as { suspensionReason?: string | null }).suspensionReason ?? null}
          sessions={sessions.map((s) => ({ id: s.id, startsAt: s.startsAt, status: s.status, decisionType: s.decisionType ?? null, courtName: s.courtName ?? null }))}
          deadlines={deadlines ?? []}
          documents={docs ?? []}
          judgments={judgments ?? []}
        />
      </Section>

      <Section title="سجل الجلسات" action={<span className="text-xs text-[var(--text-subtle)]">{arNum(scheduled.length)} قادمة — {arNum(history.length)} سابقة</span>}>
        {scheduled.length === 0 && history.length === 0 ? <Empty>لا توجد جلسات مسجلة لهذه القضية.</Empty> : null}

        {scheduled.map((s) => (
          <div key={s.id} id={`session-${s.id}`} className="mb-3 rounded-xl border border-[color-mix(in_srgb,var(--brand-gold)_40%,transparent)] bg-[var(--warning-bg)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[var(--text)]">جلسة قادمة — {dt(s.startsAt)}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {s.courtName ?? c.courtName ?? '—'}
                  {s.lawyerName ? ` — ${s.lawyerName}` : ''}
                </div>
              </div>
              <span className="badge bg-[var(--warning-bg)] text-[var(--warning-ink)]">بانتظار النتيجة</span>
            </div>
            {s.nextRequiredAction ? <div className="mt-2 text-xs text-[var(--text-muted)]">المطلوب: {s.nextRequiredAction}</div> : null}
            {s.conflictOverridden ? (
              <div className="mt-1 text-xs text-[var(--warning-ink)]">
                اتسجلت رغم تعارض المواعيد — {s.conflictOverrideReason ?? 'بدون سبب مسجل'}
              </div>
            ) : null}
            <div className="mt-2">
              <CancelSession sessionId={s.id} status={s.status} hasDecision={(s.decisions ?? []).length > 0} onDone={load} />
            </div>
            <DecisionForm
              sessionId={s.id}
              onDone={(res) => {
                // A decision that leaves the case status alone sends none, and
                // «حالة القضية: null» is not a sentence anyone should read.
                const status = res.caseStatus ? label(CASE_STATUS, res.caseStatus) : null;
                setFlash(
                  `تم تسجيل قرار الجلسة` +
                    (status ? ` — المرحلة الحالية: ${status}` : '') +
                    (res.nextSessionId ? ' — الجلسة القادمة اتسجلت في الأجندة' : ''),
                );
                load();
              }}
            />
          </div>
        ))}

        <div className="space-y-2">
          {history.map((s) => (
            <div key={s.id} id={`session-${s.id}`} className="rounded-lg border border-[var(--border)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold">{d(s.startsAt)} — {t(s.startsAt)}</div>
                <div className="flex items-center gap-2 text-xs">
                  {eventStatusLabel(s.eventStatus) ? (
                    <span className="badge bg-[var(--surface-sunken)] text-[var(--text)]">التقويم: {eventStatusLabel(s.eventStatus)}</span>
                  ) : null}
                  <span className={`badge ${s.status === 'MISSED' || needsResult(s) ? 'bg-[var(--danger-bg)] text-danger' : 'bg-[var(--success-bg)] text-ok'}`}>
                    {needsResult(s)
                      ? s.status === 'MISSED'
                        ? 'لم تُعقد — بدون نتيجة'
                        : 'بانتظار النتيجة'
                      : sessionStatusLabel(s.status)}
                  </span>
                  {/* Once the result is recorded the session leaves the missed
                      bookmark, so the office not attending has to stay visible here. */}
                  {s.attendanceStatus === 'NOT_ATTENDED' ? <span className="badge bg-[var(--danger-bg)] text-danger" title="اتسجل إن محدش من المكتب حضر الجلسة">
                    لم يحضر أحد من المكتب
                  </span> : null}
                </div>
              </div>
              {s.whatHappened ? <div className="mt-1 text-xs text-[var(--text-muted)]">{s.whatHappened}</div> : null}
              {s.nextRequiredAction ? <div className="mt-1 text-xs text-[var(--text-muted)]">المطلوب: {s.nextRequiredAction}</div> : null}
              {s.conflictOverridden ? (
                <div className="mt-1 text-xs text-[var(--warning-ink)]">
                  اتعمل بقرار من {s.conflictOverrideBy ?? 'المكتب'} رغم تعارض المواعيد{s.conflictOverrideReason ? ` — السبب: ${s.conflictOverrideReason}` : ''}
                  {s.conflictOverrideAt ? ` (${d(s.conflictOverrideAt)})` : ''}
                </div>
              ) : null}
              {needsResult(s) ? (
                <div className="mt-2">
                  <p className="text-xs text-[var(--warning-ink)]">لم تُسجَّل نتيجة لهذه الجلسة.</p>
                  <DecisionForm
                    sessionId={s.id}
                    defaultAttendance="NOT_ATTENDED"
                    onDone={(res) => {
                      const status = res.caseStatus ? label(CASE_STATUS, res.caseStatus) : null;
                      setFlash(`تم تسجيل نتيجة الجلسة${status ? ` — حالة القضية: ${status}` : ''}`);
                      load();
                    }}
                  />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Section>

      <Section
        title={judgmentsFailed ? 'الأحكام' : `الأحكام (${(judgments ?? []).length})`}
        action={<Link className="text-xs font-semibold text-gold" href={`/judgments/?caseId=${encodeURIComponent(id ?? '')}`}>سجل الأحكام والطعون ←</Link>}
      >
        {judgments === null ? (
          <Spinner />
        ) : judgmentsFailed ? (
          <Empty>تعذّر تحميل أحكام القضية — القسم ده مش عارف فيه أحكام ولا لأ.</Empty>
        ) : judgments.length === 0 ? (
          <Empty>لا توجد أحكام مسجلة على هذه القضية بعد.</Empty>
        ) : (
          <div className="space-y-2">
            {judgments.map((j) => (
              <div key={j.id} className="rounded-lg border border-[var(--border)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text)]">{j.type}{j.degree ? ` — ${j.degree}` : ''}</span>
                  <span className="text-xs text-[var(--text-muted)]">{d(j.judgmentDate)}</span>
                </div>
                <div className="muted mt-1 text-xs">منطوق الحكم</div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]/85">{j.details}</p>
                {j.appealCount > 0 ? <p className="mt-1 text-xs text-[var(--text)]/50">عليه {counted(j.appealCount, { one: 'طعن مسجل', two: 'طعنين مسجلين', few: 'طعون مسجلة', many: 'طعن مسجل' })}.</p> : null}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="تسجيل طعن" action={<Link className="text-xs font-semibold text-gold" href="/appeals">كل الطعون ←</Link>}>
        <p className="muted mb-2 text-xs">
          الطعن بيتسجل كقضية جديدة مربوطة بالقضية دي، وبياخد محكمتها وتصنيفها والمحامي المسؤول عنها.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="block text-xs font-semibold" htmlFor="appeal-number">رقم قضية الطعن</label>
            <input
              id="appeal-number"
              className="input mt-1"
              value={appealNumber}
              onChange={(e) => setAppealNumber(e.target.value)}
              placeholder="مثال: 1234"
              maxLength={40}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold" htmlFor="appeal-year">السنة</label>
            <input
              id="appeal-year"
              className="input mt-1"
              style={{ maxWidth: 110 }}
              value={appealYear}
              onChange={(e) => setAppealYear(e.target.value)}
              placeholder="2026"
              inputMode="numeric"
              maxLength={4}
            />
          </div>
          <button
            type="button"
            className="btn btn-gold"
            disabled={appealBusy || !appealNumber.trim()}
            onClick={async () => {
              setAppealBusy(true);
              setAppealMsg(null);
              try {
                // المسار الحقيقي `/legal/link` مش `appeal-link` — و`relationKind` إلزامي،
                // الـAPI بيرفض من غيره «نوع الطعن غير صالح».
                const res = await api<{ childCaseId?: string }>(`/cases/${id}/legal/link`, {
                  method: 'POST',
                  body: {
                    mode: 'create',
                    relationKind: 'APPEAL',
                    caseNumber: appealNumber.trim(),
                    ...(appealYear.trim() ? { caseYear: Number(appealYear.trim()) } : {}),
                  },
                });
                setAppealNumber('');
                setAppealYear('');
                setFlash(`تم تسجيل الطعن${res?.childCaseId ? '' : ''} — القضية اتقررت في سجل الطعون.`);
                load();
              } catch (e) {
                setAppealMsg(errorText(e));
              } finally {
                setAppealBusy(false);
              }
            }}
          >
            {appealBusy ? 'بيتسجل…' : 'سجّل الطعن'}
          </button>
        </div>
        {appealMsg ? <p className="mt-2 text-sm text-danger" role="alert">{appealMsg}</p> : null}
      </Section>

      <Section
        title={deadlinesFailed ? 'المواعيد القانونية' : `المواعيد القانونية (${(deadlines ?? []).length})`}
        action={<Link className="text-xs font-semibold text-gold" href="/deadlines">كل المواعيد ←</Link>}
      >
        {deadlines === null ? (
          <Spinner />
        ) : deadlinesFailed ? (
          <Empty>تعذّر تحميل مواعيد القضية — القسم ده مش عارف فيها مواعيد ولا لأ.</Empty>
        ) : deadlines.length === 0 ? (
          <Empty>لا توجد مواعيد قانونية مسجلة على هذه القضية.</Empty>
        ) : (
          <div className="space-y-2">
            {deadlines.map((dl) => {
              const done = Boolean(dl.actionTakenAt);
              const isPinned = pinned === dl.id;
              return (
                <div
                  key={dl.id}
                  id={`deadline-${dl.id}`}
                  className={`rounded-lg border p-3 ${isPinned ? 'border-gold bg-[var(--warning-bg)] ring-2 ring-gold/40' : 'border-[var(--border)]'}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold">
                      {dl.procedureNameAr ?? dl.procedureKey}
                      {isPinned ? <span className="ms-2 rounded border border-gold px-2 py-0.5 text-[11px] text-[var(--warning-ink)]">الميعاد الوارد في التنبيه</span> : null}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {dl.endDate ? `ينتهي ${d(dl.endDate)}` : 'التاريخ لم يُحسب بعد'}
                      {!done && typeof dl.daysLeft === 'number' ? ` — ${daysLeftText(dl.daysLeft)}` : ''}
                    </div>
                  </div>
                  {done ? (
                    <p className="mt-1 text-sm text-[var(--success-ink)]">
                      نُفّذ في {d(dl.actionTakenAt!)} {dl.actionReference ? `— مرجع ${dl.actionReference}` : ''}، وتذكيره موقوف.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {dl.dateAuthoritative === false ? 'التاريخ محسوب من قاعدة لسه محتاجة اعتماد — ' : ''}
                      <Link className="font-semibold text-gold" href="/deadlines">
                        افتح صفحة المواعيد للمراجعة أو الإيداع ←
                      </Link>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="القرارات" action={<span className="text-xs text-[var(--text-subtle)]">سلسلة القرارات لكل جلسة — الأحدث بيحل محل الأقدم</span>}>
        <CaseDecisions sessions={sessions} onDone={load} />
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
