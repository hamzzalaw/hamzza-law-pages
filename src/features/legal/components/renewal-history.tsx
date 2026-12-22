'use client';

import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { renewalMethodLabel } from '../renewal-methods';
import { dateYMD } from '@/features/ui/format';

type Renewal = {
  id: string;
  sessionId?: string | null;
  sessionDate?: string | null;
  notifiedAt?: string | null;
  method?: string | null;
  notes?: string | null;
  recordedAt?: string | null;
};

// تاريخ إعلانات التجديد لميعاد واحد. الخادم بيرجّع `renewals` في تفاصيل الميعاد
// (`GET /deadlines/:id`)، مش في القايمة — فالقراءة بتحصل لما المستخدم يطلبها.
export function RenewalHistory({ deadlineId }: { deadlineId: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Renewal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (rows !== null) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ renewals?: Renewal[] }>(`/deadlines/${deadlineId}`);
      setRows(res.renewals ?? []);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={toggle} className="cursor-pointer text-[11.5px] font-bold" style={{ color: 'var(--accent-ink)' }}>
        {open ? 'اقفل تاريخ التجديد' : 'تاريخ التجديد'}
      </button>
      {open ? (
        <div className="mt-1.5 text-[11.5px] leading-6" style={{ color: 'var(--text-muted)' }}>
          {busy ? <div>بنقرا الإعلانات…</div> : null}
          {error ? (
            <div role="alert" style={{ color: 'var(--danger)' }}>
              {error}
            </div>
          ) : null}
          {rows && rows.length === 0 ? <div>مفيش إعلان تجديد متسجل على الميعاد ده.</div> : null}
          {rows && rows.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {rows.map((r) => (
                <li key={r.id}>
                  <span className="font-semibold">{renewalMethodLabel(r.method)}</span>
                  {r.notifiedAt ? <span> — إعلان {dateYMD(r.notifiedAt)}</span> : null}
                  {r.sessionDate ? <span> — جلسة {dateYMD(r.sessionDate)}</span> : null}
                  {r.notes ? <span> — {r.notes}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
