'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, errorText, tryApi } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import {
  Avatar,
  Card,
  ChipBar,
  ConfirmSheet,
  EmptyState,
  Field,
  LoadingRows,
  Menu,
  Notice,
  PageHeader,
  Pill,
  Sheet,
  styles as s,
} from '@/features/ui/kit';
import { dateTime, relative } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';
import { asset } from '@/lib/base';

type User = {
  id: string;
  username: string;
  email?: string | null;
  fullNameAr: string;
  jobTitle?: string | null;
  phone?: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  lastLoginAt?: string | null;
  roles: string[];
  roleNames?: string[];
  isAdmin?: boolean;
};

type Role = { id: string; key: string; nameAr: string };

const ROLE_LABEL: Record<string, string> = { ADMIN: 'مدير المكتب', LAWYER: 'محامي', SECRETARY: 'موظف إداري', ACCOUNTANT: 'محاسب' };
const EMPTY_NEW = { fullNameAr: '', username: '', role: 'SECRETARY', password: '', jobTitle: '', phone: '', email: '' };
type Filter = 'all' | 'active' | 'inactive' | 'temp';

export function UsersScreen() {
  const load = useCallback(async () => {
    // فشل الأدوار مش «مفيش أدوار»: القايمة بتقول الفشل بدل ما تفضل فاضية.
    const [users, roles] = await Promise.all([api<unknown>('/users?limit=500'), tryApi<unknown>('/roles')]);
    return { users: listOf<User>(users), roles: listOf<Role>(roles.value), rolesFailed: !roles.ok };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ ...EMPTY_NEW });
  const [editing, setEditing] = useState<User | null>(null);
  const [editDraft, setEditDraft] = useState<{ fullNameAr: string; jobTitle: string; phone: string; email: string; role: string }>({
    fullNameAr: '',
    jobTitle: '',
    phone: '',
    email: '',
    role: '',
  });
  const [resetting, setResetting] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirming, setConfirming] = useState<{ user: User; kind: 'deactivate' | 'delete' } | null>(null);
  // POST /users/:id/deactivate بقى بياخد { reason } إلزامي — بنبعته من هنا
  // بدل ما الزرار يرجع 400 من غير ما حد يفهم ليه.
  const [deactivateReason, setDeactivateReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const users = data?.users ?? [];
  const roles = (data?.roles ?? []).filter((r) => r.key !== 'ADMIN');
  const rolesFailed = data?.rolesFailed ?? false;

  const counts = useMemo(
    () => ({
      all: users.length,
      active: users.filter((u) => u.isActive).length,
      inactive: users.filter((u) => !u.isActive).length,
      temp: users.filter((u) => u.mustChangePassword).length,
    }),
    [users],
  );

  const rows = useMemo(() => {
    const needle = q.trim();
    return users
      .filter((u) => {
        if (filter === 'active') return u.isActive;
        if (filter === 'inactive') return !u.isActive;
        if (filter === 'temp') return !!u.mustChangePassword;
        return true;
      })
      .filter((u) =>
        needle ? [u.fullNameAr, u.username, u.jobTitle, u.email, u.phone].filter(Boolean).some((v) => String(v).includes(needle)) : true,
      )
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.fullNameAr.localeCompare(b.fullNameAr, 'ar'));
  }, [users, q, filter]);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setActionError(null);
    setOk(null);
    try {
      const message = await fn();
      setOk(message);
      await reload();
      return true;
    } catch (e) {
      setActionError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const roleName = (key: string) => roles.find((r) => r.key === key)?.nameAr ?? ROLE_LABEL[key] ?? key;

  async function create() {
    if (!draft.fullNameAr.trim() || !draft.username.trim()) return setActionError('الاسم واسم الدخول مطلوبين.');
    if (draft.password.length < 8) return setActionError('كلمة المرور المؤقتة لازم تكون 8 حروف على الأقل.');
    const done = await run(async () => {
      const body: Record<string, unknown> = {
        username: draft.username.trim(),
        fullNameAr: draft.fullNameAr.trim(),
        role: draft.role,
        password: draft.password,
      };
      if (draft.jobTitle.trim()) body.jobTitle = draft.jobTitle.trim();
      if (draft.phone.trim()) body.phone = draft.phone.trim();
      if (draft.email.trim()) body.email = draft.email.trim();
      await api('/users', { body });
      return `اتضاف ${draft.fullNameAr.trim()}. كلمة المرور مؤقتة، وبيتطلب منه يغيّرها أول دخول.`;
    });
    if (done) {
      setCreating(false);
      setDraft({ ...EMPTY_NEW });
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const done = await run(async () => {
      const body: Record<string, unknown> = {};
      if (editDraft.fullNameAr.trim() && editDraft.fullNameAr.trim() !== editing.fullNameAr) body.fullNameAr = editDraft.fullNameAr.trim();
      if ((editDraft.jobTitle ?? '') !== (editing.jobTitle ?? '')) body.jobTitle = editDraft.jobTitle.trim();
      if ((editDraft.phone ?? '') !== (editing.phone ?? '')) body.phone = editDraft.phone.trim();
      if ((editDraft.email ?? '') !== (editing.email ?? '')) body.email = editDraft.email.trim();
      if (editDraft.role && !(editing.roles ?? []).includes(editDraft.role)) body.role = editDraft.role;
      if (Object.keys(body).length === 0) throw new Error('مفيش تغيير محفوظ.');
      await api(`/users/${editing.id}`, { method: 'PATCH', body });
      return `اتحدّث ${editing.fullNameAr}.`;
    });
    if (done) setEditing(null);
  }

  async function resetPassword() {
    if (!resetting) return;
    if (newPassword.length < 8) return setActionError('كلمة المرور لازم تكون 8 حروف على الأقل.');
    const done = await run(async () => {
      await api(`/users/${resetting.id}/reset-password`, { body: { password: newPassword } });
      return `اتصفّرت كلمة مرور ${resetting.fullNameAr}. هيدخل بيها مرة واحدة وبيتطلب منه يغيّرها.`;
    });
    if (done) {
      setResetting(null);
      setNewPassword('');
    }
  }

  async function confirmDanger() {
    if (!confirming) return;
    const { user, kind } = confirming;
    const done = await run(async () => {
      if (kind === 'deactivate') {
        await api(`/users/${user.id}/deactivate`, { method: 'POST', body: { reason: deactivateReason.trim() } });
        return `اتوقف ${user.fullNameAr} واتقفلت جلساته.`;
      }
      await api(`/users/${user.id}`, { method: 'DELETE' });
      return `اتحذف ${user.fullNameAr}.`;
    });
    if (done) {
      setConfirming(null);
      setDeactivateReason('');
    }
  }

  async function reactivate(u: User) {
    await run(async () => {
      await api(`/users/${u.id}/activate`, { method: 'POST', body: {} });
      return `اتنشّط ${u.fullNameAr}.`;
    });
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="المستخدمون"
        subtitle="كل حساب بدوره وآخر دخول. الأفعال الخطيرة (تعليق، حذف) في منيو النقط التلاتة وبتحتاج تأكيد بكتابة الكلمة."
        actions={
          <button
            type="button"
            className={s.btnGold}
            onClick={() => {
              setCreating(true);
              setActionError(null);
            }}
          >
            + مستخدم جديد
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

      <Card bodyless>
        <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* الشرائح شايلة عدّادات: في حالة الخطأ بتختفي بدل ما تعرض أصفار. */}
          <div style={error ? { display: 'none' } : undefined}>
            <ChipBar<Filter>
              label="تصفية المستخدمين"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'الكل', count: counts.all },
                { value: 'active', label: 'نشط', count: counts.active },
                { value: 'inactive', label: 'موقوف', count: counts.inactive },
                { value: 'temp', label: 'باسورد مؤقت', count: counts.temp },
              ]}
            />
          </div>
          <input
            className={s.input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث بالاسم أو اسم الدخول أو الوظيفة"
            aria-label="بحث في المستخدمين"
          />
        </div>

        {loading ? (
          <LoadingRows rows={4} />
        ) : error ? null : rows.length === 0 ? (
          <EmptyState title="مفيش مستخدمين مطابقين" body="جرّب تصفية تانية أو امسح البحث." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14 }}>
            {rows.map((u) => (
              <div key={u.id} className={s.rowCard}>
                <Avatar name={u.fullNameAr} />
                <div className={s.rowMain}>
                  <div className={s.row} style={{ gap: 8 }}>
                    <span className={s.rowName}>{u.fullNameAr}</span>
                    {(u.roles ?? []).map((r) => (
                      <Pill key={r} tone={r === 'ADMIN' ? 'gold' : 'navy'}>
                        {roleName(r)}
                      </Pill>
                    ))}
                    <Pill tone={u.isActive ? 'ok' : 'red'} dot>
                      {u.isActive ? 'نشط' : 'موقوف'}
                    </Pill>
                    {u.mustChangePassword ? <Pill tone="warn">باسورد مؤقت</Pill> : null}
                  </div>
                  <div className={s.rowMeta}>
                    <span className={s.mono}>{u.username}</span>
                    {u.jobTitle ? <span>— {u.jobTitle}</span> : null}
                    {u.phone ? (
                      <span dir="ltr" className={s.mono}>
                        — {u.phone}
                      </span>
                    ) : null}
                    {/* على ٣٦٠ السطر ده كان بيتقصّ عند حد الكارت. النص الكامل في
                        سطرين: «منذ كام» و«التاريخ بالظبط» — مش قصّ ولا نقاط. */}
                    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      — آخر دخول: {u.lastLoginAt ? relative(u.lastLoginAt) : 'لم يدخل بعد'}
                    </span>
                    {u.lastLoginAt ? (
                      <span dir="ltr" className={s.mono} style={{ minWidth: 0 }}>
                        {dateTime(u.lastLoginAt)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className={s.rowActions}>
                  <button
                    type="button"
                    className={s.btnGhost}
                    style={{ padding: '0 12px', fontSize: 12.5 }}
                    onClick={() => {
                      setEditing(u);
                      setActionError(null);
                      setEditDraft({
                        fullNameAr: u.fullNameAr,
                        jobTitle: u.jobTitle ?? '',
                        phone: u.phone ?? '',
                        email: u.email ?? '',
                        role: (u.roles ?? [])[0] ?? '',
                      });
                      setActionError(null);
                    }}
                  >
                    تعديل
                  </button>
                  <Menu
                    label={`خيارات ${u.fullNameAr}`}
                    actions={[
                      {
                        key: 'edit',
                        label: 'تعديل البيانات',
                        onSelect: () => {
                          setEditing(u);
                          setActionError(null);
                          setEditDraft({
                            fullNameAr: u.fullNameAr,
                            jobTitle: u.jobTitle ?? '',
                            phone: u.phone ?? '',
                            email: u.email ?? '',
                            role: (u.roles ?? [])[0] ?? '',
                          });
                        },
                      },
                      {
                        key: 'reset',
                        label: 'تصفير كلمة السر',
                        onSelect: () => {
                          setResetting(u);
                          setActionError(null);
                          setNewPassword('');
                        },
                      },
                      {
                        key: 'perms',
                        label: 'صلاحيات الحساب',
                        onSelect: () => {
                          window.location.href = asset(`/admin/users/permissions/?id=${u.id}`);
                        },
                      },
                      {
                        key: 'cases',
                        label: 'القضايا المسموحة',
                        onSelect: () => {
                          window.location.href = asset(`/admin/users/cases/?id=${u.id}`);
                        },
                      },
                      u.isActive
                        ? {
                            key: 'deactivate',
                            label: 'تعليق الحساب',
                            danger: true,
                            disabled: !!u.isAdmin,
                            onSelect: () => {
                              setDeactivateReason('');
                              setConfirming({ user: u, kind: 'deactivate' });
                            },
                          }
                        : { key: 'activate', label: 'تنشيط الحساب', onSelect: () => reactivate(u) },
                      {
                        key: 'delete',
                        label: 'حذف الحساب',
                        danger: true,
                        disabled: !!u.isAdmin,
                        onSelect: () => setConfirming({ user: u, kind: 'delete' }),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
        دور «مدير المكتب» مش بيتعيّن من هنا، والحساب الإداري مش بيتعلّق ولا بيتحذف من الشاشة دي.
      </p>

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title="مستخدم جديد"
        error={actionError}
        description="بيبدأ بكلمة مرور مؤقتة، وبيتطلب منه يغيّرها أول دخول."
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setCreating(false)} disabled={busy}>
              إلغاء
            </button>
            {/* الأدوار ماجتش = مفيش دور يتختار، فالإنشاء مستحيل. زرار شغّال بيعِد
                بحاجة مش هتحصل أحسن من زرار مقفول والسبب مكتوب تحته. */}
            <button type="button" className={s.btnGold} onClick={create} disabled={busy || rolesFailed}>
              {busy ? 'جارٍ الإنشاء…' : 'إنشاء المستخدم'}
            </button>
          </>
        }
      >
        <Field label="الاسم بالكامل" id="nu-name">
          <input
            id="nu-name"
            className={s.input}
            value={draft.fullNameAr}
            onChange={(e) => setDraft({ ...draft, fullNameAr: e.target.value })}
          />
        </Field>
        <Field label="اسم الدخول" id="nu-username" hint="حروف إنجليزية صغيرة وأرقام ونقطة">
          <input
            id="nu-username"
            className={s.input}
            dir="ltr"
            value={draft.username}
            onChange={(e) => setDraft({ ...draft, username: e.target.value })}
            placeholder="a.b"
          />
        </Field>
        <Field label="الدور" id="nu-role">
          {rolesFailed ? (
            <p className={s.hint} style={{ color: 'var(--danger)' }}>
              تعذّر تحميل الأدوار — مش هينفع تختار دور دلوقتي.
            </p>
          ) : (
            <select id="nu-role" className={s.select} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.nameAr}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="كلمة مرور مؤقتة" id="nu-pass" hint="8 حروف على الأقل">
          <input
            id="nu-pass"
            className={s.input}
            dir="ltr"
            type="text"
            value={draft.password}
            onChange={(e) => setDraft({ ...draft, password: e.target.value })}
          />
        </Field>
        <Field label="الوظيفة" id="nu-job" hint="اختياري">
          <input
            id="nu-job"
            className={s.input}
            value={draft.jobTitle}
            onChange={(e) => setDraft({ ...draft, jobTitle: e.target.value })}
          />
        </Field>
        <Field label="التليفون" id="nu-phone" hint="اختياري">
          <input
            id="nu-phone"
            className={s.input}
            dir="ltr"
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          />
        </Field>
        <Field label="البريد" id="nu-email" hint="اختياري">
          <input
            id="nu-email"
            className={s.input}
            dir="ltr"
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
          />
        </Field>
      </Sheet>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        error={actionError}
        title={editing ? `تعديل ${editing.fullNameAr}` : 'تعديل مستخدم'}
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setEditing(null)} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={saveEdit} disabled={busy}>
              {busy ? 'جارٍ الحفظ…' : 'حفظ التعديل'}
            </button>
          </>
        }
      >
        <Field label="الاسم بالكامل" id="eu-name">
          <input
            id="eu-name"
            className={s.input}
            value={editDraft.fullNameAr}
            onChange={(e) => setEditDraft({ ...editDraft, fullNameAr: e.target.value })}
          />
        </Field>
        <Field label="الوظيفة" id="eu-job">
          <input
            id="eu-job"
            className={s.input}
            value={editDraft.jobTitle}
            onChange={(e) => setEditDraft({ ...editDraft, jobTitle: e.target.value })}
          />
        </Field>
        <Field label="التليفون" id="eu-phone">
          <input
            id="eu-phone"
            className={s.input}
            dir="ltr"
            value={editDraft.phone}
            onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })}
          />
        </Field>
        <Field label="البريد" id="eu-email">
          <input
            id="eu-email"
            className={s.input}
            dir="ltr"
            value={editDraft.email}
            onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })}
          />
        </Field>
        {!editing?.isAdmin ? (
          <Field label="الدور" id="eu-role">
            {rolesFailed ? (
              <p className={s.hint} style={{ color: 'var(--danger)' }}>
                تعذّر تحميل الأدوار — الدور مش هيظهر صح.
              </p>
            ) : (
              <select
                id="eu-role"
                className={s.select}
                value={editDraft.role}
                onChange={(e) => setEditDraft({ ...editDraft, role: e.target.value })}
              >
                {roles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.nameAr}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        {editing ? (
          // زرارين حقيقيين، مش نص رمادي وسط الفورم: إطار وخلفية وسهم، ومفصولين بخط فوقهم
          // عشان يبان إنهم بيفتحوا صفحة تانية مش بيحفظوا الفورم.
          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Link
              href={`/admin/users/permissions/?id=${editing.id}`}
              style={{
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 44,
                padding: '0 16px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--surface-sunken)',
                color: 'var(--text)',
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              صلاحيات الحساب ←
            </Link>
            <Link
              href={`/admin/users/cases/?id=${editing.id}`}
              style={{
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 44,
                padding: '0 16px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--surface-sunken)',
                color: 'var(--text)',
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              القضايا المسموحة ←
            </Link>
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={resetting !== null}
        onClose={() => setResetting(null)}
        title="تصفير كلمة السر"
        error={actionError}
        description={resetting ? `${resetting.fullNameAr} هيدخل بالكلمة الجديدة مرة واحدة، وبيتطلب منه يغيّرها.` : ''}
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setResetting(null)} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={resetPassword} disabled={busy}>
              {busy ? 'جارٍ التصفير…' : 'تصفير'}
            </button>
          </>
        }
      >
        <Field label="كلمة مرور مؤقتة جديدة" id="rp-pass" hint="8 حروف على الأقل">
          <input
            id="rp-pass"
            className={s.input}
            dir="ltr"
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </Field>
      </Sheet>

      <ConfirmSheet
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        onConfirm={confirmDanger}
        title={confirming?.kind === 'delete' ? 'حذف الحساب' : 'تعليق الحساب'}
        body={
          confirming?.kind === 'delete'
            ? `${confirming.user.fullNameAr} هيتشال من قايمة المستخدمين. القضايا اللي اشتغل عليها بتفضل زي ما هي.`
            : `${confirming?.user.fullNameAr ?? ''} مش هيقدر يدخل، وكل جلساته هتتقفل فورًا. البيانات بتفضل زي ما هي، وتقدر تنشّطه تاني في أي وقت.`
        }
        confirmWord={confirming?.kind === 'delete' ? 'حذف' : 'تعليق'}
        confirmLabel={confirming?.kind === 'delete' ? 'حذف الحساب' : 'تعليق الحساب'}
        busy={busy}
        error={actionError}
        confirmDisabled={confirming?.kind === 'deactivate' && deactivateReason.trim().length < 3}
      >
        {confirming?.kind === 'deactivate' ? (
          <Field label="سبب إيقاف الحساب" id="deact-reason" hint="٣ حروف على الأقل. بيتسجل مع الحساب.">
            <input
              id="deact-reason"
              className={s.input}
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              placeholder="مثال: انتهاء فترة العمل"
            />
          </Field>
        ) : null}
      </ConfirmSheet>
    </div>
  );
}
