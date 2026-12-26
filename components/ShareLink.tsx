'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { MINUTE_FORMS, arNum, counted } from '@/lib/ar';
import { LoadFailed } from '@/features/ui/kit';

// A link that leaves the office. POST /api/documents/:id/share-link takes
// {expiresInMinutes, reason} and answers {url, tokenId, expiresAt,
// expiresInMinutes, maxExpiresInMinutes}; the server caps the life at 10080
// minutes (7 days) and says so in maxExpiresInMinutes rather than silently
// shortening it. Every open is recorded, and the list below is the point of the
// whole thing: who opened it, when, and from where.
type ShareLink = {
  tokenId: string;
  state?: string;
  openCount?: number;
  lastOpenedAt?: string | null;
  lastOpenedIp?: string | null;
  issuedByName?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  revokedReason?: string | null;
};

const STATE_LABEL: Record<string, string> = {
  ACTIVE: 'شغال',
  EXPIRED: 'انتهى',
  REVOKED: 'ملغي',
};

const DURATIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 60, label: 'ساعة' },
  { minutes: 1440, label: '24 ساعة' },
  { minutes: 10080, label: '7 أيام' },
];

export function ShareLinkButton({ documentId }: { documentId: string }) {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(1440);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ url: string; expiresAt?: string; expiresInMinutes?: number; maxExpiresInMinutes?: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  // فشل التحميل كان بيبان «مفيش روابط» — يعني رابط شغّال بيبان كأنه مش موجود.
  const [linksFailed, setLinksFailed] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const loadLinks = useCallback(async () => {
    try {
      const res = await api<{ items?: ShareLink[]; links?: ShareLink[] }>(`/documents/${documentId}/share-links`);
      setLinks(res?.items ?? res?.links ?? []);
      setLinksFailed(false);
    } catch {
      setLinksFailed(true);
    }
  }, [documentId]);

  useEffect(() => {
    if (open) void loadLinks();
  }, [open, loadLinks]);

  async function issue() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await api<{ url: string; expiresAt?: string; expiresInMinutes?: number; maxExpiresInMinutes?: number }>(
        `/documents/${documentId}/share-link`,
        { method: 'POST', body: { expiresInMinutes: minutes, reason: reason.trim() } },
      );
      setMade(res);
      setReason('');
      await loadLinks();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(tokenId: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/documents/${documentId}/share-links/${tokenId}/revoke`, {
        method: 'POST',
        body: { reason: revokeReason.trim() },
      });
      setRevoking(null);
      setRevokeReason('');
      await loadLinks();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="text-xs font-semibold text-[var(--accent-ink)] hover:underline" onClick={() => setOpen(true)}>
        رابط للموكل
      </button>
    );
  }

  return (
    <div className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">رابط للموكل</span>
        <button type="button" className="text-[var(--text-muted)]" onClick={() => { setOpen(false); setMade(null); setError(null); }}>
          إغلاق
        </button>
      </div>

      {/* التحذير قبل الإصدار، مش بعده: الرابط بيسيب المكتب. */}
      <p className="mt-2 rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1.5 text-[11px] text-[var(--warning-ink)]">
        أي حد عنده الرابط ده يفتح المستند من غير تسجيل دخول لحد ما ينتهي — وكل فتح بيتسجل باسم صاحبه ووقته.
      </p>

      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="muted block text-[11px]">المدة</span>
          <select className="input mt-1" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {DURATIONS.map((d) => (
              <option key={d.minutes} value={d.minutes}>{d.label}</option>
            ))}
          </select>
        </label>
        <label className="block min-w-[12rem] flex-1">
          <span className="muted block text-[11px]">السبب (إلزامي)</span>
          <input className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: بناءً على طلب الموكل لمراجعة المذكرة" />
        </label>
        <button type="button" className="btn-gold" disabled={busy || reason.trim().length < 3} onClick={issue}>
          {busy ? 'جارٍ الإنشاء…' : 'أنشئ الرابط'}
        </button>
      </div>

      {error ? <p role="alert" className="mt-2 text-danger">{error}</p> : null}

      {made ? (
        <div className="mt-2 rounded border border-[var(--border)] bg-[var(--surface)] p-2">
          <div className="break-all font-mono text-[11px]" dir="ltr">{made.url}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(made.url);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? 'اتنسخ' : 'انسخ الرابط'}
            </button>
            <span className="muted text-[11px]">
              ينتهي {made.expiresAt ? dt(made.expiresAt) : '—'}
              {typeof made.expiresInMinutes === 'number' ? ` — ${counted(made.expiresInMinutes, MINUTE_FORMS)}` : ''}
              {typeof made.maxExpiresInMinutes === 'number' && made.expiresInMinutes === made.maxExpiresInMinutes ? ` (السقف ${counted(made.maxExpiresInMinutes, MINUTE_FORMS)})` : ''}
            </span>
          </div>
        </div>
      ) : null}

      <div className="mt-3">
        <div className="font-semibold">الروابط الصادرة</div>
        {linksFailed ? (
          <LoadFailed what="روابط المشاركة" onRetry={() => void loadLinks()} />
        ) : links === null ? (
          <p className="muted mt-1">جارٍ التحميل…</p>
        ) : links.length === 0 ? (
          <p className="muted mt-1">مفيش روابط صادرة للمستند ده.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {links.map((l) => (
              <li key={l.tokenId} className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="pill text-[10px]">{STATE_LABEL[l.state ?? ''] ?? l.state ?? '—'}</span>
                  <span>{arNum(l.openCount ?? 0)} فتح</span>
                  <span className="muted">آخر فتح: {l.lastOpenedAt ? dt(l.lastOpenedAt) : '—'}</span>
                  <span className="muted">IP: {l.lastOpenedIp ?? '—'}</span>
                  <span className="muted">أصدره: {l.issuedByName ?? '—'}</span>
                  <span className="muted">ينتهي: {l.expiresAt ? dt(l.expiresAt) : '—'}</span>
                  {l.state === 'ACTIVE' ? (
                    revoking === l.tokenId ? (
                      <>
                        <input className="input" value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="سبب الإلغاء" />
                        <button type="button" className="text-danger" disabled={busy || revokeReason.trim().length < 3} onClick={() => revoke(l.tokenId)}>
                          ألغِ الرابط
                        </button>
                        <button type="button" className="muted" onClick={() => setRevoking(null)}>تراجع</button>
                      </>
                    ) : (
                      <button type="button" className="text-danger" onClick={() => setRevoking(l.tokenId)}>إلغاء</button>
                    )
                  ) : null}
                </div>
                {l.revokedReason ? <div className="muted text-[11px]">سبب الإلغاء: {l.revokedReason}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
