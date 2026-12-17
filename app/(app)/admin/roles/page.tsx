'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

type Role = {
  id: string;
  key: string;
  nameAr: string;
  isSystem?: boolean;
  usersCount?: number;
  permissions: string[];
};

const PERMISSION_LABEL: Record<string, string> = {
  'case:read': 'قراءة القضايا',
  'case:write': 'إضافة وتعديل القضايا',
  'case:delete': 'حذف القضايا',
  'client:read': 'قراءة الموكلين',
  'client:write': 'إضافة وتعديل الموكلين',
  'document:read': 'قراءة المستندات',
  'document:write': 'رفع المستندات',
  'financial:read': 'قراءة المالية',
  'financial:write': 'تسجيل المدفوعات والأتعاب',
  'report:read': 'التقارير',
  'task:read': 'قراءة المهام',
  'task:write': 'إدارة المهام',
  'session:read': 'قراءة الجلسات',
  'session:write': 'تسجيل الجلسات',
  'user:read': 'قراءة المستخدمين',
  'user:write': 'إدارة المستخدمين',
  'audit:read': 'سجل الحركات',
};

const GROUP_LABEL: Record<string, string> = {
  case: 'القضايا',
  client: 'الموكلون',
  document: 'المستندات',
  financial: 'المالية',
  report: 'التقارير',
  task: 'المهام',
  session: 'الجلسات',
  user: 'المستخدمون',
  audit: 'سجل الحركات',
};

export default function AdminRolesPage() {
  const [rows, setRows] = useState<Role[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<Role[]>('/roles')
      .then((res) => alive && setRows(Array.isArray(res) ? res : []))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

  const groups = useMemo(() => {
    const set = new Set<string>();
    (rows ?? []).forEach((r) => (r.permissions ?? []).forEach((p) => set.add(String(p).split(':')[0])));
    return Array.from(set);
  }, [rows]);

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">الأدوار والصلاحيات</h1>
        <p className="muted mt-1">{rows ? `${rows.length} أدوار` : 'جارٍ التحميل…'} — كل دور يجمع صلاحيات، والمستخدم يأخذ دوره.</p>
      </header>

      <AdminTabs />

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {!rows && !error ? <Spinner label="جارٍ تحميل الأدوار…" /> : null}

      {rows ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((r) => {
            const perms = r.permissions ?? [];
            const byGroup = groups
              .map((g) => ({ g, items: perms.filter((p) => String(p).split(':')[0] === g) }))
              .filter((x) => x.items.length > 0);
            return (
              <section key={r.id} className="card">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                  <div>
                    <h2 className="h-title">{r.nameAr}</h2>
                    <div className="muted text-xs">
                      {r.key} · {r.usersCount ?? 0} مستخدم
                      {r.isSystem ? ' · دور أساسي' : ''}
                    </div>
                  </div>
                  <span className="badge bg-navy/5 text-navy">{perms.length} صلاحية</span>
                </div>
                <div className="card-pad space-y-3">
                  {byGroup.map(({ g, items }) => (
                    <div key={g}>
                      <div className="text-xs font-semibold text-slate-400">{GROUP_LABEL[g] ?? g}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {items.map((p) => (
                          <span key={p} className="badge bg-slate-100 text-slate-600" title={p}>
                            {PERMISSION_LABEL[p] ?? p}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                  {perms.length === 0 ? <div className="muted text-sm">لا صلاحيات بعد.</div> : null}
                </div>
              </section>
            );
          })}
        </div>
      ) : null}

      <p className="muted text-xs">تعديل صلاحيات الدور جاهز للربط لحظة وصول عقد الإدارة (الكاتالوج الكامل وأسماء الصلاحيات الرسمية).</p>
    </div>
  );
}
