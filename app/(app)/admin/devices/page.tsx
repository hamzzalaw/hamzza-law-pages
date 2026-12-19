'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
import { api, apiSafe, setToken, errorText } from '@/lib/api';
import { BASE_PATH } from '@/lib/base';
import { arNum } from '@/lib/ar';
import { dt } from '@/lib/format';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';
import { PushNotifications } from '@/components/PushNotifications';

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
  const { me, logout } = useAuth();
  const isAdmin = (me?.roles ?? []).includes('ADMIN');
  const [rows, setRows] = useState<Device[] | null>(null);
  // الشاشة دي في «الإدارة»، والمدير بيفتحها عشان يشوف المكتب كله. الافتراضي
  // نطاق المكتب (all=1)؛ المفتاح بيضيّقه على جلساته هو.
  const [all, setAll] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Ending a colleague's session cannot be undone, so it takes a second tap.
  const [confirmId, setConfirmId] = useState<string | null>(null);
  // Ending every session signs this one out too, so it asks first and then leaves.
  const [confirmAll, setConfirmAll] = useState(false);
  const [allBusy, setAllBusy] = useState(false);
  // إلغاء كل جلسات المكتب (POST /auth/security/devices/revoke-all) — بيقفل جلسة
  // المكتب كلها، فبيسأل الأول وبيقول العدد اللي رجع من الخادم.
  const [confirmFirm, setConfirmFirm] = useState(false);
  const [firmBusy, setFirmBusy] = useState(false);
  // الأرقام من مسار الملخص: القايمة نفسها بترجّع صفوف بس من غير إجمالي،
  // فعدّادها كان بيقول عدد الصفحة مش عدد المكتب.
  const [summary, setSummary] = useState<{ active?: number; ended?: number; total?: number; windowDays?: number; scope?: string } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const scope = all && isAdmin ? '?all=1' : '';
      const [res, sum] = await Promise.all([
        api<Device[]>(`/auth/security/devices${scope}`),
        apiSafe<{ active?: number; ended?: number; total?: number; windowDays?: number; scope?: string }>(`/auth/security/devices/summary${scope}`),
      ]);
      setRows(Array.isArray(res) ? res : []);
      setSummary(sum ?? null);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
      setSummary(null);
    }
  }, [all, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  async function logoutAll() {
    setAllBusy(true);
    try {
      // The server ends the other sessions and keeps this one, which is what the
      // screen promises. Dropping our own token here would sign this device out
      // too and make the promise a lie, so the token stays and the list reloads.
      const res = await api<{ ok?: boolean; revoked?: number }>('/auth/security/logout-all', { method: 'POST' });
      const ended = typeof res?.revoked === 'number' ? res.revoked : null;
      setConfirmAll(false);
      setAllBusy(false);
      setOk(ended === null ? 'أُوقفت الجلسات الأخرى، وهذه الجلسة ما زالت مفتوحة.' : `أُوقفت ${arNum(ended)} جلسة أخرى، وهذه الجلسة ما زالت مفتوحة.`);
      await load();
    } catch (e) {
      setError(errorText(e));
      setAllBusy(false);
      setConfirmAll(false);
    }
  }

  // POST /auth/logout-all ends every session including this one, so the screen
  // has to leave with it — a page that stays open after «خروج من كل الأجهزة»
  // would be showing a session that no longer exists.
  async function logoutEverywhere() {
    setAllBusy(true);
    setError(null);
    try {
      const res = await api<{ ok?: boolean; revoked?: number }>('/auth/logout-all', { method: 'POST' });
      const ended = typeof res?.revoked === 'number' ? res.revoked : null;
      setOk(ended === null ? 'اتقفلت كل الجلسات. جارٍ الرجوع لشاشة الدخول…' : `اتقفلت ${arNum(ended)} جلسة، ومنها الجلسة دي. جارٍ الرجوع لشاشة الدخول…`);
      await logout();
    } catch (e) {
      setError(errorText(e));
      setAllBusy(false);
    }
  }

  async function revokeFirm() {
    setFirmBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await api<{ ok?: boolean; revoked?: number; sessionsRevoked?: number }>('/auth/security/devices/revoke-all', { method: 'POST' });
      const n = Number(res?.revoked ?? res?.sessionsRevoked ?? 0);
      setConfirmFirm(false);
      setOk(`اتلغت ${arNum(n)} جلسة على مستوى المكتب.`);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setFirmBusy(false);
    }
  }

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
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">جلسات الدخول</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {confirmAll ? (
            <>
              <button type="button" className="btn-err" disabled={allBusy} onClick={logoutAll}>
                {allBusy ? '…' : 'تأكيد إنهاء كل الجلسات التانية'}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmAll(false)}>
                إلغاء
              </button>
              <span className="muted text-xs">يُسجِّل خروج كل الأجهزة الأخرى، ويبقى هذا الجهاز داخلاً.</span>
            </>
          ) : (
            <>
              <button type="button" className="btn-err" disabled={allBusy} onClick={logoutEverywhere}>
                {allBusy ? '…' : 'خروج من كل الأجهزة (ومنها الجهاز ده)'}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmAll(true)}>
                إنهاء كل الجلسات التانية
              </button>
              {isAdmin ? (
                confirmFirm ? (
                  <span className="flex items-center gap-1">
                    <button type="button" className="btn-err" disabled={firmBusy} onClick={revokeFirm}>
                      {firmBusy ? '…' : 'تأكيد: هتقفل كل جلسات المكتب، ومنها جلستك'}
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => setConfirmFirm(false)}>
                      إلغاء
                    </button>
                  </span>
                ) : (
                  <button type="button" className="btn-err" onClick={() => setConfirmFirm(true)}>
                    إلغاء كل جلسات المكتب
                  </button>
                )
              ) : null}
            </>
          )}
        </div>
        <p className="muted mt-1">
          {summary && typeof summary.active === 'number'
            ? `${summary.scope === 'firm' ? 'جلسات المكتب' : 'جلساتك'}: ${arNum(summary.total ?? 0)} جلسة — ${arNum(summary.active)} مفتوحة`
            : rows
              ? `${arNum(rows.length)} جلسة — ${arNum(active)} مفتوحة`
              : 'جارٍ التحميل…'} — آخر {arNum(summary?.windowDays ?? 30)} يومًا، بأسماء المتصفح ونظام التشغيل اللي دخلت منه. الجلسة الحالية معلّمة، وإنهاؤها معناه تسجيل خروج.
        </p>
      </header>

      <AdminTabs />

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
              <tr className="text-right text-xs text-[var(--text-subtle)]">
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
                  <tr key={d.id} className="border-t border-slate-100 align-middle">
                    <td className="px-3 py-2">
                      <div className="font-semibold text-[var(--text)]">{d.user ?? '—'}</div>
                      <div className="text-xs text-[var(--text-subtle)]">{d.username ?? ''}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{[d.browser, d.os].filter(Boolean).join(' · ') || '—'}</div>
                      <div className="text-xs text-[var(--text-subtle)]">{KIND_LABEL[d.kind ?? ''] ?? d.kind ?? ''}</div>
                    </td>
                    <td className="px-3 py-2 text-[var(--text-muted)]" dir="ltr">
                      {d.ip ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{d.lastSeenAt ? dt(d.lastSeenAt) : d.createdAt ? dt(d.createdAt) : '—'}</td>
                    <td className="px-3 py-2">
                      {d.current ? <span className="badge bg-emerald-50 text-ok">الجلسة الحالية</span> : null}
                      {!d.current && !ended ? <span className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]">مفتوحة</span> : null}
                      {ended ? <span className="badge bg-red-50 text-danger">منتهية</span> : null}
                    </td>
                    <td className="px-3 py-2 text-left">
                      {d.current ? (
                        <span className="text-xs text-[var(--text-subtle)]">اخرج من الحساب لإنهائها</span>
                      ) : ended ? null : (
                        confirmId === d.id ? (
                          <span className="flex flex-wrap items-center gap-2">
                            <button type="button" className="text-xs font-semibold text-danger disabled:opacity-50" disabled={busy === d.id} onClick={() => { setConfirmId(null); revoke(d); }}>
                              {busy === d.id ? '…' : 'تأكيد الإنهاء'}
                            </button>
                            <button type="button" className="text-xs text-[var(--text-muted)]" onClick={() => setConfirmId(null)}>
                              إلغاء
                            </button>
                          </span>
                        ) : (
                          <button type="button" className="text-xs font-semibold text-danger" onClick={() => setConfirmId(d.id)}>
                            إنهاء الجلسة
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <PushNotifications />
    </div>
  );
}
