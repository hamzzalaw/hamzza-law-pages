'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminNav } from '@/features/ui/admin-nav';
import { ar } from '../../../../../src/i18n/ar.ts';
import { can } from '@/lib/permissions';

// A removed user keeps their rows in the office history, so they are listed
// here with their roles and removal date, and restored rather than re-created.
type Removed = {
  id: string;
  username: string;
  email?: string | null;
  fullNameAr: string;
  jobTitle?: string | null;
  phone?: string | null;
  isActive: boolean;
  deletedAt?: string | null;
  roles: string[];
  roleNames: string[];
  isAdmin: boolean;
};

type RestoreRes = { user?: Removed; username: string; requestedUsername?: string; usernameAssigned?: boolean; mustChangePassword?: boolean };

const ROLE_LABEL: Record<string, string> = ar.enum.role as Record<string, string>;

// The office hands this password over in person, so it must be something a
// person can read off a screen and type: no look-alike characters.
function suggestPassword(): string {
  const letters = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const marks = '@#$%&*';
  const all = letters + digits + marks;
  const pick = (set: string) => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return set[buf[0] % set.length];
  };
  const out = [pick(letters), pick(digits), pick(marks)];
  while (out.length < 14) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i -= 1) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}

export default function RemovedUsersPage() {
  const { me } = useAuth();
  // المحذوفين جزء من إدارة المستخدمين: `user:manage`.
  const isAdmin = can(me?.permissions, 'user:manage');
  // قبل ما `/auth/me` يرجع، `me` بتبقى null و`isAdmin` false — فالمدير نفسه كان
  // بيشوف «هذه الصفحة لمدير المكتب فقط» للحظة قبل ما الشاشة ترجع تترسم.
  // الحالة دي «لسه مش عارف»، مش «مش مسموح».
  const mePending = me === null || me === undefined;

  const [rows, setRows] = useState<Removed[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [done, setDone] = useState<(RestoreRes & { issuedPassword: string }) | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<Removed[]>('/users/deleted');
      setRows(Array.isArray(res) ? res : []);
    } catch (e) {
      // ماينفعش نحط [] هنا: الصفوف بتبقى «مصفوفة فاضية» والشاشة تقول «لا يوجد
      // مستخدمون محذوفون» وهي أصلاً ماعرفتش تسأل الخادم.
      setError(errorText(e));
      setRows(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openRestore(u: Removed) {
    setOpen(open === u.id ? null : u.id);
    setPassword(suggestPassword());
    setUsername('');
    setEmail('');
    setError(null);
  }

  async function restore(u: Removed) {
    setBusy(u.id);
    setError(null);
    try {
      const body: any = { password };
      if (username.trim()) body.username = username.trim();
      if (email.trim()) body.email = email.trim();
      const res = await api<RestoreRes>(`/users/${u.id}/restore`, { method: 'POST', body });
      setDone({ ...res, username: res.username ?? u.username, issuedPassword: password });
      setOpen(null);
      setPassword('');
      setCopied(false);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function copyAll() {
    if (!done) return;
    try {
      await navigator.clipboard.writeText(`اسم الدخول: ${done.username}\nكلمة المرور: ${done.issuedPassword}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (mePending) {
    return (
      <div className="space-y-5">
        <header>
          <div className="kicker">الإدارة</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">المستخدمون المحذوفون</h1>
        </header>
        <p className="muted text-sm">جارٍ التحقق من صلاحياتك…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="space-y-5">
        <header>
          <div className="kicker">الإدارة</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">المستخدمون المحذوفون</h1>
        </header>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">هذه الصفحة لمدير المكتب فقط.</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">المستخدمون المحذوفون</h1>
        <p className="muted mt-1">الحذف يوقف الدخول ويُبقي الاسم في سجل الحركات. يمكن إعادة الحساب من هنا بكلمة مرور جديدة.</p>
      </header>

      <AdminNav />
      <Flash error={error} />

      {done ? (
        <section className="card card-pad space-y-2">
          <h2 className="h-title">تم استرجاع {done.user?.fullNameAr ?? 'المستخدم'}</h2>
          <p className="muted text-sm">سلّم هذه البيانات لصاحبها. لن تظهر كلمة المرور مرة أخرى، وإن فُقدت فأعد التصفير من صفحة المستخدمين.</p>
          <div className="rounded-lg bg-navy p-3 font-mono text-sm text-white" dir="ltr">
            <div>username: {done.username}</div>
            <div>password: {done.issuedPassword}</div>
          </div>
          {done.usernameAssigned ? (
            <p className="text-sm text-warn">
              كان الاسم السابق محجوزًا، فتم إنشاء اسم جديد: <span className="font-semibold" dir="ltr">{done.username}</span> — وهو الاسم الذي يدخل به.
            </p>
          ) : null}
          <p className="muted text-xs">كلمة المرور مؤقتة، وبيتطلب منه يغيّرها أول دخول.</p>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={copyAll}>
              {copied ? 'اتنسخ ✓' : 'انسخ البيانات'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setDone(null)}>
              إغلاق
            </button>
          </div>
        </section>
      ) : null}

      {error ? (
        <div className="card card-pad" role="alert">
          <p role="alert" className="text-sm text-danger">{error}</p>
          <button type="button" className="btn-ghost mt-2" onClick={() => void load()}>
            إعادة المحاولة
          </button>
        </div>
      ) : null}

      {!rows && !error ? <Spinner label="جارٍ تحميل المحذوفين…" /> : null}
      {rows && rows.length === 0 && !error ? <Empty>لا يوجد مستخدمون محذوفون.</Empty> : null}

      {rows && rows.length > 0 ? (
        <div className="space-y-3">
          {rows.map((u) => (
            <div key={u.id} className="card card-pad">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{u.fullNameAr}</span>
                    {(u.roleNames?.length ? u.roleNames : (u.roles ?? []).map((r) => ROLE_LABEL[r] ?? r)).map((r) => (
                      <span key={r} className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                        {r}
                      </span>
                    ))}
                    <span className="badge bg-[var(--danger-bg)] text-danger">محذوف</span>
                  </div>
                  <div className="muted mt-1 text-xs">
                    {u.username}
                    {u.jobTitle ? ` — ${u.jobTitle}` : ''}
                    {u.email ? ` — ${u.email}` : ''}
                    {' — اتحذف: '}
                    {u.deletedAt ? dt(u.deletedAt) : '—'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button type="button" className="btn-gold" onClick={() => openRestore(u)}>
                    {open === u.id ? 'إلغاء' : 'رجّع المستخدم'}
                  </button>
                </div>
              </div>

              {open === u.id ? (
                <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="block text-xs">
                      <span className="muted">كلمة مرور مؤقتة * (8 حروف على الأقل)</span>
                      <div className="mt-1 flex gap-2">
                        <input className="input" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} />
                        <button type="button" className="btn-ghost whitespace-nowrap" onClick={() => setPassword(suggestPassword())}>
                          اقترح
                        </button>
                      </div>
                    </label>
                    <label className="block text-xs">
                      <span className="muted">اسم الدخول (اختياري)</span>
                      <input
                        className="input mt-1"
                        dir="ltr"
                        placeholder="سيتم استخدام الاسم الأصلي، ولو محجوز هنجيب اسم تاني"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="muted">البريد (اختياري)</span>
                      <input className="input mt-1" dir="ltr" placeholder={u.email ?? ''} value={email} onChange={(e) => setEmail(e.target.value)} />
                    </label>
                  </div>
                  <button type="button" className="btn-gold" disabled={busy === u.id || password.length < 8} onClick={() => restore(u)}>
                    {busy === u.id ? 'جارٍ الاسترجاع…' : 'استرجع الحساب'}
                  </button>
                  <p className="muted text-xs">الاسترجاع بيفتح الحساب بكلمة المرور دي، وبيتطلب منه يغيّرها أول دخول.</p>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="text-xs">
        <Link href="/admin/users" className="text-[var(--text)] hover:text-gold">
          ← رجوع للمستخدمين النشطين
        </Link>
      </div>
    </div>
  );
}
