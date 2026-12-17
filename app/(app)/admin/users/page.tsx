'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { dt } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';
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

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'مدير المكتب',
  LAWYER: 'محامي',
  SECRETARY: 'موظف إداري',
  ACCOUNTANT: 'محاسب',
};

export default function AdminUsersPage() {
  const [rows, setRows] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [state, setState] = useState('');

  useEffect(() => {
    let alive = true;
    api<User[]>('/users')
      .then((res) => alive && setRows(Array.isArray(res) ? res : []))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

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

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <div className="card card-pad space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} className="input sm:col-span-1" placeholder="ابحث بالاسم أو اسم الدخول…" />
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
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right text-xs text-slate-400">
                  <th className="py-2">الاسم</th>
                  <th className="py-2">اسم الدخول</th>
                  <th className="py-2">الدور</th>
                  <th className="py-2">الوظيفة</th>
                  <th className="py-2">الحالة</th>
                  <th className="py-2">آخر دخول</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100 align-top">
                    <td className="py-2 font-semibold text-navy">{u.fullNameAr}</td>
                    <td className="py-2 text-slate-500">{u.username}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {(u.roles ?? []).map((r) => (
                          <span key={r} className="badge bg-slate-100 text-slate-600">
                            {ROLE_LABEL[r] ?? (u.roleNames ?? [])[(u.roles ?? []).indexOf(r)] ?? r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2 text-slate-500">{u.jobTitle ?? '—'}</td>
                    <td className="py-2">
                      <span className={`badge ${u.isActive ? 'bg-emerald-50 text-ok' : 'bg-red-50 text-danger'}`}>{u.isActive ? 'نشط' : 'موقوف'}</span>
                      {u.mustChangePassword ? <span className="badge mr-1 bg-amber-50 text-warn">كلمة سر مؤقتة</span> : null}
                    </td>
                    <td className="py-2 text-slate-500">{u.lastLoginAt ? dt(u.lastLoginAt) : 'لم يدخل بعد'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <p className="muted text-xs">إنشاء المستخدمين وتعديلهم وإيقافهم وتصفير كلمات السر وتحرير صلاحياتهم وقضاياهم جاهزة للربط لحظة وصول عقد الإدارة.</p>
    </div>
  );
}
