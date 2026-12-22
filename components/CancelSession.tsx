'use client';

import { useState } from 'react';
import { api, ApiError, errorText } from '@/lib/api';

// POST /api/sessions/:id/cancel {reason} — the only honest way to close a hearing
// that was adjourned or dropped before it happened. Without it the office had to
// record STRUCK_OFF (شطب), which is a different legal fact and would sit in the
// record forever. The server refuses it on a session that already has a decision
// (correct that decision instead) and on COMPLETED/MISSED, and says why.
export function CancelSession({
  sessionId,
  status,
  hasDecision,
  onDone,
}: {
  sessionId: string;
  status?: string | null;
  hasDecision?: boolean;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  // The server owns the rule; this only avoids showing a control that can never
  // succeed on a decided or already-closed hearing.
  const closed = status === 'CANCELLED' || status === 'COMPLETED' || status === 'MISSED';
  if (closed || hasDecision) {
    return status === 'CANCELLED' ? <span className="text-xs text-[var(--text-subtle)]">ملغاة</span> : null;
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api(`/sessions/${sessionId}/cancel`, { method: 'POST', body: { reason: reason.trim() } });
      setOk('اتلغت الجلسة، والحدث التقويمي اتقفل معاها.');
      setOpen(false);
      setReason('');
      onDone?.();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setError(errorText(e));
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (ok) return <span className="text-xs font-semibold text-ok">{ok}</span>;

  if (!open) {
    return (
      <button type="button" className="text-xs text-[var(--text-muted)] hover:text-[var(--danger)]" onClick={() => setOpen(true)}>
        إلغاء الجلسة
      </button>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <input
        className="input"
        style={{ maxWidth: '14rem' }}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="سبب الإلغاء (إلزامي)"
      />
      <button type="button" className="text-xs font-semibold text-danger" disabled={busy || reason.trim().length < 3} onClick={submit}>
        {busy ? '…' : 'أكّد الإلغاء'}
      </button>
      <button type="button" className="text-xs text-[var(--text-muted)]" onClick={() => { setOpen(false); setError(null); }}>
        تراجع
      </button>
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </span>
  );
}
