'use client';

// إعلان الحكم: التاريخ اللي بيبدأ منه ميعاد الطعن. الخادم بيرفض أي تاريخ مكتوب
// بإيد للميعاد ده، وبيطلب رقم الإعلان — فالاعلان لازم يتسجل هنا الأول، والشاشة
// بتعرض الساري والملغي، وبتسمح بتصحيح التاريخ أو الإلغاء بسبب مكتوب.

import { DateField } from '@/components/DateField';
import { useCallback, useEffect, useState } from 'react';
import { Bell, Pencil, Ban, Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { d, dt } from '@/lib/format';
import { toast } from '@/components/Toast';

type Notice = {
  id: string;
  notifiedAt?: string | null;
  method?: string | null;
  referenceNo?: string | null;
  authority?: string | null;
  notes?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdByName?: string | null;
  createdAt?: string | null;
  active?: boolean;
  cancelled?: boolean;
};

type Payload = { judgmentId: string; activeNotificationId?: string | null; items: Notice[] };

const METHOD_LABEL: Record<string, string> = {
  BAILIFF: 'محضر قضائي',
  CLERK: 'قلم المحكمة',
  PUBLICATION: 'نشر',
  IN_PERSON: 'تسليم شخصي',
  ELECTRONIC: 'إلكتروني',
  OTHER: 'أخرى',
};

function methodLabel(m?: string | null): string {
  if (!m) return '—';
  // الخادم بيقبل أي نص في method؛ الشاشة مش بتعرض الكود الغريب زي ما هو.
  return METHOD_LABEL[m] ?? 'غير معروف';
}

export function JudgmentNotifications({ judgmentId, onChanged }: { judgmentId: string; onChanged?: () => void }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ notifiedAt: new Date().toISOString().slice(0, 10), method: 'BAILIFF', referenceNo: '', authority: '', notes: '' });
  const [open, setOpen] = useState(false);
  const [fixId, setFixId] = useState<string | null>(null);
  const [fixDate, setFixDate] = useState('');
  const [fixReason, setFixReason] = useState('');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await api<Payload>(`/judgments/${judgmentId}/notifications`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [judgmentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      await api(`/judgments/${judgmentId}/notifications`, {
        method: 'POST',
        body: {
          notifiedAt: form.notifiedAt,
          method: form.method,
          referenceNo: form.referenceNo || undefined,
          authority: form.authority || undefined,
          notes: form.notes || undefined,
        },
      });
      toast('اتسجل إعلان الحكم.');
      setOpen(false);
      setForm({ notifiedAt: new Date().toISOString().slice(0, 10), method: 'BAILIFF', referenceNo: '', authority: '', notes: '' });
      await load();
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function correct(id: string) {
    if (fixReason.trim().length < 3) {
      setError('سبب التصحيح مطلوب — ٣ حروف على الأقل.');
      return;
    }
    setBusy(true);
    try {
      await api(`/judgments/${judgmentId}/notifications/${id}`, { method: 'PATCH', body: { notifiedAt: fixDate, reason: fixReason.trim() } });
      toast('اتصحح تاريخ الإعلان.');
      setFixId(null);
      setFixReason('');
      await load();
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: string) {
    if (cancelReason.trim().length < 3) {
      setError('سبب الإلغاء مطلوب — ٣ حروف على الأقل.');
      return;
    }
    setBusy(true);
    try {
      await api(`/judgments/${judgmentId}/notifications/${id}/cancel`, { method: 'POST', body: { reason: cancelReason.trim() } });
      toast('اتلغى الإعلان.');
      setCancelId(null);
      setCancelReason('');
      await load();
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const active = data?.items.find((n) => n.id === data?.activeNotificationId) ?? null;
  const past = (data?.items ?? []).filter((n) => n.id !== data?.activeNotificationId);

  return (
    <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
          <Bell size={13} aria-hidden /> إعلان الحكم
        </span>
        {!open ? (
          <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => setOpen(true)}>
            <Plus size={13} aria-hidden /> سجّل إعلان الحكم
          </button>
        ) : null}
      </div>

      {error ? <div role="alert" className="mt-1 text-[11px] font-semibold" style={{ color: 'var(--danger)' }}>{error}</div> : null}

      {active ? (
        <div className="mt-2 rounded border px-2 py-1.5 text-[12px]" style={{ borderColor: 'var(--success-border)', background: 'var(--success-bg)' }}>
          <div className="font-semibold">الإعلان الساري: {d(active.notifiedAt)} — {methodLabel(active.method)}</div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {[active.referenceNo ? `مرجع ${active.referenceNo}` : null, active.authority, active.createdByName ? `سجّله ${active.createdByName}` : null].filter(Boolean).join(' — ') || '—'}
          </div>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => { setFixId(active.id); setFixDate(active.notifiedAt ?? ''); setFixReason(''); }}>
              <Pencil size={12} aria-hidden /> صحّح التاريخ
            </button>
            <button type="button" className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--danger)' }} onClick={() => { setCancelId(active.id); setCancelReason(''); }}>
              <Ban size={12} aria-hidden /> إلغاء الإعلان
            </button>
          </div>
          {fixId === active.id ? (
            <div className="mt-1 flex flex-wrap items-end gap-1">
              <DateField className="w-[190px]" value={fixDate} onChange={setFixDate} label="تاريخ الإعلان الصحيح" />
              <input className="input text-xs" placeholder="سبب التصحيح (إجباري)" value={fixReason} onChange={(e) => setFixReason(e.target.value)} />
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void correct(active.id)}>احفظ التصحيح</button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setFixId(null)}>إلغاء</button>
            </div>
          ) : null}
          {cancelId === active.id ? (
            <div className="mt-1 flex flex-wrap items-end gap-1">
              <input className="input text-xs" placeholder="سبب الإلغاء (إجباري)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void cancel(active.id)}>أكّد الإلغاء</button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setCancelId(null)}>رجوع</button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">مفيش إعلان ساري على الحكم ده. الميعاد اللي بدايته إعلان الحكم مش هيتحسب من غيره.</p>
      )}

      {past.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {past.map((n) => (
            <li key={n.id} className="rounded border border-[var(--border)] px-2 py-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span className="font-semibold">ملغي:</span> {d(n.notifiedAt)} — {methodLabel(n.method)}
              {n.cancelReason ? ` — السبب: ${n.cancelReason}` : ''}
              {n.cancelledAt ? ` — ${dt(n.cancelledAt)}` : ''}
            </li>
          ))}
        </ul>
      ) : null}

      {open ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-[11px] font-semibold text-[var(--text-muted)]">
            تاريخ الإعلان
            <DateField className="mt-1" value={form.notifiedAt} onChange={(v) => setForm({ ...form, notifiedAt: v })} label="تاريخ الإعلان" />
          </label>
          <label className="text-[11px] font-semibold text-[var(--text-muted)]">
            الطريقة
            <select className="input mt-1" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              {Object.entries(METHOD_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-semibold text-[var(--text-muted)]">
            رقم المرجع
            <input className="input mt-1" value={form.referenceNo} onChange={(e) => setForm({ ...form, referenceNo: e.target.value })} placeholder="رقم المحضر أو الإعلان" />
          </label>
          <label className="text-[11px] font-semibold text-[var(--text-muted)]">
            الجهة
            <input className="input mt-1" value={form.authority} onChange={(e) => setForm({ ...form, authority: e.target.value })} placeholder="الجهة اللي أعلنت" />
          </label>
          <label className="text-[11px] font-semibold text-[var(--text-muted)] sm:col-span-2">
            ملاحظات (اختياري)
            <input className="input mt-1" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" className="btn btn-sm" disabled={busy || !form.notifiedAt} onClick={() => void create()}>
              {busy ? 'جارٍ التسجيل…' : 'سجّل الإعلان'}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>إلغاء</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
