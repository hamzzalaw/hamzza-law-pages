'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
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

  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [state, setState] = useState('');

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
      .then((r) => setRoles((Array.isArray(r) ? r : []).filter((x) => x.key !== 'ADMIN')))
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
      if (editDraft.role && !(u.roles ?? []).includes(editDraft.role)) body.role = editDraft.role;
      if (Object.keys(body).length === 0) throw new Error('مفيش تغيير محفوظ.');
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
        <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">الصفحة دي لمدير المكتب بس.</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">المستخدمون والصلاحيات</h1>
        <p className="muted mt-1">
          {rows ? `${rows.length} مستخدمًا — ${active} نشط` : 'جارٍ التحميل…'} — المدير وحده يرى كل شيء، وهو الذي يمنح الباقي.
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
          <p className="muted text-xs">دور مدير المكتب مش بيتعيّن من هنا. المستخدم الجديد بيبدأ بكلمة مرور مؤقتة وبيتطلب منه يغيّرها أول دخول.</p>
        </section>
      ) : null}

      <div className="card card-pad space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="ابحث بالاسم أو اسم الدخول…" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="input">
            <option value="">كل الأدوار</option>
            {Object.entries(ROLE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select value={state} onChange={(e) => setState(e.target.value)} className="input">
            <option value="">الكل</option>
            <option value="active">النشطون</option>
            <option value="inactive">الموقوفون</option>
          </select>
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
                        <span className="font-semibold text-navy">{u.fullNameAr}</span>
                        {(u.roles ?? []).map((r) => (
                          <span key={r} className="badge bg-slate-100 text-slate-600">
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
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button type="button" className="btn-ghost" onClick={() => { setEditing(isEditing ? null : u.id); setEditDraft({ role: (u.roles ?? [])[0] }); }}>
                        {isEditing ? 'إلغاء' : 'تعديل'}
                      </button>
                      <button type="button" className="btn-ghost" disabled={busy === u.id} onClick={() => toggle(u)}>
                        {u.isActive ? 'إيقاف' : 'تنشيط'}
                      </button>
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
                    </div>
                  </div>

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
                      {!u.isAdmin ? (
                        <label className="block text-xs">
                          <span className="muted">الدور</span>
                          <select className="input mt-1" value={editDraft.role ?? ''} onChange={(e) => setEditDraft({ ...editDraft, role: e.target.value })}>
                            {roles.map((r) => (
                              <option key={r.key} value={r.key}>
                                {r.nameAr}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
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
