'use client';

import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { STATUS_LABEL } from '@/lib/format';

const ALLOWED = Object.keys(STATUS_LABEL).filter((k) => k !== 'ARCHIVED');

export function StatusForm({ caseId, current, onDone }: { caseId: string; current: string; onDone?: () => void }) {
  const [status, setStatus] = useState(current);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await api(`/cases/${caseId}/status`, { body: { status, reason: reason || null } });
      setOk(`تم تحديث الحالة إلى «${STATUS_LABEL[status] ?? status}»`);
      setReason('');
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <select value={status} onChange={(e) => setStatus(e.target.value)} className="input">
        {ALLOWED.map((k) => (
          <option key={k} value={k}>{STATUS_LABEL[k]}</option>
        ))}
      </select>
      <input value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="سبب التغيير (اختياري)" />
      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-xs text-danger">{error}</div> : null}
      {ok ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-3 py-2 text-xs text-ok">{ok}</div> : null}
      <button className="btn-primary w-full" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ الحالة'}</button>
    </form>
  );
}
