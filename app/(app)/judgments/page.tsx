'use client';

// The judgment screen: record a judgment, see the appeal clock it starts, then link the appeal.
//
// The order on this page is deliberate and is the whole point of it:
//   1. the lawyer picks the judgment date and the procedure, and the server is asked what the
//      appeal deadline will be BEFORE anything is saved — POST /api/cases/:id/legal/appeal-preview.
//      Nothing on this page computes a date: the preview and the write share one rule resolution
//      on the server, so what is shown here is what gets stored.
//   2. if the rule behind that date is not approved, the screen says so where the lawyer is about
//      to press save, in the same words the deadlines screen uses. An unapproved date is a date
//      nobody has stood behind yet, and this screen must not be the place one slips through.
//   3. the judgment is recorded (POST /api/cases/:id/judgments), which creates the deadline from
//      that same rule.
//   4. the appeal is linked in one action: create the appeal case, or attach one that exists
//      (POST /api/cases/:id/legal/link). Both records then name each other.

import { Suspense, useCallback, useEffect, useState, useMemo } from 'react';
import { JudgmentNotifications } from '@/components/JudgmentNotifications';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d, STATUS_LABEL } from '@/lib/format';
import { Empty, Field, Section, Spinner } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { APPEAL_FORMS, DAY_FORMS, counted } from '@/lib/ar';
import { LoadFailed } from '@/features/ui/kit';

type Preview = {
  caseId: string;
  procedureKey: string;
  startDate: string;
  endDate: string;
  holidayAdjusted: boolean;
  dateStatus: string;
  dateAuthoritative: boolean;
  rule: { id: string; nameAr: string; version: number; baseDays: number; dayType: 'CALENDAR' | 'WORKING' };
  ruleApproval?: { approvedNow?: boolean; approvedAt?: string | null; approvedBy?: string | null; stale?: boolean } | null;
  written: boolean;
};

type Judgment = { id: string; caseId: string; judgmentDate: string; appealDeadline?: unknown; warning?: string | null };

type LegalFile = {
  today: string;
  judgments: Array<{ id: string; judgmentDate: string; type: string; details: string; degree?: string | null; appealCount: number }>;
  deadlines: Array<{ id: string; procedureKey: string; procedureNameAr?: string | null; reviewStatus: string; endDate: string | null }>;
  appealChain: Array<{ id: string; caseNumber: string; caseYear: number; status: string; relationKind?: string | null; parentCaseId?: string | null; parentCaseNumber?: string | null; parentCaseYear?: number | null }>;
};

type Linked = {
  mode: string;
  childCaseId: string;
  parentCaseId: string;
  relationKind: string;
  parent: { id: string; caseNumber: string; caseYear: number } | null;
  child: { id: string; caseNumber: string; caseYear: number; parentCaseId: string | null } | null;
};

// The appeal routes the office actually uses. A key with no live rule answers with the server's
// own message, which is shown as-is rather than hidden.
const PROCEDURES: Array<{ key: string; label: string }> = [
  { key: 'civil-appeal', label: 'استئناف مدني' },
  { key: 'misdemeanor-appeal', label: 'استئناف جنح' },
  { key: 'cassation', label: 'نقض' },
  { key: 'administrative', label: 'إداري' },
];

const RELATIONS: Array<{ key: string; label: string }> = [
  { key: 'APPEAL', label: 'استئناف' },
  { key: 'CASSATION', label: 'نقض' },
  { key: 'REVIEW', label: 'التماس إعادة نظر' },
  { key: 'EXECUTION', label: 'تنفيذ' },
];


// Nobody knows a UUID: the existing appeal is found the same way a case is found anywhere else,
// through the server's Arabic-normalised search.
type CaseHit = { id: string; caseNumber: string; caseYear: number; internalNumber?: string | null; clientName?: string | null; statusLabel?: string | null };

function CasePicker({ excludeId, chosenId, onPick }: { excludeId: string; chosenId: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CaseHit[] | null>(null);
  // فشل البحث كان بيبان «لا توجد قضية مطابقة».
  const [resultsFailed, setResultsFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<CaseHit | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults(null);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api<{ cases: CaseHit[] }>(`/search?q=${encodeURIComponent(term)}&limit=10`);
        if (!cancelled) {
          setResults(res.cases ?? []);
          setResultsFailed(false);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
          setResultsFailed(true);
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  if (chosen) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-sm">
        <span className="font-semibold text-[var(--text)]">
          {chosen.caseNumber}/{chosen.caseYear}
          {chosen.clientName ? <span className="font-normal text-[var(--text)]/70"> — {chosen.clientName}</span> : null}
        </span>
        <button
          type="button"
          className="btn-ghost text-xs"
          onClick={() => {
            setChosen(null);
            onPick('');
          }}
        >
          تغيير
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="رقم القضية أو اسم الموكل" autoComplete="off" />
      {busy ? <p className="text-xs text-[var(--text)]/50">جارٍ البحث…</p> : null}
      {resultsFailed ? <LoadFailed what="نتايج البحث" onRetry={() => setQ((v) => v + ' ')} /> : null}
      {!resultsFailed && results && results.filter((row) => row.id !== excludeId).length === 0 && !busy ? <p className="text-xs text-[var(--text)]/60">لا توجد قضية مطابقة لهذا البحث.</p> : null}
      {results && results.length > 0 ? (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {results
            .filter((row) => row.id !== excludeId)
            .map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-right text-sm hover:border-gold"
                  onClick={() => {
                    setChosen(row);
                    onPick(row.id);
                  }}
                >
                  <span className="font-semibold text-[var(--text)]">{row.caseNumber}/{row.caseYear}</span>
                  {row.clientName ? <span className="text-[var(--text)]/70"> — {row.clientName}</span> : null}
                  {row.statusLabel ? <span className="block text-xs text-[var(--text)]/45">{row.statusLabel}</span> : null}
                </button>
              </li>
            ))}
        </ul>
      ) : null}
      {chosenId ? null : null}
    </div>
  );
}

function JudgmentInner() {
  const sp = useSearchParams();
  const caseId = (sp.get('caseId') ?? '').trim();

  const [file, setFile] = useState<LegalFile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // من غير قضية مختارة، السجل لازم يعرض كل الأحكام — مش يقول «مفيش أحكام»
  // وفيه أحكام مسجلة. GET /judgments هو اللي بيرجّعها.
  const [register, setRegister] = useState<Array<{ id: string; caseId?: string | null; caseNumber?: string | null; caseYear?: number | null; judgmentDate?: string | null; type?: string | null; details?: string | null; status?: string | null }> | null>(null);

  const [judgmentDate, setJudgmentDate] = useState('');
  const [type, setType] = useState('');
  const [details, setDetails] = useState('');
  const [procedureKey, setProcedureKey] = useState(PROCEDURES[0].key);

  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<Judgment | null>(null);

  const [relationKind, setRelationKind] = useState('APPEAL');
  const [linkMode, setLinkMode] = useState<'create' | 'attach'>('create');
  const [newNumber, setNewNumber] = useState('');
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [attachId, setAttachId] = useState('');
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linked, setLinked] = useState<Linked | null>(null);

  const load = useCallback(async () => {
    if (!caseId) return;
    try {
      setFile(await api<LegalFile>(`/cases/${caseId}/legal`));
      setLoadError(null);
    } catch (e) {
      setLoadError(errorText(e));
    }
  }, [caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (caseId) return;
    let alive = true;
    (async () => {
      try {
        const res = await api<{ items?: Array<{ id: string; caseId?: string | null; caseNumber?: string | null; caseYear?: number | null; judgmentDate?: string | null; type?: string | null; details?: string | null; status?: string | null }> }>('/judgments');
        if (alive) setRegister(res.items ?? []);
      } catch (e) {
        if (alive) {
          setRegister([]);
          setLoadError(errorText(e));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [caseId]);

  useEffect(() => {
    if (!judgmentDate) setJudgmentDate(new Date().toISOString().slice(0, 10));
  }, [judgmentDate]);

  // Ask the server what the clock will be. Runs before the lawyer can press save, and again
  // whenever the date or the procedure changes, so the number on screen is never stale.
  const runPreview = useCallback(async () => {
    if (!caseId || !judgmentDate || !procedureKey) return;
    setPreviewing(true);
    try {
      const res = await api<Preview>(`/cases/${caseId}/legal/appeal-preview`, {
        method: 'POST',
        body: { procedureKey, startDate: judgmentDate },
      });
      setPreview(res);
      setPreviewError(null);
    } catch (e) {
      setPreview(null);
      setPreviewError(errorText(e));
    } finally {
      setPreviewing(false);
    }
  }, [caseId, judgmentDate, procedureKey]);

  useEffect(() => {
    void runPreview();
  }, [runPreview]);

  // اقتراحات نوع الحكم: القيم اللي رجعت فعلًا في سجل الأحكام — مفيش قايمة مخترعة،
  // ولو مفيش قيم موجودة مفيش اقتراحات (الحقل نص حر عادي).
  const typeSuggestions = useMemo(() => {
    const seen = new Set<string>();
    for (const row of register ?? []) {
      const t = (row.type ?? '').trim();
      if (t) seen.add(t);
    }
    return [...seen].sort();
  }, [register]);

  const unapproved = preview ? preview.dateStatus === 'PENDING_APPROVAL' || preview.dateAuthoritative === false : false;

  const save = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setSaving(true);
      setSaveError(null);
      // الحقول الإلزامية بتسمّي نفسها قبل ما نروح للخادم — «تاريخ الحكم غير صالح» من
      // الخادم على حقل فاضي مش بتقول للمستخدم إن الحقل ناقص.
      const missing: string[] = [];
      if (!judgmentDate.trim()) missing.push('تاريخ الحكم');
      if (!type.trim()) missing.push('نوع الحكم');
      if (missing.length > 0) {
        setSaveError(`مطلوب: ${missing.join(' · ')}`);
        setSaving(false);
        return;
      }
      try {
        // POST /api/judgments takes the case in the body; /cases/:id/judgments is
        // not a route on the Worker and answers 405 «الطريقة غير متاحة».
        const res = await api<Judgment>('/judgments', {
          method: 'POST',
          body: { caseId, judgmentDate, type, details, procedureKey },
        });
        setRecorded(res);
        await load();
        await runPreview();
      } catch (e) {
        setSaveError(errorText(e));
      } finally {
        setSaving(false);
      }
    },
    [caseId, judgmentDate, type, details, procedureKey, load, runPreview],
  );

  const link = useCallback(async () => {
    setLinking(true);
    setLinkError(null);
    try {
      const body: Record<string, unknown> =
        linkMode === 'create'
          ? { mode: 'create', relationKind, caseNumber: newNumber, caseYear: Number(newYear) }
          : { mode: 'attach', relationKind, childCaseId: attachId.trim() };
      const res = await api<Linked>(`/cases/${caseId}/legal/link`, { method: 'POST', body });
      setLinked(res);
      await load();
    } catch (e) {
      setLinkError(errorText(e));
    } finally {
      setLinking(false);
    }
  }, [caseId, linkMode, relationKind, newNumber, newYear, attachId, load]);

  if (!caseId) {
    return (
      <div className="space-y-4">
        <header>
          <div className="kicker">الأحكام</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">سجل الأحكام والطعون</h1>
          <p className="muted mt-1">من هنا تقدر تسجل حكم على قضية، وتشوف مواعيد الطعن المحسوبة.</p>
        </header>
        {loadError ? (
          <Empty>{loadError}</Empty>
        ) : register === null ? (
          <Empty>جارٍ تحميل الأحكام…</Empty>
        ) : register.length === 0 ? (
          <Empty>مفيش أحكام مسجلة في القضايا المتاحة لك. افتح قضية وسجّل حكمها من «الأحكام» جواها.</Empty>
        ) : (
          <Section title={`الأحكام المسجلة (${register.length})`}>
            <ul className="space-y-2">
              {register.map((row) => (
                <li key={row.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/judgments/?caseId=${encodeURIComponent(row.caseId ?? '')}`} className="font-semibold text-[var(--text)] hover:underline">
                      {row.caseNumber ? `قضية ${row.caseNumber}${row.caseYear ? `/${row.caseYear}` : ''}` : 'قضية'}
                    </Link>
                    <span className="text-sm text-[var(--text)]/60">{d(row.judgmentDate)} — {row.type ?? '—'}</span>
                  </div>
                  {row.details ? <p className="mt-1 text-sm text-[var(--text)]/80">{row.details}</p> : null}
                  {row.caseId ? <JudgmentNotifications judgmentId={row.id} /> : null}
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Link href="/cases" className="btn-ghost">كل القضايا</Link>
      </div>
    );
  }

  const chain = file?.appealChain ?? [];
  const self = chain.find((row) => row.id === caseId);
  const appeals = chain.filter((row) => row.parentCaseId === caseId);
  const parent = chain.find((row) => row.id !== caseId && row.id === self?.parentCaseId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h-title">تسجيل حكم</h1>
        <Link className="btn-ghost" href={`/cases/view?id=${caseId}`}>
          ملف القضية
        </Link>
      </div>

      {loadError ? <Empty>{loadError}</Empty> : null}

      {file ? (
        <Section title="الأحكام المسجلة">
          {file.judgments.length === 0 ? (
            <Empty>لا توجد أحكام مسجلة على هذه القضية.</Empty>
          ) : (
            <ul className="space-y-2">
              {file.judgments.map((row) => (
                <li key={row.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text)]">{row.type}</span>
                    <span className="text-sm text-[var(--text)]/60">{d(row.judgmentDate)}</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text)]/80">{row.details}</p>
                  {row.appealCount > 0 ? <p className="mt-1 text-xs text-[var(--text)]/50">عليه {counted(row.appealCount, APPEAL_FORMS)} مسجل.</p> : null}
                  <JudgmentNotifications judgmentId={row.id} onChanged={() => void load()} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : null}

      {!recorded ? (
        <Section title="حكم جديد">
          <form className="space-y-3" onSubmit={save}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="تاريخ الحكم *">
                <DateField value={judgmentDate} onChange={setJudgmentDate} label="تاريخ الحكم" required />
              </Field>
              <Field label="نوع الحكم *">
                {/* نوع الحكم عمود نص في القاعدة (مش enum) — فمفيش قايمة مغلقة من عندنا.
                    اقتراحات من القيم اللي رجعت فعلًا، والمستخدم يكتب براحته. */}
                <input className="input" value={type} onChange={(e) => setType(e.target.value)} list="judgment-types" placeholder="ابتدائي، استئنافي، جنائي…" />
                <datalist id="judgment-types">
                  {typeSuggestions.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </Field>
              <Field label="ميعاد الطعن المحسوب من الحكم">
                <select className="input" value={procedureKey} onChange={(e) => setProcedureKey(e.target.value)}>
                  {PROCEDURES.map((row) => (
                    <option key={row.key} value={row.key}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="منطوق الحكم">
              <textarea className="input" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
            </Field>

            {/* The clock, before the save. Everything here came from the server. */}
            <div className={`rounded-lg border p-3 ${unapproved ? 'border-[var(--warning-border)] bg-[var(--warning-bg)]' : 'border-[var(--border)] bg-[var(--surface)]'}`}>
              <div className="muted">ميعاد الطعن الذي يبدأ من هذا الحكم</div>
              {previewing ? <div className="mt-1 text-sm text-[var(--text)]/60">جارٍ حساب الميعاد…</div> : null}
              {previewError ? <div role="alert" className="mt-1 text-sm text-[var(--danger-ink)]">{previewError}</div> : null}
              {preview && !previewing ? (
                <div className="mt-1 space-y-1 text-sm">
                  <div>
                    <span className="font-semibold text-[var(--text)]">{d(preview.endDate)}</span>
                    <span className="text-[var(--text)]/60"> — {preview.rule.nameAr} (نسخة {preview.rule.version})</span>
                  </div>
                  <div className="text-xs text-[var(--text)]/60">
                    {preview.rule.dayType === 'WORKING' ? 'أيام عمل' : 'أيام تقويمية'} — {counted(preview.rule.baseDays, DAY_FORMS)}
                    {preview.holidayAdjusted ? ' — اتأجل بسبب عطلة' : ''} — من {d(preview.startDate)}
                  </div>
                  {unapproved ? (
                    <div className="mt-2 rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-sm font-semibold text-[var(--warning-ink)]">
                      هذه القاعدة غير معتمدة من محامٍ — الميعاد محسوب وغير معتمد، ولن يُحتسب في التذكيرات حتى يُعتمد.
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {saveError ? <p role="alert" className="text-sm text-[var(--danger-ink)]">{saveError}</p> : null}
            <button className="btn btn-primary" disabled={saving || !type.trim() || !details.trim() || previewing || !preview}>
              {saving ? 'جارٍ تسجيل الحكم…' : 'سجّل الحكم وابدأ الميعاد'}
            </button>
          </form>
        </Section>
      ) : (
        <Section title="الحكم اتسجل — اربط الطعن">
          <div className="space-y-2 text-sm">
            <p className="text-[var(--success-ink)]">تم تسجيل الحكم بتاريخ {d(recorded.judgmentDate)}.</p>
            {recorded.warning ? <p className="text-[var(--warning-ink)]">{recorded.warning}</p> : null}
            {recorded.appealDeadline ? <p className="text-[var(--text)]/70">ميعاد الطعن اتسجل على القضية ومحتاج اعتماد زي أي ميعاد.</p> : null}
          </div>

          {linked ? (
            <div className="mt-3 rounded-lg border border-[var(--success-border)] bg-[var(--success-bg)] p-3 text-sm">
              <div className="font-semibold text-ok">الطعن اتربط في الاتجاهين</div>
              <div className="mt-1 text-xs text-[var(--text)]/70">
                {linked.parent ? `${linked.parent.caseNumber}/${linked.parent.caseYear}` : 'القضية'} ← {linked.child ? `${linked.child.caseNumber}/${linked.child.caseYear}` : 'قضية الطعن'}
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" className={linkMode === 'create' ? 'btn btn-primary' : 'btn-ghost'} onClick={() => setLinkMode('create')}>
                  أنشئ قضية طعن جديدة
                </button>
                <button type="button" className={linkMode === 'attach' ? 'btn btn-primary' : 'btn-ghost'} onClick={() => setLinkMode('attach')}>
                  اربط قضية موجودة
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="نوع الطعن">
                  <select className="input" value={relationKind} onChange={(e) => setRelationKind(e.target.value)}>
                    {RELATIONS.map((row) => (
                      <option key={row.key} value={row.key}>
                        {row.label}
                      </option>
                    ))}
                  </select>
                </Field>
                {linkMode === 'create' ? (
                  <>
                    <Field label="رقم قضية الطعن">
                      <input className="input" value={newNumber} onChange={(e) => setNewNumber(e.target.value)} inputMode="numeric" />
                    </Field>
                    <Field label="السنة">
                      <input className="input" value={newYear} onChange={(e) => setNewYear(e.target.value)} inputMode="numeric" />
                    </Field>
                  </>
                ) : (
                  <Field label="القضية الموجودة">
                    <CasePicker excludeId={caseId} chosenId={attachId} onPick={setAttachId} />
                  </Field>
                )}
              </div>
              {linkError ? <p role="alert" className="text-sm text-[var(--danger-ink)]">{linkError}</p> : null}
              <button type="button" className="btn btn-primary" onClick={link} disabled={linking || (linkMode === 'create' ? !newNumber.trim() : !attachId.trim())}>
                {linking ? 'جارٍ الربط…' : 'اربط الطعن'}
              </button>
            </div>
          )}
        </Section>
      )}

      <Section title="سلسلة الطعون على القضية">
        {chain.length === 0 ? (
          <Empty>لا توجد طعون مرتبطة بهذه القضية.</Empty>
        ) : (
          <ul className="space-y-2 text-sm">
            {parent ? (
              <li className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2">
                الأصل: {parent.caseNumber}/{parent.caseYear}
              </li>
            ) : null}
            <li className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2">
              {self ? `${self.caseNumber}/${self.caseYear}` : 'القضية الحالية'} — {self ? STATUS_LABEL[self.status] ?? self.status : ''}
            </li>
            {appeals.map((row) => (
              <li key={row.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2">
                {row.caseNumber}/{row.caseYear} — {RELATIONS.find((r) => r.key === row.relationKind)?.label ?? row.relationKind ?? ''} — {STATUS_LABEL[row.status] ?? row.status}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

export default function JudgmentPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <JudgmentInner />
    </Suspense>
  );
}
