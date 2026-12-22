'use client';

// The one search box, in the top bar of every screen. It calls GET /api/search?q=
// and answers with the server's own grouping (cases, clients) and counts. The server
// normalises Arabic and ranks an exact case number first (matchRank 0), so the panel
// shows which field matched instead of guessing why a row came back.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { CASE_FORMS, CLIENT_FORMS, DOC_FORMS, counted } from '@/lib/ar';

type CaseHit = {
  id: string;
  caseNumber: string;
  caseYear: number;
  internalNumber?: string | null;
  subject?: string | null;
  status?: string;
  statusLabel?: string | null;
  nextRequiredAction?: string | null;
  clientName?: string | null;
  courtName?: string | null;
  matchRank?: number;
  archived?: boolean;
  archivedAt?: string | null;
};

type ClientHit = {
  id: string;
  fileNumber?: string | null;
  fullName: string;
  clientType?: string;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  email?: string | null;
  governorate?: string | null;
  matchRank?: number;
  archived?: boolean;
};

type DocHit = {
  id: string;
  title?: string | null;
  fileName?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  caseYear?: number | null;
  matchedField?: string | null;
  matchRank?: number;
};

type SearchResult = {
  q?: string;
  normalized?: string;
  cases?: CaseHit[];
  clients?: ClientHit[];
  // Documents come back only for cases this user may see; a document on a case
  // they cannot see is not returned at all, so the panel never hides a title.
  documents?: DocHit[];
  counts?: { cases?: number; clients?: number; documents?: number };
  // One flat list across the three types, plus the trimmed dropdown rows. The
  // server marks `ambiguous` when the query cannot pick a single row by itself.
  results?: Choice[];
  choices?: Choice[];
  ambiguous?: boolean;
  // Set when the server capped the list; `totals` then holds the true counts.
  truncated?: boolean;
  totals?: { cases?: number; clients?: number; documents?: number };
};

type Choice = {
  type: 'case' | 'client' | 'document';
  id: string;
  label: string;
  secondary?: string | null;
  matchedField?: string | null;
  matchType?: 'exact' | 'prefix' | 'contains' | string | null;
  href?: string;
  sameNumberCount?: number;
  sameNameCount?: number;
  casesCount?: number;
  nationalIdLast4?: string | null;
  archived?: boolean;
};

// The server keeps archived records searchable and says so on the row. The chip
// is what stops a closed case from reading like a live one.
function ArchivedChip({ on }: { on?: boolean }) {
  if (!on) return null;
  return (
    <span className="rounded-full border px-2 py-0.5 text-[11px] font-semibold" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>
      مؤرشف
    </span>
  );
}

const TYPE_AR: Record<string, string> = { case: 'قضية', client: 'موكل', document: 'مستند' };
const MATCH_AR: Record<string, string> = { exact: 'بالظبط', prefix: 'من الأول', contains: 'جوه النص' };

// The API hands back its own paths (/clients/<id>); the site's screens are
// query-string routes, so the link is built here from type and id.
function pathFor(c: Choice): string {
  if (c.type === 'client') return `/clients/view/?id=${encodeURIComponent(c.id)}`;
  if (c.type === 'document') return `/documents/sign/?id=${encodeURIComponent(c.id)}&name=${encodeURIComponent(c.label ?? '')}`;
  return `/cases/view/?id=${encodeURIComponent(c.id)}`;
}

// Why a row is on the list at all: which field matched, and how.
function matchLine(c: Choice): string {
  const field = fieldLabel(c.matchedField);
  // A prefix match is the ordinary case; naming it on every row only widens the
  // badge, so it is spelled out only when the match is exact or sits mid-text.
  const how = c.matchType === 'exact' || c.matchType === 'contains' ? MATCH_AR[c.matchType] : null;
  return how ? `اتطابق على ${field} — ${how}` : `اتطابق على ${field}`;
}

// The counter that explains a repeated row, when there is one.
function repeatLine(c: Choice): string | null {
  if (c.type === 'case' && (c.sameNumberCount ?? 0) > 1) return `نفس الرقم على ${counted(c.sameNumberCount ?? 0, CASE_FORMS)}`;
  if (c.type === 'client' && (c.sameNameCount ?? 0) > 1) return `الاسم ده على ${counted(c.sameNameCount ?? 0, CLIENT_FORMS)}`;
  return null;
}

// The API names the matched field in English keys; the panel says it in Arabic.
const FIELD_AR: Record<string, string> = {
  title: 'عنوان المستند',
  fileName: 'اسم الملف',
  fileNameAr: 'اسم الملف',
  subject: 'موضوع القضية',
  caseNumber: 'رقم القضية',
  internalNumber: 'الرقم الداخلي',
  clientName: 'اسم الموكل',
  fullName: 'اسم الموكل',
  primaryPhone: 'التليفون',
  secondaryPhone: 'تليفون إضافي',
  fileNumber: 'رقم الملف',
  email: 'البريد',
  governorate: 'المحافظة',
  courtName: 'المحكمة',
};

function fieldLabel(key: string | null | undefined): string {
  if (!key) return 'مطابقة نصية';
  return FIELD_AR[key] ?? key;
}

function norm(s: string): string {
  return s
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .trim()
    .toLowerCase();
}

// Which field of the row matched, from the row's own values.
function caseField(hit: CaseHit, q: string): string {
  const n = norm(q);
  if (n && norm(String(hit.caseNumber)) === n) return 'رقم القضية';
  if (n && hit.internalNumber && norm(hit.internalNumber) === n) return 'الرقم الداخلي';
  if (n && hit.clientName && norm(hit.clientName).includes(n)) return 'اسم الموكل';
  if (n && hit.subject && norm(hit.subject).includes(n)) return 'موضوع القضية';
  if (n && hit.courtName && norm(hit.courtName).includes(n)) return 'المحكمة';
  return 'مطابقة نصية';
}

function clientField(hit: ClientHit, q: string): string {
  const n = norm(q);
  if (n && hit.primaryPhone && norm(hit.primaryPhone).includes(n)) return 'التليفون';
  if (n && hit.secondaryPhone && norm(hit.secondaryPhone).includes(n)) return 'تليفون إضافي';
  if (n && norm(hit.fullName).includes(n)) return 'اسم الموكل';
  if (n && hit.fileNumber && norm(hit.fileNumber) === n) return 'رقم الملف';
  if (n && hit.email && norm(hit.email).includes(n)) return 'البريد';
  if (n && hit.governorate && norm(hit.governorate).includes(n)) return 'المحافظة';
  return 'مطابقة نصية';
}

export function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Archived records stay searchable, but only when asked for — and then they carry
  // the «مؤرشف» chip. The default keeps a closed case out of a live search.
  const [showArchived, setShowArchived] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const seq = useRef(0);
  const router = useRouter();

  const run = useCallback(async (term: string) => {
    const mySeq = ++seq.current;
    setLoading(true);
    try {
      const res = await api<SearchResult>(
        `/search?q=${encodeURIComponent(term)}${showArchived ? '&includeArchived=true' : '&includeArchived=false'}`,
      );
      if (mySeq === seq.current) {
        setResult(res);
        setError(null);
      }
    } catch (e) {
      if (mySeq === seq.current) {
        setResult(null);
        setError(errorText(e));
      }
    } finally {
      if (mySeq === seq.current) setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }
    const t = setTimeout(() => void run(term), 250);
    return () => clearTimeout(t);
  }, [q, run]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const cases = useMemo(() => (Array.isArray(result?.cases) ? result!.cases! : []), [result]);
  const clients = useMemo(() => (Array.isArray(result?.clients) ? result!.clients! : []), [result]);
  const documents = useMemo(() => (Array.isArray(result?.documents) ? result!.documents! : []), [result]);
  const choices = useMemo<Choice[]>(() => {
    const list = Array.isArray(result?.choices) ? result!.choices! : Array.isArray(result?.results) ? result!.results! : [];
    // The trimmed `choices` rows drop the counters, so they are read back from
    // `results` by type and id: the chooser still has to say why a row repeats.
    const counters = new Map<string, Choice>();
    for (const r of Array.isArray(result?.results) ? result!.results! : []) {
      if (r && r.id && r.type) counters.set(`${r.type}:${r.id}`, r);
    }
    return list
      .filter((c) => c && c.id && c.type)
      .map((c) => {
        const full = counters.get(`${c.type}:${c.id}`);
        return full
          ? { ...c, sameNumberCount: c.sameNumberCount ?? full.sameNumberCount, sameNameCount: c.sameNameCount ?? full.sameNameCount, casesCount: c.casesCount ?? full.casesCount, nationalIdLast4: c.nationalIdLast4 ?? full.nationalIdLast4 }
          : c;
      });
  }, [result]);
  const ambiguous = result?.ambiguous === true && choices.length > 1;
  // A list that silently stops at twenty is what this flag exists to prevent.
  const totals = result?.totals;
  const trueTotal = totals
    ? (totals.cases ?? 0) + (totals.clients ?? 0) + (totals.documents ?? 0)
    : (result?.counts?.cases ?? 0) + (result?.counts?.clients ?? 0) + (result?.counts?.documents ?? 0);
  const hiddenCount = result?.truncated && trueTotal > choices.length ? trueTotal - choices.length : 0;
  const counts = result?.counts ?? { cases: cases.length, clients: clients.length, documents: documents.length };
  const total = (counts.cases ?? 0) + (counts.clients ?? 0) + (counts.documents ?? 0);
  const term = q.trim();

  return (
    <div ref={boxRef} className="relative w-full max-w-xl">
      <label className="sr-only" htmlFor="global-search">
        بحث
      </label>
      <input
        id="global-search"
        type="search"
        className="input w-full"
        placeholder="بحث عام في المكتب: قضية، موكل، مستند"
        value={q}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          // One row and no ambiguity: Enter goes to the record. Otherwise the
          // panel stays open so the lawyer picks instead of guessing.
          if (!ambiguous && choices.length === 1) {
            e.preventDefault();
            setOpen(false);
            router.push(pathFor(choices[0]));
          }
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
      />

      {open && term.length >= 2 ? (
        <div className="card absolute start-0 top-full z-40 mt-2 max-h-[70vh] w-[min(44rem,calc(100vw-1.5rem))] overflow-y-auto p-3 shadow-xl">
          {loading && !result ? <div className="muted text-sm">جارٍ البحث…</div> : null}
          {error ? <div role="alert" className="text-sm text-danger">{error}</div> : null}
          {!loading && !error && result ? (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2 muted text-xs">
                <label className="flex cursor-pointer items-center gap-1 rounded border border-[var(--border)] px-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                  />
                  <span>اعرض المؤرشف</span>
                </label>
                <span className="badge border border-[var(--border)]">{counted(counts.cases ?? 0, CASE_FORMS)}</span>
                <span className="badge border border-[var(--border)]">{counted(counts.clients ?? 0, CLIENT_FORMS)}</span>
                {documents.length > 0 || counts.documents ? <span className="badge border border-[var(--border)]">{counted(counts.documents ?? 0, DOC_FORMS)}</span> : null}
                {result.normalized && result.normalized !== result.q ? (
                  <span className="rounded bg-[var(--warning-bg)] px-2 py-0.5 text-[var(--warning-ink)]">اتبحث كمان عن: {result.normalized}</span>
                ) : null}
              </div>

              {total === 0 ? (
                <div className="muted text-sm">مفيش نتائج لـ «{term}».</div>
              ) : null}

              {ambiguous ? (
                <div className="mb-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="muted text-xs font-semibold">مقصود أنهي واحد؟</span>
                    <span className="text-[11px] text-[var(--text)]/50">اختار من {choices.length}</span>
                  </div>
                  <ul className="space-y-1">
                    {choices.map((c) => {
                      const repeat = repeatLine(c);
                      return (
                        <li key={`${c.type}-${c.id}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              router.push(pathFor(c));
                            }}
                            className="block w-full rounded-lg px-2 py-1.5 text-start hover:bg-white/10"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold">{c.label}</span>
                              <span className="flex items-center gap-1">
                                <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-navy)_15%,transparent)] px-2 py-0.5 text-[11px] text-[var(--text)]/70">{TYPE_AR[c.type] ?? c.type}</span>
                                <ArchivedChip on={c.archived} />
                                <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_50%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-ink">{matchLine(c)}</span>
                              </span>
                            </div>
                            {c.secondary ? <div className="muted text-xs">{c.secondary}</div> : null}
                            {repeat ? <div className="text-[11px] text-warn">{repeat}</div> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {hiddenCount > 0 ? (
                    <div className="mt-1 text-[11px] text-[var(--warning-ink)]">فيه {hiddenCount} نتايج كمان — كمّل الكتابة عشان تضيّق البحث.</div>
                  ) : null}
                </div>
              ) : null}

              {!ambiguous && cases.length > 0 ? (
                <div className="mb-3">
                  <div className="mb-1 muted text-xs font-semibold">القضايا</div>
                  <ul className="space-y-1">
                    {cases.map((hit) => (
                      <li key={hit.id}>
                        <Link
                          href={`/cases/view/?id=${encodeURIComponent(hit.id)}`}
                          onClick={() => setOpen(false)}
                          className="block rounded-lg px-2 py-1.5 hover:bg-white/10"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold">
                              قضية {hit.caseNumber}/{hit.caseYear}
                              {hit.clientName ? <span className="font-normal text-[var(--text)]/60"> — {hit.clientName}</span> : null}
                            </span>
                            <span className="flex items-center gap-1">
                              <ArchivedChip on={hit.archived} />
                              <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_50%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-ink">
                                {caseField(hit, term)}
                              </span>
                            </span>
                          </div>
                          <div className="muted text-xs">
                            {[hit.subject, hit.courtName, hit.statusLabel].filter(Boolean).join(' — ')}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!ambiguous && documents.length > 0 ? (
                <div className="mb-3">
                  <div className="muted mb-1 text-xs font-semibold">المستندات</div>
                  <ul className="space-y-1">
                    {documents.map((hit) => (
                      <li key={hit.id}>
                        <Link
                          href={`/documents/sign/?id=${encodeURIComponent(hit.id)}&name=${encodeURIComponent(hit.fileName ?? '')}`}
                          onClick={() => setOpen(false)}
                          className="block rounded-lg px-2 py-1.5 hover:bg-white/10"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold">{hit.title ?? hit.fileName ?? 'مستند'}</span>
                            <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_50%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-ink">
                              {fieldLabel(hit.matchedField)}
                            </span>
                          </div>
                          <div className="muted text-xs">
                            {[hit.fileName, hit.caseNumber ? `قضية ${hit.caseNumber}${hit.caseYear ? `/${hit.caseYear}` : ''}` : null]
                              .filter(Boolean)
                              .join(' — ')}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!ambiguous && clients.length > 0 ? (
                <div>
                  <div className="mb-1 muted text-xs font-semibold">الموكلون</div>
                  <ul className="space-y-1">
                    {clients.map((hit) => (
                      <li key={hit.id}>
                        <Link
                          href={`/clients/view/?id=${encodeURIComponent(hit.id)}`}
                          onClick={() => setOpen(false)}
                          className="block rounded-lg px-2 py-1.5 hover:bg-white/10"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold">{hit.fullName}</span>
                            <span className="flex items-center gap-1">
                              <ArchivedChip on={hit.archived} />
                              <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_50%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-ink">
                                {clientField(hit, term)}
                              </span>
                            </span>
                          </div>
                          <div className="muted text-xs">
                            {[hit.fileNumber, hit.primaryPhone, hit.governorate].filter(Boolean).join(' — ')}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
