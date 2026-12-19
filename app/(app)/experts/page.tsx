'use client';

// Experts: the office list, the referral flow, and the expert workflow of a chosen case —
// deposit, report, objections and the next action — from GET /api/experts,
// GET /api/cases/:id/legal, POST /api/cases/:id/experts and PATCH /api/experts/assignments/:id.
//
// The referral's case picker searches the server (GET /api/search) instead of listing every
// case: that query is Arabic-normalised on the server (أ/ا، ة/ه، ى/ي، Arabic-Indic digits), so
// "احمد" finds "أحمد" and "١٣٨٥" finds 1385, and the office never has to scroll a list that
// grows with the caseload. Nothing is filtered in the browser.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { Empty, Field, Section, Spinner } from '@/components/ui';
import { DateField } from '@/components/DateField';

type Office = { id: string; name: string; address?: string | null; phone?: string | null; experts: Array<{ id: string; name: string; phone?: string | null }> };
type CaseHit = {
  id: string;
  caseNumber: string;
  caseYear: number;
  internalNumber?: string | null;
  subject?: string | null;
  clientName?: string | null;
  statusLabel?: string | null;
};
type Assignment = {
  id: string;
  assignmentNumber?: string | null;
  referredAt: string;
  appointmentAt?: string | null;
  depositAmount?: string | null;
  depositStatus: string;
  requiredDocuments?: string | null;
  reportSubmittedAt?: string | null;
  objections?: string | null;
  nextAction?: string | null;
  expertName?: string | null;
  officeName?: string | null;
};

const DEPOSIT: Record<string, string> = {
  NOT_REQUIRED: 'غير مطلوبة',
  UNPAID: 'غير مدفوعة',
  PARTIALLY_PAID: 'مدفوعة جزئيًا',
  PAID: 'مدفوعة',
};

const caseLabel = (row: CaseHit) =>
  `${row.caseNumber}/${row.caseYear}${row.clientName ? ` — ${row.clientName}` : ''}`;

export default function ExpertsPage() {
  const [offices, setOffices] = useState<Office[] | null>(null);
  const [caseId, setCaseId] = useState('');
  const [chosen, setChosen] = useState<CaseHit | null>(null);
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOffices = useCallback(async () => {
    try {
      const res = await api<{ items: Office[] }>('/experts');
      setOffices(res.items ?? []);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAssignments = useCallback(async (id: string) => {
    if (!id) {
      setAssignments(null);
      return;
    }
    try {
      const res = await api<{ experts: Assignment[] }>(`/cases/${id}/legal`);
      setAssignments(res.experts ?? []);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    void loadOffices();
  }, [loadOffices]);

  useEffect(() => {
    void loadAssignments(caseId);
  }, [caseId, loadAssignments]);

  const pick = useCallback((row: CaseHit | null) => {
    setChosen(row);
    setCaseId(row?.id ?? '');
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h-title">الخبراء</h1>
        <Link className="btn-ghost" href="/cases">
          كل القضايا
        </Link>
      </div>

      {loading ? <Spinner label="جارٍ تحميل مكاتب الخبراء…" /> : null}
      {error ? <Empty>{error}</Empty> : null}

      {offices ? (
        <Section title={`مكاتب الخبراء (${offices.length})`}>
          {offices.length === 0 ? (
            <Empty>لا توجد مكاتب خبراء مسجلة.</Empty>
          ) : (
            <ul className="space-y-2">
              {offices.map((office) => (
                <li key={office.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text)]">{office.name}</span>
                    <span className="text-sm text-[var(--text)]/60">{office.address ?? ''}{office.phone ? ` — ${office.phone}` : ''}</span>
                  </div>
                  {office.experts.length > 0 ? (
                    <p className="mt-1 text-sm text-[var(--text)]/70">الخبراء: {office.experts.map((expert) => expert.name).join('، ')}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : null}

      <Section title="إحالة قضية لخبير">
        <ReferralForm offices={offices ?? []} caseId={caseId} chosen={chosen} onPick={pick} onDone={() => void loadAssignments(caseId)} />
      </Section>

      {caseId ? (
        <Section title="ملفات الخبراء في القضية المختارة">
          {assignments === null ? <Spinner label="جارٍ التحميل…" /> : null}
          {assignments && assignments.length === 0 ? <Empty>لا توجد إحالة لخبير في هذه القضية.</Empty> : null}
          {assignments && assignments.length > 0 ? (
            <ul className="space-y-3">
              {assignments.map((row) => (
                <AssignmentCard key={row.id} row={row} onDone={() => void loadAssignments(caseId)} />
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}
    </div>
  );
}

function CasePicker({ chosen, onPick }: { chosen: CaseHit | null; onPick: (row: CaseHit | null) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CaseHit[] | null>(null);
  const [searched, setSearched] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults(null);
      setSearched('');
      setError(null);
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api<{ cases: CaseHit[] }>(`/search?q=${encodeURIComponent(term)}&limit=20`);
        if (cancelled) return;
        setResults(res.cases ?? []);
        setSearched(term);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(errorText(e));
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2">
        <span className="text-sm">
          <span className="font-semibold text-[var(--text)]">{chosen.caseNumber}/{chosen.caseYear}</span>
          {chosen.clientName ? <span className="text-[var(--text)]/70"> — {chosen.clientName}</span> : null}
          {chosen.internalNumber ? <span className="block text-xs text-[var(--text)]/45">{chosen.internalNumber}</span> : null}
        </span>
        <button type="button" className="btn-ghost text-xs" onClick={() => onPick(null)}>
          تغيير القضية
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <input
        className="input"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="اكتب رقم القضية أو اسم الموكل أو الرقم الداخلي"
        autoComplete="off"
      />
      {busy ? <p className="text-xs text-[var(--text)]/50">جارٍ البحث…</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {!busy && results && results.length === 0 ? <p className="text-sm text-[var(--text)]/60">لا توجد قضية مطابقة لهذا البحث.</p> : null}
      {results && results.length > 0 ? (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {results.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-right transition hover:border-gold"
                onClick={() => onPick(row)}
              >
                <span className="block text-sm font-semibold text-[var(--text)]">{caseLabel(row)}</span>
                <span className="block text-xs text-[var(--text)]/50">
                  {[row.internalNumber, row.subject, row.statusLabel].filter(Boolean).join(' — ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {results && results.length === 20 ? (
        <p className="text-xs text-[var(--text)]/45">أول 20 نتيجة — أضف حرفين إلى اسم الموكل أو رقم القضية إن لم تظهر.</p>
      ) : null}
      {searched && !busy && results && results.length > 0 ? <p className="text-xs text-[var(--text)]/45">نتائج البحث عن «{searched}» من السيرفر.</p> : null}
    </div>
  );
}

function ReferralForm({
  offices,
  caseId,
  chosen,
  onPick,
  onDone,
}: {
  offices: Office[];
  caseId: string;
  chosen: CaseHit | null;
  onPick: (row: CaseHit | null) => void;
  onDone: () => void;
}) {
  const [officeId, setOfficeId] = useState('');
  const [assignmentNumber, setAssignmentNumber] = useState('');
  const [referredAt, setReferredAt] = useState(new Date().toISOString().slice(0, 10));
  const [appointmentAt, setAppointmentAt] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositStatus, setDepositStatus] = useState('NOT_REQUIRED');
  const [nextAction, setNextAction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    if (!officeId && offices.length > 0) setOfficeId(offices[0].id);
  }, [officeId, offices]);

  const submit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      setOk(null);
      try {
        await api(`/cases/${caseId}/experts`, {
          method: 'POST',
          body: {
            officeId,
            assignmentNumber: assignmentNumber || undefined,
            referredAt,
            appointmentAt: appointmentAt ? `${appointmentAt}T09:00:00.000Z` : undefined,
            depositAmount: depositAmount || undefined,
            depositStatus,
            nextAction: nextAction || undefined,
          },
        });
        setOk('تمت الإحالة، ولو فيه ميعاد مأمورية اتسجل في الأجندة.');
        setAssignmentNumber('');
        setDepositAmount('');
        setNextAction('');
        onDone();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [caseId, officeId, assignmentNumber, referredAt, appointmentAt, depositAmount, depositStatus, nextAction, onDone],
  );

  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="القضية">
          <CasePicker chosen={chosen} onPick={onPick} />
        </Field>
        <Field label="مكتب الخبراء">
          <select className="input" value={officeId} onChange={(e) => setOfficeId(e.target.value)}>
            {offices.map((office) => (
              <option key={office.id} value={office.id}>
                {office.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="رقم الإحالة">
          <input className="input" value={assignmentNumber} onChange={(e) => setAssignmentNumber(e.target.value)} placeholder="اختياري" />
        </Field>
        <Field label="تاريخ الإحالة">
          <DateField value={referredAt} onChange={setReferredAt} />
        </Field>
        <Field label="ميعاد المأمورية (اختياري)">
          <DateField value={appointmentAt} onChange={setAppointmentAt} />
        </Field>
        <Field label="قيمة الأمانة">
          <input className="input" inputMode="decimal" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="حالة الأمانة">
          <select className="input" value={depositStatus} onChange={(e) => setDepositStatus(e.target.value)}>
            {Object.entries(DEPOSIT).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="المطلوب بعد كده">
          <input className="input" value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="اختياري" />
        </Field>
      </div>
      {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button className="btn btn-primary" disabled={busy || !caseId || !officeId}>
        {busy ? 'جارٍ الإحالة…' : 'أحِل للخبير'}
      </button>
    </form>
  );
}

function AssignmentCard({ row, onDone }: { row: Assignment; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [depositStatus, setDepositStatus] = useState(row.depositStatus);
  const [depositAmount, setDepositAmount] = useState(row.depositAmount ?? '');
  const [reportSubmittedAt, setReportSubmittedAt] = useState(row.reportSubmittedAt ?? '');
  const [objections, setObjections] = useState(row.objections ?? '');
  const [nextAction, setNextAction] = useState(row.nextAction ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      try {
        await api(`/experts/assignments/${row.id}`, {
          method: 'PATCH',
          body: {
            depositStatus,
            depositAmount: depositAmount || undefined,
            reportSubmittedAt: reportSubmittedAt || undefined,
            objections: objections || undefined,
            nextAction: nextAction || undefined,
          },
        });
        setEditing(false);
        onDone();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [row.id, depositStatus, depositAmount, reportSubmittedAt, objections, nextAction, onDone],
  );

  return (
    <li className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[var(--text)]">
          {row.officeName ?? row.expertName ?? 'خبير'} {row.assignmentNumber ? `— إحالة ${row.assignmentNumber}` : ''}
        </span>
        <span className="text-sm text-[var(--text)]/60">إحالة {d(row.referredAt)}</span>
      </div>
      <p className="mt-1 text-sm text-[var(--text)]/80">
        الأمانة: {row.depositAmount ? `${row.depositAmount} (${DEPOSIT[row.depositStatus] ?? row.depositStatus})` : DEPOSIT[row.depositStatus] ?? row.depositStatus}
        {row.reportSubmittedAt ? ` — التقرير: ${d(row.reportSubmittedAt)}` : ''}
      </p>
      {row.objections ? <p className="mt-1 text-sm text-amber-900">اعتراضات: {row.objections}</p> : null}
      {row.nextAction ? <p className="mt-1 text-sm text-[var(--text)]/70">المطلوب: {row.nextAction}</p> : null}

      {editing ? (
        <form className="mt-3 space-y-2" onSubmit={save}>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="حالة الأمانة">
              <select className="input" value={depositStatus} onChange={(e) => setDepositStatus(e.target.value)}>
                {Object.entries(DEPOSIT).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="قيمة الأمانة">
              <input className="input" inputMode="decimal" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} />
            </Field>
            <Field label="تاريخ التقرير">
              <DateField value={reportSubmittedAt} onChange={setReportSubmittedAt} />
            </Field>
            <Field label="المطلوب بعد كده">
              <input className="input" value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
            </Field>
          </div>
          <Field label="الاعتراضات">
            <textarea className="input" rows={2} value={objections} onChange={(e) => setObjections(e.target.value)} />
          </Field>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
            <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>إلغاء</button>
          </div>
        </form>
      ) : (
        <button className="btn-ghost mt-2 text-xs" onClick={() => setEditing(true)}>تحديث ملف الخبير</button>
      )}
    </li>
  );
}
