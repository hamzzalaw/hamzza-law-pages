'use client';

// Hearing roll — one day, grouped by court then circuit, made to be printed on A4.
// GET /api/reports/hearing-roll?date=YYYY-MM-DD returns the day, the total and the per-court
// counts; the page prints the server's numbers, never its own row count.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { Empty, Field, Section, Spinner } from '@/components/ui';
import { DateField } from '@/components/DateField';

type RollRow = {
  id: string;
  caseId: string;
  caseNumber: string;
  caseYear: number;
  subject?: string | null;
  courtName: string;
  circuitName: string;
  courtroom: string;
  lawyerName: string;
  clientName: string;
  startsAt: string;
  status: string;
};

type Roll = { date: string; total: number; courts: Array<{ courtName: string; count: number }>; items: RollRow[] };

// The printed heading needs a date a clerk reads as dd/mm/yyyy in Arabic-Indic
// digits, built by hand: Intl's ar-EG string carries direction marks that reorder
// themselves inside an RTL heading and print as «٢٠٢٧-٠١-٠٨».
const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const arNum = (v: string) => v.replace(/[0-9]/g, (c) => AR[Number(c)]);
function dayLabel(iso: string): string {
  const [y, m, dd] = (iso || '').split('-');
  if (!y || !m || !dd) return iso || '';
  return `${arNum(dd)}/${arNum(m)}/${arNum(y)}`;
}

const STATUS: Record<string, string> = {
  SCHEDULED: 'مجدولة',
  COMPLETED: 'تمت',
  MISSED: 'بدون نتيجة',
  ADJOURNED: 'مؤجلة',
  CANCELLED: 'ملغاة',
};

const time = (iso: string) =>
  new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(iso));

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export default function HearingRollPage() {
  const [date, setDate] = useState(today());
  const [roll, setRoll] = useState<Roll | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRoll(await api<Roll>(`/reports/hearing-roll?date=${date}`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  const byCourt = new Map<string, Map<string, RollRow[]>>();
  for (const row of roll?.items ?? []) {
    // An empty court or circuit is missing data, not a heading: «بدون محكمة» on a
    // printed sheet tells a clerk nothing and looks like a mistake.
    const court = row.courtName || '';
    const circuit = row.circuitName || '';
    if (!byCourt.has(court)) byCourt.set(court, new Map());
    const circuits = byCourt.get(court)!;
    if (!circuits.has(circuit)) circuits.set(circuit, []);
    circuits.get(circuit)!.push(row);
  }

  // A court with no name would print as a dangling «— : 3» on the sheet, so the
  // summary only lists the courts that actually have a name.
  const named = (roll?.courts ?? []).filter((c) => (c.courtName ?? '').trim().length > 0);

  return (
    <div className="space-y-4">
      <style>{`
        .roll-grid {
          display: grid;
          grid-template-columns: 56px 88px minmax(0, 1fr) 64px 110px 74px;
          gap: 4px;
          align-items: baseline;
        }
        .roll-head { font-size: 11px; color: var(--text-muted); border-bottom: 1px solid var(--border); padding-bottom: 2px; }
        .roll-row { border-bottom: 1px solid var(--border); padding: 2px 0; }
        @media print {
          @page { size: A4; margin: 14mm; }
          body { background: #fff; }
          body * { visibility: hidden; }
          .roll-sheet, .roll-sheet * { visibility: visible; }
          .roll-sheet { position: absolute; inset: 0; width: 100%; background: #fff !important; }
          /* A roll goes to a clerk's printer: the cream page would be a sheet of
             ink behind the rows. Keep the borders, drop the fill. */
          .roll-sheet * { background: transparent !important; box-shadow: none !important; }
          .roll-sheet .roll-grid { font-size: 11px; }
          .roll-sheet section { page-break-inside: auto; }
          .roll-row { break-inside: avoid; }
          .roll-sheet section { page-break-inside: avoid; }
        }
      `}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="h-title">رول الجلسات</h1>
        <Link className="btn" href="/reports">
          التقارير
        </Link>
      </div>

      <div className="card card-pad print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="اليوم">
            <DateField value={date} onChange={setDate} />
          </Field>
          <button className="btn btn-primary" onClick={() => window.print()} disabled={!roll || roll.total === 0}>
            اطبع الرول
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--text)]/50">الرول بيتطبع على A4، محكمة محكمة ودائرة دائرة، والأرقام من الخادم.</p>
      </div>

      {loading ? <Spinner label="جارٍ تحميل الرول…" /> : null}
      {error ? <Empty>{error}</Empty> : null}

      {roll ? (
        <div className="roll-sheet">
          <header className="mb-4 border-b border-[var(--border)] pb-2">
            <h2 className="text-xl font-bold text-[var(--text)]">رول جلسات يوم {dayLabel(roll.date)}</h2>
            <p className="text-sm text-[var(--text)]/70">
              إجمالي الجلسات: {roll.total}
              {named.length > 0 ? ` — ${named.map((c) => `${c.courtName}: ${c.count}`).join(' · ')}` : ''}
            </p>
          </header>

          {roll.total === 0 ? (
            <Empty>لا توجد جلسات في هذا اليوم.</Empty>
          ) : (
            [...byCourt.entries()].map(([court, circuits]) => (
              <section key={court} className="mb-4 break-inside-avoid">
                {court ? <h3 className="mb-1 border-b border-[var(--border)] pb-1 text-base font-bold text-[var(--text)]">{court}</h3> : null}
                {[...circuits.entries()].map(([circuit, rows]) => (
                  <div key={circuit} className="mb-2">
                    {circuit ? <h4 className="text-sm font-semibold text-[var(--text)]/80">{circuit}</h4> : null}
                    {/* صفوف div مش جدول: عنصر <table> بيخلّي Chrome يطبع الخطوط
                        كـType 3 والنقط بتضيع من العربي. grid بيدي نفس الشكل
                        وبيسيب الخط CID TrueType. */}
                    <div className="roll-grid roll-head">
                      <div>الوقت</div>
                      <div>القضية</div>
                      <div>الموضوع</div>
                      <div>القاعة</div>
                      <div>المحامي</div>
                      <div>الحالة</div>
                    </div>
                    {rows.map((row) => (
                      <div key={row.id} className="roll-grid roll-row">
                        <div className="whitespace-nowrap">{time(row.startsAt)}</div>
                        <div className="whitespace-nowrap">{row.caseNumber}/{row.caseYear}</div>
                        <div>{row.subject ?? ''}</div>
                        <div>{row.courtroom || '—'}</div>
                        <div>{row.lawyerName || '—'}</div>
                        <div>{STATUS[row.status] ?? row.status}</div>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
