'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { arNum } from '@/lib/ar';
import { api, errorText } from '@/lib/api';
import { Flash, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

type Role = { id: string; key: string; nameAr: string; isSystem?: boolean; usersCount?: number; permissions: string[] };
type CatalogEntry = { key: string; nameAr: string; description?: string | null; module: string; action: string; assignable: boolean };

// The catalogue carries the module key only; the Arabic module names come from
// the permission matrix vocabulary the API uses elsewhere.
const MODULE_LABEL: Record<string, string> = {
  case: 'القضايا',
  client: 'الموكلون',
  document: 'المستندات',
  financial: 'المالية',
  report: 'التقارير',
  session: 'جلسات الدخول',
  task: 'المهام',
  calendar: 'الأجندة',
  deadline: 'المواعيد القانونية',
  expert: 'الخبراء',
  user: 'المستخدمون',
  audit: 'سجل الحركات',
  branch: 'الفروع',
  role: 'الأدوار',
  notification: 'التنبيهات',
};

export default function AdminRolesPage() {
  const [rows, setRows] = useState<Role[] | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPerms, setNewPerms] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setError(null);
    try {
      const [r, c] = await Promise.all([api<Role[]>('/roles'), api<CatalogEntry[]>('/roles/catalog')]);
      setRows(Array.isArray(r) ? r : []);
      setCatalog(Array.isArray(c) ? c : []);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const byModule = useMemo(() => {
    const map = new Map<string, { nameAr: string; items: CatalogEntry[] }>();
    (catalog ?? []).forEach((e) => {
      const cur = map.get(e.module) ?? { nameAr: e.module, items: [] };
      cur.items.push(e);
      map.set(e.module, cur);
    });
    return Array.from(map.entries()).map(([key, v]) => ({ key, ...v }));
  }, [catalog]);

  const labelOf = useCallback((key: string) => (catalog ?? []).find((c) => c.key === key)?.nameAr ?? key, [catalog]);

  function toggleDraft(set: Set<string>, key: string, apply: (s: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    apply(next);
  }

  async function saveRole(role: Role) {
    setBusy(role.id);
    setError(null);
    setOk(null);
    try {
      await api(`/roles/${role.id}`, { method: 'PATCH', body: { permissions: Array.from(draft) } });
      setOk(`تم تحديث صلاحيات دور ${role.nameAr}.`);
      setEditing(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function createRole() {
    setBusy('new');
    setError(null);
    setOk(null);
    try {
      if (!newName.trim()) throw new Error('اكتب اسم الدور.');
      await api('/roles', { body: { nameAr: newName.trim(), permissions: Array.from(newPerms) } });
      setOk(`تم إنشاء دور ${newName.trim()}.`);
      setCreating(false);
      setNewName('');
      setNewPerms(new Set());
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const matrix = (selected: Set<string>, onToggle: (key: string) => void, disabled: boolean) => (
    <div className="space-y-3">
      {byModule.map((m) => (
        <div key={m.key}>
          <div className="text-xs font-semibold text-[var(--text-subtle)]">{MODULE_LABEL[m.key] ?? m.key}</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {m.items.map((e) => {
              const on = selected.has(e.key);
              return (
                <button
                  key={e.key}
                  type="button"
                  disabled={disabled || !e.assignable}
                  onClick={() => onToggle(e.key)}
                  title={e.key}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    on ? 'bg-navy text-white' : 'bg-white text-[var(--text-muted)] ring-1 ring-slate-200'
                  } ${!e.assignable ? 'cursor-not-allowed opacity-40' : ''}`}
                >
                  {e.nameAr}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">الأدوار والصلاحيات</h1>
        <p className="muted mt-1">
          {rows ? `${arNum(rows.length)} أدوار · ${arNum(catalog ? catalog.length : 0)} صلاحية في الكاتالوج` : 'جارٍ التحميل…'} — كل دور يجمع صلاحيات، والمستخدم يأخذ دوره.
        </p>
      </header>

      <AdminTabs />
      <Flash ok={ok} error={error} />

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-gold" onClick={() => setCreating((v) => !v)}>
          {creating ? 'إغلاق' : '+ دور جديد'}
        </button>
      </div>

      {creating ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">دور جديد</h2>
          <label className="block text-sm">
            <span className="muted">اسم الدور</span>
            <input className="input mt-1 max-w-sm" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </label>
          {matrix(newPerms, (k) => toggleDraft(newPerms, k, setNewPerms), false)}
          <button type="button" className="btn-gold" disabled={busy === 'new'} onClick={createRole}>
            {busy === 'new' ? 'جارٍ الإنشاء…' : 'إنشاء الدور'}
          </button>
        </section>
      ) : null}

      {!rows && !error ? <Spinner label="جارٍ تحميل الأدوار…" /> : null}

      {rows ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((r) => {
            const perms = r.permissions ?? [];
            const isAdminRole = r.key === 'ADMIN';
            const isEditing = editing === r.id;
            const grouped = byModule
              .map((m) => ({ m, items: m.items.filter((e) => perms.includes(e.key)) }))
              .filter((x) => x.items.length > 0);
            const known = new Set((catalog ?? []).map((c) => c.key));
            const unknown = perms.filter((p) => !known.has(p));
            return (
              <section key={r.id} className="card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                  <div>
                    <h2 className="h-title">{r.nameAr}</h2>
                    <div className="muted text-xs">
                      {r.key} · {r.usersCount ?? 0} مستخدم
                      {r.isSystem ? ' · دور أساسي' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="badge bg-navy/5 text-[var(--text)]">{arNum(perms.length)} صلاحية</span>
                    {!isAdminRole ? (
                      <button
                        type="button"
                        className="btn-ghost text-xs"
                        onClick={() => {
                          setEditing(isEditing ? null : r.id);
                          setDraft(new Set(perms));
                        }}
                      >
                        {isEditing ? 'إلغاء' : 'تعديل الصلاحيات'}
                      </button>
                    ) : (
                      <span className="badge bg-amber-50 text-warn">مقفول</span>
                    )}
                  </div>
                </div>

                <div className="card-pad space-y-3">
                  {isEditing ? (
                    <>
                      {matrix(draft, (k) => toggleDraft(draft, k, setDraft), false)}
                      <div className="flex gap-2">
                        <button type="button" className="btn-gold" disabled={busy === r.id} onClick={() => saveRole(r)}>
                          {busy === r.id ? 'جارٍ الحفظ…' : 'حفظ الصلاحيات'}
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                          إلغاء
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {grouped.map(({ m, items }) => (
                        <div key={m.key}>
                          <div className="text-xs font-semibold text-[var(--text-subtle)]">{MODULE_LABEL[m.key] ?? m.key}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {items.map((e) => (
                              <span key={e.key} className="badge bg-[var(--surface-sunken)] text-[var(--text-muted)]" title={e.key}>
                                {e.nameAr}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                      {unknown.length > 0 ? (
                        <div>
                          <div className="text-xs font-semibold text-[var(--text-subtle)]">صلاحيات مش في الكاتالوج</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {unknown.map((p) => (
                              <span key={p} className="badge bg-[var(--surface-sunken)] text-[var(--text-subtle)]" title={p}>
                                {p}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {perms.length === 0 ? <div className="muted text-sm">لا صلاحيات بعد.</div> : null}
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
