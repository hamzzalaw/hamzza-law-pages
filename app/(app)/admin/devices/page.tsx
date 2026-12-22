'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminNav } from '@/features/ui/admin-nav';
import { SESSION_FORMS, arNum, counted } from '@/lib/ar';
import { can } from '@/lib/permissions';

type Device = {
  id: string;
  user?: string | null;
  username?: string | null;
  userId?: string | null;
  ip?: string | null;
  createdAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  lastSeenAt?: string | null;
  status?: string | null;
  browser?: string | null;
  os?: string | null;
  kind?: string | null;
  current?: boolean;
};

const KIND_LABEL: Record<string, string> = { desktop: 'كمبيوتر', mobile: 'موبايل', tablet: 'تابلت' };

export default function AdminDevicesPage() {
  const { me } = useAuth();
  // إدارة الأجهزة صلاحية `settings:manage` — نفس اللي الخادم بيحرس بيه.
  const isAdmin = can(me?.permissions, 'settings:manage');
  const [rows, setRows] = useState<Device[] | null>(null);
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<Device[]>(`/auth/security/devices${all && isAdmin ? '?all=1' : ''}`);
      setRows(Array.isArray(res) ? res : []);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
    }
  }, [all, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  async function revoke(d: Device) {
    setBusy(d.id);
    setError(null);
    setOk(null);
    try {
      await api(`/auth/security/devices/${d.id}/revoke`, { method: 'POST' });
      setOk(`تم إنهاء جلسة ${d.browser ?? ''} ${d.os ?? ''}`.trim());
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const active = (rows ?? []).filter((d) => d.status !== 'ended').length;

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">الجلسات</h1>
        <p className="muted mt-1">
          {rows ? `${counted(rows.length, SESSION_FORMS)} — ${arNum(active)} مفتوحة` : 'جارٍ التحميل…'} — آخر 30 يومًا، بأسماء المتصفح ونظام التشغيل اللي دخلت منه. الجلسة الحالية معلّمة، وإنهاؤها معناه تسجيل خروج.
        </p>
      </header>

      <AdminNav />

      <Flash ok={ok} error={error} />

      <div className="flex flex-wrap items-center gap-2">
        {isAdmin ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            كل المستخدمين
          </label>
        ) : null}
        <button type="button" className="btn-ghost text-xs" onClick={load}>
          تحديث
        </button>
      </div>

      {!rows && !error ? <Spinner label="جارٍ تحميل الجلسات…" /> : null}
      {rows && rows.length === 0 && !error ? <Empty>لا جلسات مسجلة في آخر 30 يومًا.</Empty> : null}

      {rows && rows.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-right text-xs text-[var(--text-muted)]">
                <th className="px-3 py-2">المستخدم</th>
                <th className="px-3 py-2">الجهاز</th>
                <th className="px-3 py-2">IP</th>
                <th className="px-3 py-2">آخر نشاط</th>
                <th className="px-3 py-2">الحالة</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const ended = d.status === 'ended';
                return (
                  <tr key={d.id} className="border-t border-[var(--border)] align-middle">
                    <td className="px-3 py-2">
                      <div className="font-semibold text-navy">{d.user ?? '—'}</div>
                      <div className="text-xs text-[var(--text-muted)]">{d.username ?? ''}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{[d.browser, d.os].filter(Boolean).join(' — ') || '—'}</div>
                      <div className="text-xs text-[var(--text-muted)]">{KIND_LABEL[d.kind ?? ''] ?? d.kind ?? ''}</div>
                    </td>
                    <td className="px-3 py-2 text-[var(--text-muted)]" dir="ltr">
                      {d.ip ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{d.lastSeenAt ? dt(d.lastSeenAt) : d.createdAt ? dt(d.createdAt) : '—'}</td>
                    <td className="px-3 py-2">
                      {d.current ? <span className="badge bg-[var(--success-bg)] text-ok">الجلسة الحالية</span> : null}
                      {!d.current && !ended ? <span className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]">مفتوحة</span> : null}
                      {ended ? <span className="badge bg-[var(--danger-bg)] text-danger">منتهية</span> : null}
                    </td>
                    <td className="px-3 py-2 text-left">
                      {d.current ? (
                        <span className="text-xs text-[var(--text-muted)]">اخرج من الحساب لإنهائها</span>
                      ) : ended ? null : (
                        <button type="button" className="text-xs font-semibold text-danger disabled:opacity-50" disabled={busy === d.id} onClick={() => revoke(d)}>
                          {busy === d.id ? '…' : 'إنهاء الجلسة'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
