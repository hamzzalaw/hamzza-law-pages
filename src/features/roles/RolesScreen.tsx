'use client';

import { useCallback, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Accordion, Card, EmptyState, Field, LoadingRows, Notice, PageHeader, Pill, Sheet, Toggle, styles as s } from '@/features/ui/kit';
import { num } from '@/features/ui/format';
import { orUnknown } from '@/features/ui/labels';
import { listOf, useResource } from '@/features/ui/use-resource';
import { PERMISSION_FORMS, USER_FORMS, counted } from '@/lib/ar';

type Role = { id: string; key: string; nameAr: string; isSystem?: boolean; usersCount?: number; permissions: string[] };
type CatalogEntry = { key: string; nameAr: string; description?: string | null; module: string; action: string; assignable: boolean };

// الوحدات بتيجي من الخادم بأسماء جدول `Permission` (مفرد: case · client · session …)،
// والقايمة القديمة كانت بأسماء تانية (cases · poas · reports · archive) — يعني **ولا وحدة
// كانت بتتلاقى**، وكل صلاحية في الشاشة كانت بتتعرض «وحدة غير معروفة». المستخدم مش فاهم
// صلاحياته، والاسم العربي الوحيد اللي شافه هو «غير معروفة».
const MODULE_LABEL: Record<string, string> = {
  audit: 'سجل الحركة',
  calendar: 'الأجندة',
  case: 'القضايا',
  client: 'الموكلون',
  deadline: 'المواعيد القانونية',
  document: 'المستندات',
  expert: 'الخبراء',
  financial: 'المالية',
  judgment: 'الأحكام',
  poa: 'التوكيلات',
  report: 'التقارير',
  role: 'الأدوار',
  session: 'الجلسات',
  settings: 'الإعدادات',
  task: 'المهام',
  user: 'المستخدمون',
  // أسماء قديمة (لو رجع كتالوج بالجمع) — مش بديل عن اللي فوق، بس مش بيكدب.
  cases: 'القضايا',
  poas: 'التوكيلات',
  clients: 'الموكلون',
  sessions: 'الجلسات',
  documents: 'المستندات',
  'documents-share': 'مشاركة المستندات',
  reports: 'التقارير',
  archive: 'الأرشيف',
  users: 'المستخدمون',
};

export function RolesScreen() {
  const load = useCallback(async () => {
    const [roles, catalog] = await Promise.all([api<unknown>('/roles'), api<unknown>('/roles/catalog')]);
    return { roles: listOf<Role>(roles), catalog: listOf<CatalogEntry>(catalog) };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [original, setOriginal] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPerms, setNewPerms] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const roles = data?.roles ?? [];
  const catalog = data?.catalog ?? [];

  const modules = useMemo(() => {
    const map = new Map<string, CatalogEntry[]>();
    for (const entry of catalog) {
      const list = map.get(entry.module) ?? [];
      list.push(entry);
      map.set(entry.module, list);
    }
    return Array.from(map.entries()).map(([key, items]) => ({ key, label: orUnknown(key, MODULE_LABEL, 'وحدة غير معروفة') ?? key, items }));
  }, [catalog]);

  const dirty = useMemo(() => {
    if (draft.size !== original.size) return true;
    for (const key of draft) if (!original.has(key)) return true;
    return false;
  }, [draft, original]);

  const startEdit = (role: Role) => {
    setEditing(role.id);
    setDraft(new Set(role.permissions ?? []));
    setOriginal(new Set(role.permissions ?? []));
    setActionError(null);
    setOk(null);
  };

  const toggle = (set: Set<string>, key: string, apply: (next: Set<string>) => void) => {
    const next = new Set(set);
    next.has(key) ? next.delete(key) : next.add(key);
    apply(next);
  };

  const setGroup = (set: Set<string>, items: CatalogEntry[], on: boolean, apply: (next: Set<string>) => void) => {
    const next = new Set(set);
    for (const item of items) {
      if (!item.assignable) continue;
      on ? next.add(item.key) : next.delete(item.key);
    }
    apply(next);
  };

  async function save(role: Role) {
    setBusy(true);
    setActionError(null);
    setOk(null);
    try {
      await api(`/roles/${role.id}`, { method: 'PATCH', body: { permissions: Array.from(draft) } });
      setOk(`اتحدّثت صلاحيات ${role.nameAr}.`);
      setEditing(null);
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function createRole() {
    if (!newName.trim()) return setActionError('اكتب اسم الدور.');
    setBusy(true);
    setActionError(null);
    try {
      await api('/roles', { body: { nameAr: newName.trim(), permissions: Array.from(newPerms) } });
      setOk(`اتعمل دور ${newName.trim()}.`);
      setCreating(false);
      setNewName('');
      setNewPerms(new Set());
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const groups = (selected: Set<string>, apply: (next: Set<string>) => void, disabled: boolean) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {modules.map((m) => {
        const assignable = m.items.filter((i) => i.assignable);
        const onCount = m.items.filter((i) => selected.has(i.key)).length;
        const allOn = assignable.length > 0 && assignable.every((i) => selected.has(i.key));
        return (
          <Accordion
            key={m.key}
            title={
              <>
                <span>{m.label}</span>
                <Pill tone={onCount > 0 ? 'gold' : 'muted'}>
                  {num(onCount)} من {num(m.items.length)}
                </Pill>
              </>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div className={s.row} style={{ justifyContent: 'space-between', paddingBottom: 8 }}>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {num(onCount)} من {num(m.items.length)} مفتوحة
                </span>
                <button type="button" className={s.btnQuiet} disabled={disabled} onClick={() => setGroup(selected, m.items, !allOn, apply)}>
                  {allOn ? 'إلغاء الكل' : 'تحديد الكل'}
                </button>
              </div>
              {m.items.map((entry) => (
                <div
                  key={entry.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '8px 0',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{entry.nameAr}</span>
                    <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {entry.description ?? entry.key}
                      {!entry.assignable ? ' — مش قابلة للمنح' : ''}
                    </span>
                  </div>
                  <Toggle
                    checked={selected.has(entry.key)}
                    onChange={() => toggle(selected, entry.key, apply)}
                    label={entry.nameAr}
                    disabled={disabled || !entry.assignable}
                  />
                </div>
              ))}
            </div>
          </Accordion>
        );
      })}
    </div>
  );

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="الأدوار والصلاحيات"
        subtitle="كل دور مجموعة صلاحيات. المفاتيح بتتحفظ لما تدوس حفظ، والصلاحيات الإدارية مش بتتفتح من هنا."
        actions={
          <button
            type="button"
            className={s.btnGold}
            onClick={() => {
              setCreating(true);
              setActionError(null);
            }}
          >
            + دور جديد
          </button>
        }
      />
      <AdminNav />

      {error ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => reload()}>
              إعادة المحاولة
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}
      {actionError ? <Notice tone="error">{actionError}</Notice> : null}
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      {loading ? (
        <Card>
          <LoadingRows rows={3} />
        </Card>
      ) : error ? null : roles.length === 0 ? (
        <Card>
          <EmptyState title="مفيش أدوار" body="أضف دور جديد وحدد صلاحياته." />
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', alignItems: 'start' }}>
          {roles.map((role) => {
            const isAdminRole = role.key === 'ADMIN';
            const isEditing = editing === role.id;
            const perms = role.permissions ?? [];
            return (
              <Card
                key={role.id}
                title={role.nameAr}
                aside={
                  <div className={s.row} style={{ gap: 6 }}>
                    <Pill tone={isAdminRole ? 'gold' : 'navy'}>{counted(perms.length, PERMISSION_FORMS)}</Pill>
                    {isAdminRole ? <Pill tone="muted">مقفول</Pill> : null}
                  </div>
                }
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className={s.rowMeta}>
                    <span className={s.mono}>{role.key}</span>
                    <span>— {counted(role.usersCount ?? 0, USER_FORMS)}</span>
                    {role.isSystem ? <span>— دور أساسي</span> : null}
                  </div>

                  {isAdminRole ? (
                    <Notice tone="info">مدير المكتب عنده كل الصلاحيات، ومش ممكن تسحبها منه من هنا.</Notice>
                  ) : isEditing ? (
                    <>
                      {groups(draft, setDraft, busy)}
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          borderTop: '1px solid var(--line)',
                          paddingTop: 12,
                        }}
                      >
                        <span style={{ fontSize: 12, color: dirty ? 'var(--warning-ink)' : 'var(--muted)', fontWeight: 700 }}>
                          {dirty ? 'فيه تغييرات لسه متحفظتش' : 'كل التغييرات محفوظة'}
                        </span>
                        <div className={s.row}>
                          <button
                            type="button"
                            className={s.btnQuiet}
                            onClick={() => {
                              setDraft(new Set(original));
                              setEditing(null);
                            }}
                            disabled={busy}
                          >
                            إلغاء
                          </button>
                          <button type="button" className={s.btnGold} onClick={() => save(role)} disabled={busy || !dirty}>
                            {busy ? 'جارٍ الحفظ…' : 'حفظ الصلاحيات'}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {modules.map((m) => {
                          const on = m.items.filter((i) => perms.includes(i.key));
                          if (on.length === 0) return null;
                          return (
                            <Accordion
                              key={m.key}
                              title={
                                <>
                                  <span>{m.label}</span>
                                  <Pill tone="muted">{num(on.length)}</Pill>
                                </>
                              }
                            >
                              <div className={s.row} style={{ gap: 6, flexWrap: 'wrap' }}>
                                {on.map((entry) => (
                                  <Pill key={entry.key} tone="muted">
                                    {entry.nameAr}
                                  </Pill>
                                ))}
                              </div>
                            </Accordion>
                          );
                        })}
                        {perms.length === 0 ? <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>مفيش صلاحيات بعد.</span> : null}
                      </div>
                      <div className={s.row} style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className={s.btnGhost} onClick={() => startEdit(role)}>
                          تعديل الصلاحيات
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title="دور جديد"
        description="اختار الاسم والصلاحيات، وبعدها احفظ."
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setCreating(false)} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={createRole} disabled={busy}>
              {busy ? 'جارٍ الإنشاء…' : 'إنشاء الدور'}
            </button>
          </>
        }
      >
        <Field label="اسم الدور" id="new-role-name">
          <input
            id="new-role-name"
            className={s.input}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="مثال: باحث قانوني"
          />
        </Field>
        {groups(newPerms, setNewPerms, busy)}
      </Sheet>
    </div>
  );
}
