'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { arNum, counted, NOTIFICATION_FORMS } from '@/lib/ar';
import { Empty, Spinner } from '@/components/ui';

type Notification = {
  id: string;
  type?: string | null;
  title?: string | null;
  body?: string | null;
  message?: string | null;
  createdAt?: string | null;
  readAt?: string | null;
  read?: boolean;
  isRead?: boolean;
  caseId?: string | null;
  caseNumber?: string | null;
  caseYear?: number | null;
  sessionId?: string | null;
  taskId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
};

// Where a notification row goes. The row itself only says what it is about:
// `entityType` + `entityId`, plus the case it belongs to. This app's detail
// pages are query-string routes, so the destination is built here rather than
// taken from the payload's own path shape.
function target(n: Notification): string | null {
  if (n.caseId) {
    const base = `/cases/view/?id=${encodeURIComponent(n.caseId)}`;
    if (n.entityType === 'LegalDeadline' && n.entityId) return `${base}#deadline-${encodeURIComponent(n.entityId)}`;
    if (n.sessionId) return `${base}#session-${encodeURIComponent(n.sessionId)}`;
    return base;
  }
  if (n.taskId) return '/tasks';
  return null;
}

function isUnread(n: Notification): boolean {
  if (typeof n.isRead === 'boolean') return !n.isRead;
  return !n.read && !n.readAt;
}

const TYPE_LABEL: Record<string, string> = {
  SESSION_REMINDER: 'تذكير جلسة',
  SESSION_CHANGED: 'تعديل موعد',
  MISSED_SESSION: 'جلسة بدون نتيجة',
  DEADLINE_APPROACHING: 'ميعاد قانوني',
  EXPERT_APPOINTMENT: 'موعد خبير',
  TASK_OVERDUE: 'مهمة متأخرة',
  GENERAL: 'تنبيه',
};

const TYPE_STYLE: Record<string, string> = {
  MISSED_SESSION: 'bg-red-50 text-danger',
  DEADLINE_APPROACHING: 'bg-amber-50 text-amber-700',
  TASK_OVERDUE: 'bg-orange-50 text-orange-700',
  SESSION_REMINDER: 'bg-sky-50 text-sky-700',
};

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Notification[]; unread: number }>('/notifications');
      setItems(res.items ?? []);
      setUnread(res.unread ?? 0);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markAll() {
    setBusy(true);
    setError(null);
    try {
      await api('/notifications/read-all', { method: 'POST' });
      load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">التنبيهات</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">مركز التنبيهات</h1>
          <p className="muted mt-1">
            {items ? `${counted(unread, NOTIFICATION_FORMS)} غير مقروء من ${arNum(items.length)}` : 'جارٍ التحميل…'} — التنبيهات بتتولّد على الخادم من مواعيد حقيقية.
          </p>
        </div>
        {unread > 0 ? (
          <button onClick={markAll} disabled={busy} className="btn-ghost">{busy ? '…' : 'تحديد الكل كمقروء'}</button>
        ) : null}
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {items === null && !error ? <div className="card"><Spinner /></div> : null}
      {items && items.length === 0 ? <Empty>لا توجد تنبيهات الآن. تظهر هنا عند اقتراب موعد أو عند جلسة بلا نتيجة.</Empty> : null}

      {items && items.length > 0 ? (
        <div className="card divide-y" style={{ borderColor: 'var(--line)' }}>
          {items.map((n) => {
            const href = target(n);
            return (
            <div key={n.id} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-3 ${isUnread(n) ? 'bg-amber-50/40' : ''}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`badge ${TYPE_STYLE[n.type ?? 'GENERAL'] ?? 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}>{TYPE_LABEL[n.type ?? 'GENERAL'] ?? n.type}</span>
                  <span className="text-sm font-semibold">{n.title ?? '—'}</span>
                </div>
                {n.body ?? n.message ? <div className="muted mt-1">{n.body ?? n.message}</div> : null}
                {href ? (
                  <Link href={href} className="mt-1 inline-block text-xs font-semibold text-gold">
                    {n.caseNumber ? `قضية ${n.caseNumber}${n.caseYear ? `/${n.caseYear}` : ''}` : 'افتح ←'}
                    {n.entityType === 'LegalDeadline' ? ' — الميعاد القانوني' : ''}
                    {' ←'}
                  </Link>
                ) : null}
              </div>
              <div className="shrink-0 text-xs text-[var(--text-subtle)]">{n.createdAt ? dt(n.createdAt) : ''}</div>
            </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
