'use client';

// A21 — توكيلات الموكل. كل توكيل ليه رقم وسنة ونوع ومكتب توثيق وتاريخ انتهاء،
// وقضاياه inline من الخادم (مفيش نداء لكل توكيل).
// الرقم القومي بيظهر مقنّع دايمًا، والإظهار بيطلب تأكيد ومابيتخزنش في أي مكان.
import { DateField } from '@/components/DateField';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { toast } from '@/components/Toast';
import { d } from '@/lib/format';
import { POWER_FORMS, counted } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';

type PowerCase = { id: string; caseNumber?: string | null; caseYear?: number | null; subject?: string | null };

type Power = {
  id: string;
  clientId?: string | null;
  number?: string | null;
  year?: number | null;
  type?: string | null;
  notaryNumber?: string | null;
  notaryOffice?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  principalName?: string | null;
  principalNationalId?: string | null;
  agentName?: string | null;
  powersText?: string | null;
  notes?: string | null;
  status?: string | null;
  // الحالة الفعلية من الخادم — الشاشة بتعرضها ومبتحسبهاش.
  effectiveStatus?: string | null;
  effectiveStatusLabel?: string | null;
  expiresInDays?: number | null;
  expiryNote?: string | null;
  typeLabel?: string | null;
  warnings?: string[] | null;
  revokedAt?: string | null;
  archivedAt?: string | null;
  cases?: PowerCase[] | null;
};

const TYPE: Record<string, string> = { GENERAL: 'عام', SPECIAL: 'خاص', AGENCY: 'وكالة' };
const STATUS: Record<string, string> = { ACTIVE: 'ساري', EXPIRED: 'منتهي', REVOKED: 'ملغي', ARCHIVED: 'مؤرشف' };

// الشعار من الخادم: لو بعت نص جاهز (effectiveStatusLabel) بيتعرض زي ما هو.
// لو بعت enum، بيترجم من الخريطة. الـenum اللي مش في الخريطة بيقع على status
// بدل ما يطبع قيمة خام على الشاشة.
// لون الشارة من effectiveStatus اللي بيبعته الخادم — مش من التاريخ.
function badgeTone(p: Power): string {
  const s = p.effectiveStatus ?? p.status;
  if (s === 'EXPIRED' || s === 'REVOKED') return 'border-danger/40 bg-[var(--danger-bg)] text-danger';
  if (s === 'EXPIRING_SOON') return 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning-ink)]';
  if (s === 'EFFECTIVE' || s === 'ACTIVE') return 'border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-ink)]';
  return 'border-[var(--border)] text-[var(--text-muted)]';
}

function statusBadge(p: Power): string {
  const label = (p.effectiveStatusLabel ?? '').trim();
  if (label) return label;
  const eff = p.effectiveStatus ? STATUS[p.effectiveStatus] : undefined;
  if (eff) return eff;
  return STATUS[p.status ?? ''] ?? '—';
}

function mask(id?: string | null): string {
  if (!id) return '—';
  const tail = id.slice(-4);
  return `********${tail}`;
}

// التنبيه من الخادم بس: نص expiryNote لو بعته. مفيش حساب تواريخ هنا،
// ومفيش نص تاني بيقول نفس اللي الشارة بتقوله.
function expiryNote(p: Power): { text: string; tone: string } | null {
  const serverNote = (p.expiryNote ?? '').trim();
  if (!serverNote) return null;
  const bad = p.effectiveStatus === 'EXPIRED' || p.effectiveStatus === 'REVOKED';
  return { text: serverNote, tone: bad ? 'border-danger/40 bg-[var(--danger-bg)] text-danger' : 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning-ink)]' };
}

export function ClientPowers({ clientId, clientCases }: { clientId: string; clientCases?: Array<{ id: string; caseNumber?: string | null; caseYear?: number | null }> }) {
  const [rows, setRows] = useState<Power[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [askReveal, setAskReveal] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [linkCase, setLinkCase] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkErr, setLinkErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<Power[] | { items: Power[] }>(`/clients/${clientId}/powers`);
      setRows(Array.isArray(res) ? res : res.items ?? []);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
    }
  }, [clientId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--text-subtle)]">
          {rows ? `${counted(rows.length, POWER_FORMS)}` : 'جارٍ التحميل…'} — الرقم القومي مقنّع، وإظهاره بيطلب تأكيد.
        </p>
        <button type="button" className="btn-ghost" onClick={() => setAdding((v) => !v)}>
          {adding ? 'إغلاق' : 'توكيل جديد'}
        </button>
      </div>

      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}

      {adding ? <NewPowerForm clientId={clientId} onDone={() => { setAdding(false); void load(); }} /> : null}

      {rows === null && !error ? <Spinner /> : null}
      {rows && rows.length === 0 ? (
        <Empty title="مفيش توكيلات مسجّلة" hint="سجّل التوكيل عشان تعرف تاريخ انتهائه قبل ما تقف بصفة في جلسة." />
      ) : null}

      {rows && rows.length > 0 ? (
        <ul className="space-y-2">
          {rows.map((p) => {
            const note = expiryNote(p);
            return (
              <li key={p.id} className="card card-pad">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-semibold text-[var(--text)]">توكيل {p.number ?? '—'}{p.year ? ` / ${p.year}` : ''}</span>
                    <span className="pill">{p.typeLabel ?? TYPE[p.type ?? ''] ?? '—'}</span>
                    {/* الحالة من الخادم. الحساب من التاريخ في الواجهة كان هيعمل تعريف
                        تاني لقاعدة واحدة؛ effectiveStatus هتيجي من الخادم وتتعرض زي ما هي. */}
                    <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badgeTone(p)}`}>
                      {statusBadge(p)}
                    </span>
                  </div>
                  <span className="text-[11.5px] text-[var(--text-subtle)]">
                    {p.issuedAt ? `صدر ${d(p.issuedAt)}` : 'تاريخ الإصدار —'} — {p.expiresAt ? `ينتهي ${d(p.expiresAt)}` : 'بلا مدة'}
                  </span>
                </div>

                {note ? <div className={`mt-2 rounded border px-2 py-1 text-[11.5px] font-semibold ${note.tone}`}>{note.text}</div> : null}

                {p.warnings && p.warnings.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {p.warnings.map((w, i) => (
                      <li key={i} className="rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[11.5px] text-[var(--warning-ink)]">{w}</li>
                    ))}
                  </ul>
                ) : null}

                <dl className="mt-2 grid gap-1 text-[12px] text-[var(--text-muted)] sm:grid-cols-2">
                  <div>الموكّل: <span className="text-[var(--text)]">{p.principalName ?? '—'}</span></div>
                  <div className="flex items-center gap-2">
                    الرقم القومي:{' '}
                    <span className="font-mono text-[var(--text)]">{revealed[p.id] ? p.principalNationalId ?? '—' : mask(p.principalNationalId)}</span>
                    {!revealed[p.id] && p.principalNationalId ? (
                      <button type="button" className="text-[11px] font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => setAskReveal(p.id)}>
                        إظهار
                      </button>
                    ) : null}
                  </div>
                  <div>الوكيل: <span className="text-[var(--text)]">{p.agentName ?? '—'}</span></div>
                  <div>التوثيق: <span className="text-[var(--text)]">{p.notaryOffice ?? '—'}{p.notaryNumber ? ` — ${p.notaryNumber}` : ''}</span></div>
                </dl>

                {askReveal === p.id ? (
                  <div className="mt-2 rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-2 text-[11.5px] text-[var(--warning-ink)]">
                    الرقم القومي بيظهر على الشاشة دلوقتي — اتأكد إنك في مكان مستور.
                    <div className="mt-1 flex gap-2">
                      <button
                        type="button"
                        className="rounded bg-[var(--warning-ink)] px-2 py-1 text-[11px] font-semibold text-white"
                        onClick={() => {
                          setRevealed((r) => ({ ...r, [p.id]: true }));
                          setAskReveal(null);
                        }}
                      >
                        إظهار
                      </button>
                      <button type="button" className="text-[11px] text-[var(--warning-ink)]" onClick={() => setAskReveal(null)}>
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : null}

                {linkFor === p.id ? (
                  <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2">
                    <label className="text-[11.5px] font-semibold text-[var(--text-muted)]">
                      اربط بقضية
                      <select value={linkCase} onChange={(e) => setLinkCase(e.target.value)} className="input mt-1">
                        <option value="">اختار قضية</option>
                        {(clientCases ?? []).map((c) => (
                          <option key={c.id} value={c.id}>{c.caseNumber ?? '—'}/{c.caseYear ?? ''}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!linkCase || linkBusy}
                      onClick={async () => {
                        setLinkBusy(true);
                        setLinkErr(null);
                        try {
                          await api(`/powers-of-attorney/${p.id}/cases`, { method: 'POST', body: { caseId: linkCase } });
                          setLinkFor(null);
                          setLinkCase('');
                          await load();
                        } catch (e) {
                          setLinkErr(errorText(e));
                        } finally {
                          setLinkBusy(false);
                        }
                      }}
                    >
                      {linkBusy ? 'جارٍ الربط…' : 'ربط'}
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => { setLinkFor(null); setLinkErr(null); }}>إلغاء</button>
                    {linkErr ? <p className="w-full text-[11.5px] text-danger">{linkErr}</p> : null}
                  </div>
                ) : (
                  <button type="button" className="mt-2 text-[11.5px] font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => { setLinkFor(p.id); setLinkCase(''); }}>
                    ربط بقضية
                  </button>
                )}

                {p.cases && p.cases.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2 text-[11.5px]">
                    <span className="text-[var(--text-subtle)]">القضايا:</span>
                    {p.cases.map((c) => (
                      <Link key={c.id} href={`/cases/view?id=${c.id}`} className="text-[var(--accent-ink)] hover:underline">
                        {c.caseNumber ?? '—'}/{c.caseYear ?? ''}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[11.5px] text-[var(--text-subtle)]">مش مربوط بأي قضية.</p>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function NewPowerForm({ clientId, onDone }: { clientId: string; onDone: () => void }) {
  const [f, setF] = useState({ number: '', year: String(new Date().getFullYear()), type: 'GENERAL', notaryOffice: '', notaryNumber: '', issuedAt: '', expiresAt: '', principalName: '', principalNationalId: '', agentName: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // expiresAt بقى إلزامي: يا تاريخ، يا null صريح معناه «بلا مدة».
  // الخانة الفاضية مبقتش قيمة — لازم قرار.
  const [noExpiry, setNoExpiry] = useState(false);
  const missingExpiry = !noExpiry && !f.expiresAt;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (missingExpiry) {
      setErr('حدّد تاريخ انتهاء، أو اختار «بلا مدة» بقرار — الخانة الفاضية مش معناها بلا مدة.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await api(`/clients/${clientId}/powers`, {
        method: 'POST',
        body: {
          number: f.number,
          year: Number(f.year),
          type: f.type,
          notaryOffice: f.notaryOffice || undefined,
          notaryNumber: f.notaryNumber || undefined,
          issuedAt: f.issuedAt || undefined,
          expiresAt: noExpiry ? null : f.expiresAt,
          principalName: f.principalName || undefined,
          principalNationalId: f.principalNationalId || undefined,
          agentName: f.agentName || undefined,
          notes: f.notes || undefined,
        },
      });
      toast('اتسجل التوكيل.');
      onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card card-pad grid gap-3 sm:grid-cols-2">
      <label className="block text-xs font-semibold text-[var(--text-muted)]">رقم التوكيل<input className="input mt-1" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} required /></label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">السنة<input className="input mt-1" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} required /></label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">
        النوع
        <select className="input mt-1" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option value="GENERAL">عام</option>
          <option value="SPECIAL">خاص</option>
        </select>
      </label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">مكتب التوثيق<input className="input mt-1" value={f.notaryOffice} onChange={(e) => setF({ ...f, notaryOffice: e.target.value })} /></label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">تاريخ الإصدار<DateField className="mt-1" value={f.issuedAt} onChange={(v) => setF({ ...f, issuedAt: v })} label="تاريخ الإصدار" /></label>
      <div className="block text-xs font-semibold text-[var(--text-muted)] sm:col-span-2">
        مدة التوكيل *
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 font-normal">
            <input type="radio" name="pow-duration" checked={!noExpiry} onChange={() => setNoExpiry(false)} />
            بمدة — تاريخ انتهاء
          </label>
          <label className="flex items-center gap-1.5 font-normal">
            <input type="radio" name="pow-duration" checked={noExpiry} onChange={() => { setNoExpiry(true); setF((cur) => ({ ...cur, expiresAt: '' })); }} />
            بلا مدة
          </label>
          {noExpiry ? null : (
            <DateField className="max-w-[190px]" value={f.expiresAt} onChange={(v) => setF({ ...f, expiresAt: v })} label="تاريخ الانتهاء" />
          )}
        </div>
        {noExpiry ? (
          <div className="mt-1 rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[11.5px] font-normal text-[var(--warning-ink)]">
            «بلا مدة» معناها التوكيل يفضل ساري لحد ما يتلغي. اختارها لما ده يكون القرار فعلًا، مش لأن التاريخ مش قدامك.
          </div>
        ) : null}
        {missingExpiry ? <div className="mt-1 text-[11.5px] font-normal text-danger">محتاج تاريخ انتهاء، أو «بلا مدة».</div> : null}
      </div>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">اسم الموكّل<input className="input mt-1" value={f.principalName} onChange={(e) => setF({ ...f, principalName: e.target.value })} /></label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">الرقم القومي للموكّل<input className="input mt-1" value={f.principalNationalId} onChange={(e) => setF({ ...f, principalNationalId: e.target.value })} inputMode="numeric" /></label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">اسم الوكيل<input className="input mt-1" value={f.agentName} onChange={(e) => setF({ ...f, agentName: e.target.value })} /></label>
      <label className="block text-xs font-semibold text-[var(--text-muted)]">ملاحظات<input className="input mt-1" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      {err ? <div className="sm:col-span-2 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{err}</div> : null}
      <div className="sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={busy || missingExpiry}>{busy ? 'جارٍ الحفظ…' : 'حفظ التوكيل'}</button>
      </div>
    </form>
  );
}
