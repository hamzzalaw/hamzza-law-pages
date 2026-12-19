'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

type User = {
  id: string;
  username: string;
  email?: string | null;
  fullNameAr: string;
  jobTitle?: string | null;
  phone?: string | null;
  branchId?: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  lastLoginAt?: string | null;
  // الخادم بيرجّع عدد الجلسات المفتوحة لكل مستخدم في نفس الصف.
  openSessions?: number;
  createdAt?: string | null;
  roles: string[];
  roleNames: string[];
  isAdmin: boolean;
};

type Role = { id: string; key: string; nameAr: string };

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'مدير المكتب',
  LAWYER: 'محامي',
  SECRETARY: 'موظف إداري',
  ACCOUNTANT: 'محاسب',
};

const EMPTY_NEW = { username: '', fullNameAr: '', role: 'SECRETARY', password: '', jobTitle: '', phone: '', email: '' };

export default function AdminUsersPage() {
  const { me } = useAuth();
  const isAdmin = (me?.roles ?? []).includes('ADMIN');

  const [rows, setRows] = useState<User[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Deactivating ends every session that person has, so it takes a second tap.
  const [confirmStop, setConfirmStop] = useState<string | null>(null);
  // إلغاء كل جلسات مستخدم بيسأل الأول، ومكتوب في الزرار إيه اللي هيحصل.
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  // Deleting removes the account from sign-in and keeps the name in the audit
  // log, so it takes a second tap and says what it does before it does it.
  // Granting office manager widens what that person can see and change in the
  // whole office, so it is a separate panel with its own confirm step.
  const [rolePanel, setRolePanel] = useState<string | null>(null);
  const [rolePick, setRolePick] = useState<string>('');
  // إعادة تعيين التحقق بخطوتين: بتشيل السر وتقطع جلسات الحساب، فبتاخد سببًا
  // مكتوب وتأكيدًا قبل التنفيذ.
  const [twoFaPanel, setTwoFaPanel] = useState<string | null>(null);
  const [twoFaReason, setTwoFaReason] = useState('');

  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  // المعطّل مخفي افتراضيًا: القايمة بتفتح على النشطين، والموقوفين بيتشافوا بفلتر.
  const [state, setState] = useState('active');

  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ ...EMPTY_NEW });
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<User> & { role?: string }>({});
  const [resetting, setResetting] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<User[]>('/users?limit=500');
      setRows(Array.isArray(res) ? res : []);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
    api<Role[]>('/roles')
      .then((r) => setRoles(Array.isArray(r) ? r : []))
      .catch(() => setRoles([]));
  }, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim();
    return (rows ?? []).filter((u) => {
      if (role && !(u.roles ?? []).includes(role)) return false;
      if (state === 'active' && !u.isActive) return false;
      if (state === 'inactive' && u.isActive) return false;
      if (!needle) return true;
      return [u.fullNameAr, u.username, u.jobTitle, u.email, u.phone, ...(u.roleNames ?? [])]
        .filter(Boolean)
        .some((v) => String(v).includes(needle));
    });
  }, [rows, q, role, state]);

  const active = (rows ?? []).filter((u) => u.isActive).length;

  async function run(key: string, fn: () => Promise<string>) {
    setBusy(key);
    setError(null);
    setOk(null);
    try {
      setOk(await fn());
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const create = () =>
    run('create', async () => {
      if (draft.password.length < 8) throw new Error('كلمة المرور لازم تكون 8 حروف على الأقل.');
      const body: any = { username: draft.username.trim(), fullNameAr: draft.fullNameAr.trim(), role: draft.role, password: draft.password };
      if (draft.jobTitle.trim()) body.jobTitle = draft.jobTitle.trim();
      if (draft.phone.trim()) body.phone = draft.phone.trim();
      if (draft.email.trim()) body.email = draft.email.trim();
      const created = await api<User>('/users', { body });
      setCreating(false);
      setDraft({ ...EMPTY_NEW });
      return `تم إنشاء المستخدم ${created?.fullNameAr ?? body.fullNameAr}. كلمة المرور مؤقتة، وبيتطلب منه يغيّرها أول دخول.`;
    });

  const saveEdit = (u: User) =>
    run(u.id, async () => {
      const body: any = {};
      (['fullNameAr', 'username', 'email', 'jobTitle', 'phone'] as const).forEach((k) => {
        const v = (editDraft as any)[k];
        if (v !== undefined && v !== null && String(v) !== String((u as any)[k] ?? '')) body[k] = String(v).trim();
      });
      if (Object.keys(body).length === 0) throw new Error('لا يوجد تغيير محفوظ.');
      await api(`/users/${u.id}`, { method: 'PATCH', body });
      setEditing(null);
      setEditDraft({});
      return `تم تحديث ${u.fullNameAr}.`;
    });

  const toggle = (u: User) =>
    run(u.id, async () => {
      await api(`/users/${u.id}/${u.isActive ? 'deactivate' : 'activate'}`, { method: 'POST' });
      return u.isActive ? `تم إيقاف ${u.fullNameAr} وإنهاء جلساته.` : `تم تنشيط ${u.fullNameAr}.`;
    });

  // POST /users/:id/revoke-sessions — الخادم بيرجّع عدد الجلسات اللي اتلغت،
  // والعدد بيتعرض زي ما رجع مش محسوب هنا.
  const revokeAllSessions = (u: User) =>
    run(`revoke-${u.id}`, async () => {
      const res = await api<{ revoked?: number; sessionsRevoked?: number }>(`/users/${u.id}/revoke-sessions`, { method: 'POST' });
      const n = Number(res?.revoked ?? res?.sessionsRevoked ?? 0);
      setConfirmRevoke(null);
      await load();
      return `اتلغت ${arNum(n)} جلسة لـ${u.fullNameAr}.`;
    });

  const resetTwoFactor = (u: User) =>
    run(`2fa-${u.id}`, async () => {
      const reason = twoFaReason.trim();
      if (reason.length < 3) throw new Error('اكتب سبب إعادة التعيين (٣ أحرف على الأقل) — بيتسجل في السجل.');
      const res = await api<{ ok?: boolean; sessionsRevoked?: number }>(`/users/${u.id}/2fa-reset`, {
        method: 'POST',
        body: { reason },
      });
      setTwoFaPanel(null);
      setTwoFaReason('');
      return `اتفصلت ${arNum(Number(res?.sessionsRevoked ?? 0))} جلسة، والموظف يعيد الإعداد.`;
    });

  const changeRole = (u: User) =>
    run(u.id, async () => {
      const res = await api<User>(`/users/${u.id}`, { method: 'PATCH', body: { role: rolePick } });
      setRolePanel(null);
      setRolePick('');
      const names = (res?.roleNames ?? []).join('، ');
      return `أصبح دور ${u.fullNameAr}: ${names || ROLE_LABEL[rolePick] || rolePick}.`;
    });

  const resetPassword = (u: User) =>
    run(u.id, async () => {
      if (newPassword.length < 8) throw new Error('كلمة المرور لازم تكون 8 حروف على الأقل.');
      await api(`/users/${u.id}/reset-password`, { body: { password: newPassword } });
      setResetting(null);
      setNewPassword('');
      return `تم تصفير كلمة مرور ${u.fullNameAr}. هيدخل بيها مرة واحدة وبيتطلب منه يغيّرها.`;
    });

  if (!isAdmin) {
    return (
      <div className="space-y-5">
        <header>
          <div className="kicker">الإدارة</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">المستخدمون والصلاحيات</h1>
        </header>
        <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">هذه الصفحة لمدير المكتب فقط.</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">المستخدمون والصلاحيات</h1>
        <p className="muted mt-1">
          {rows ? `${arNum(rows.length)} مستخدمًا — ${arNum(active)} نشط` : 'جارٍ التحميل…'} — المدير وحده يرى كل شيء، وهو الذي يمنح الباقي.
        </p>
      </header>

      <AdminTabs />
      <Flash ok={ok} error={error} />

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-gold" onClick={() => setCreating((v) => !v)}>
          {creating ? 'إغلاق' : '+ مستخدم جديد'}
        </button>
      </div>

      {creating ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">مستخدم جديد</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="muted">الاسم بالكامل *</span>
              <input className="input mt-1" value={draft.fullNameAr} onChange={(e) => setDraft({ ...draft, fullNameAr: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="muted">اسم الدخول * (حروف إنجليزية صغيرة وأرقام ونقطة)</span>
              <input className="input mt-1" dir="ltr" value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} placeholder="a.b" />
            </label>
            <label className="block text-sm">
              <span className="muted">الدور *</span>
              <select className="input mt-1" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
                {roles.length === 0 ? <option value="SECRETARY">موظف إداري</option> : null}
                {roles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.nameAr}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="muted">كلمة مرور مؤقتة * (8 حروف على الأقل)</span>
              <input className="input mt-1" dir="ltr" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="muted">الوظيفة</span>
              <input className="input mt-1" value={draft.jobTitle} onChange={(e) => setDraft({ ...draft, jobTitle: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="muted">التليفون</span>
              <input className="input mt-1" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="muted">البريد</span>
              <input className="input mt-1" dir="ltr" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            </label>
          </div>
          <button type="button" className="btn-gold" disabled={busy === 'create'} onClick={create}>
            {busy === 'create' ? 'جارٍ الإنشاء…' : 'إنشاء المستخدم'}
          </button>
          <p className="muted text-xs">
            {draft.role === 'ADMIN'
              ? 'مدير المكتب يرى ويغيّر كل شيء في المكتب. اختره فقط عند الحاجة الفعلية.'
              : 'المستخدم الجديد بيبدأ بكلمة مرور مؤقتة وبيتطلب منه يغيّرها أول دخول.'}
          </p>
        </section>
      ) : null}

      <div className="card card-pad space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            بحث
            <input className="input mt-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="الاسم أو اسم الدخول" />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            الدور
            <select value={role} onChange={(e) => setRole(e.target.value)} className="input mt-1">
            <option value="">كل الأدوار</option>
            {Object.entries(ROLE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            الحالة
            <select value={state} onChange={(e) => setState(e.target.value)} className="input mt-1">
            <option value="active">النشطون</option>
            <option value="inactive">الموقوفون</option>
            <option value="">الكل</option>
            </select>
          </label>
        </div>

        {!rows && !error ? <Spinner label="جارٍ تحميل المستخدمين…" /> : null}
        {rows && filtered.length === 0 ? <Empty>لا يوجد مستخدم مطابق — جرّب بحثًا أوسع أو امسح الفلاتر.</Empty> : null}

        {filtered.length > 0 ? (
          <div className="space-y-3">
            {filtered.map((u) => {
              const isEditing = editing === u.id;
              return (
                <div key={u.id} className="rounded-lg border border-slate-100 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--text)]">{u.fullNameAr}</span>
                        {(u.roles ?? []).map((r) => (
                          <span key={r} className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                            {ROLE_LABEL[r] ?? r}
                          </span>
                        ))}
                        <span className={`badge ${u.isActive ? 'bg-emerald-50 text-ok' : 'bg-red-50 text-danger'}`}>{u.isActive ? 'نشط' : 'موقوف'}</span>
                        {u.mustChangePassword ? <span className="badge bg-amber-50 text-warn">كلمة سر مؤقتة</span> : null}
                      </div>
                      <div className="muted mt-1 text-xs">
                        {u.username}
                        {u.jobTitle ? ` · ${u.jobTitle}` : ''}
                        {u.phone ? ` · ${u.phone}` : ''}
                        {' · آخر دخول: '}
                        {u.lastLoginAt ? dt(u.lastLoginAt) : 'لم يدخل بعد'}
                        {' · جلسات مفتوحة: '}
                        {arNum(u.openSessions ?? 0)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button type="button" className="btn-ghost" onClick={() => { setEditing(isEditing ? null : u.id); setEditDraft({}); }}>
                        {isEditing ? 'إلغاء' : 'تعديل'}
                      </button>
                      {u.isActive ? (
                        confirmStop === u.id ? (
                          <span className="flex items-center gap-1">
                            <button type="button" className="btn-err" disabled={busy === u.id} onClick={() => { setConfirmStop(null); toggle(u); }}>
                              {busy === u.id ? '…' : 'تأكيد الإيقاف'}
                            </button>
                            <button type="button" className="btn-ghost" onClick={() => setConfirmStop(null)}>
                              إلغاء
                            </button>
                          </span>
                        ) : (
                          <button type="button" className="btn-ghost" onClick={() => setConfirmStop(u.id)}>
                            إيقاف
                          </button>
                        )
                      ) : (
                        <button type="button" className="btn-ghost" disabled={busy === u.id} onClick={() => toggle(u)}>
                          تنشيط
                        </button>
                      )}
                      {confirmRevoke === u.id ? (
                        <span className="flex items-center gap-1">
                          <button type="button" className="btn-err" disabled={busy === `revoke-${u.id}`} onClick={() => revokeAllSessions(u)}>
                            {busy === `revoke-${u.id}` ? '…' : 'تأكيد: هتقفل كل جلساته دلوقتي'}
                          </button>
                          <button type="button" className="btn-ghost" onClick={() => setConfirmRevoke(null)}>
                            إلغاء
                          </button>
                        </span>
                      ) : (
                        <button type="button" className="btn-ghost" onClick={() => setConfirmRevoke(u.id)}>
                          إلغاء كل جلساته
                        </button>
                      )}
                      {!u.isAdmin ? (
                        <button type="button" className="btn-ghost" onClick={() => { setResetting(resetting === u.id ? null : u.id); setNewPassword(''); }}>
                          تصفير كلمة السر
                        </button>
                      ) : null}
                      <Link className="btn-ghost" href={`/admin/users/permissions?id=${u.id}`}>
                        الصلاحيات
                      </Link>
                      <Link className="btn-ghost" href={`/admin/users/cases?id=${u.id}`}>
                        القضايا المسموحة
                      </Link>
                      <button type="button" className="btn-ghost" onClick={() => { setTwoFaPanel(twoFaPanel === u.id ? null : u.id); setTwoFaReason(''); }}>
                        {twoFaPanel === u.id ? 'إلغاء' : 'إعادة تعيين التحقق بخطوتين'}
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => { setRolePanel(rolePanel === u.id ? null : u.id); setRolePick((u.roles ?? [])[0] ?? 'SECRETARY'); }}>
                        {rolePanel === u.id ? 'إلغاء' : 'تغيير الدور'}
                      </button>
                    </div>
                  </div>

                  {twoFaPanel === u.id ? (
                    <div className="mt-3 space-y-2 rounded-lg border border-[var(--danger-border)] bg-red-50 px-3 py-2 text-xs text-danger">
                      <div className="font-semibold">إعادة تعيين التحقق بخطوتين لـ{u.fullNameAr}</div>
                      <p>
                        بتشيل سر التحقق، وتوقف الخطوة التانية، وتصفّر المحاولات والقفل، وتمسح رموز الاسترجاع كلها، وتقطع كل جلسات
                        الحساب. الموظف بيدخل بكلمة المرور ويعيد الإعداد من جديد.
                      </p>
                      <label className="block">
                        <span>السبب (إلزامي، بيتسجل في السجل)</span>
                        <input
                          className="input mt-1"
                          value={twoFaReason}
                          onChange={(e) => setTwoFaReason(e.target.value)}
                          placeholder="مثال: الموظف غيّر تليفونه ومش معاه رموز الاسترجاع"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn-err"
                          disabled={busy === `2fa-${u.id}` || twoFaReason.trim().length < 3}
                          onClick={() => resetTwoFactor(u)}
                        >
                          {busy === `2fa-${u.id}` ? '…' : 'تأكيد إعادة التعيين'}
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setTwoFaPanel(null)}>
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {rolePanel === u.id ? (
                    <div className="mt-3 space-y-2 rounded-lg border border-[var(--warning-border)] bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <div className="font-semibold">تغيير دور {u.fullNameAr}</div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block">
                          <span className="muted">الدور</span>
                          <select className="input mt-1" value={rolePick} onChange={(e) => setRolePick(e.target.value)}>
                            {roles.map((r) => (
                              <option key={r.key} value={r.key}>
                                {r.nameAr}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="self-end">
                          <button type="button" className="btn-gold" disabled={busy === u.id || !rolePick} onClick={() => changeRole(u)}>
                            {busy === u.id ? 'جارٍ الحفظ…' : 'تأكيد الدور'}
                          </button>
                        </div>
                      </div>
                      <p>
                        {rolePick === 'ADMIN'
                          ? 'مدير المكتب يرى ويغيّر كل شيء في المكتب: كل القضايا والموكلين والمستندات والمالية والمستخدمين. هل أنت متأكد؟'
                          : 'الدور يحدد الشاشات المتاحة والتغييرات المسموح بها. الصلاحيات التفصيلية تُضبط من «الصلاحيات».'}
                      </p>
                    </div>
                  ) : null}


                  {isEditing ? (
                    <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                      <label className="block text-xs">
                        <span className="muted">الاسم بالكامل</span>
                        <input className="input mt-1" value={(editDraft.fullNameAr ?? u.fullNameAr) as string} onChange={(e) => setEditDraft({ ...editDraft, fullNameAr: e.target.value })} />
                      </label>
                      <label className="block text-xs">
                        <span className="muted">اسم الدخول</span>
                        <input className="input mt-1" dir="ltr" value={(editDraft.username ?? u.username) as string} onChange={(e) => setEditDraft({ ...editDraft, username: e.target.value })} />
                      </label>
                      <label className="block text-xs">
                        <span className="muted">الوظيفة</span>
                        <input className="input mt-1" value={(editDraft.jobTitle ?? u.jobTitle ?? '') as string} onChange={(e) => setEditDraft({ ...editDraft, jobTitle: e.target.value })} />
                      </label>
                      <label className="block text-xs">
                        <span className="muted">التليفون</span>
                        <input className="input mt-1" dir="ltr" value={(editDraft.phone ?? u.phone ?? '') as string} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} />
                      </label>
                      <label className="block text-xs">
                        <span className="muted">البريد</span>
                        <input className="input mt-1" dir="ltr" value={(editDraft.email ?? u.email ?? '') as string} onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })} />
                      </label>
                      <div className="sm:col-span-2">
                        <button type="button" className="btn-gold" disabled={busy === u.id} onClick={() => saveEdit(u)}>
                          {busy === u.id ? 'جارٍ الحفظ…' : 'حفظ التعديل'}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {resetting === u.id ? (
                    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
                      <label className="block text-xs">
                        <span className="muted">كلمة مرور مؤقتة جديدة (8 حروف على الأقل)</span>
                        <input className="input mt-1" dir="ltr" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                      </label>
                      <button type="button" className="btn-gold" disabled={busy === u.id} onClick={() => resetPassword(u)}>
                        {busy === u.id ? 'جارٍ…' : 'تصفير'}
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
