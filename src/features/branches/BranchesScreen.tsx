'use client';

import { useCallback, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import { Card, EmptyState, Field, LoadingRows, Menu, Notice, PageHeader, Pill, Sheet, styles as s } from '@/features/ui/kit';
import { listOf, useResource } from '@/features/ui/use-resource';
import { BRANCH_FORMS, CASE_FORMS, USER_FORMS, counted } from '@/lib/ar';

type Branch = {
  id: string;
  nameAr?: string;
  name?: string;
  address?: string | null;
  phone?: string | null;
  isMain: boolean;
  isActive?: boolean;
  usersCount?: number;
  casesCount?: number;
};

const EMPTY = { nameAr: '', address: '', phone: '' };

export function BranchesScreen() {
  const load = useCallback(async () => {
    const res = await api<unknown>('/branches');
    return listOf<Branch>(res);
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ ...EMPTY });
  const [editing, setEditing] = useState<Branch | null>(null);
  const [editDraft, setEditDraft] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const rows = data ?? [];
  const nameOf = (b: Branch) => b.nameAr ?? b.name ?? 'فرع';

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setFormError(null);
    setOk(null);
    try {
      const message = await fn();
      setOk(message);
      await reload();
      return true;
    } catch (e) {
      setFormError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    if (!draft.nameAr.trim()) {
      setFormError('اسم الفرع مطلوب.');
      return;
    }
    const done = await run(async () => {
      await api('/branches', {
        body: {
          name: draft.nameAr.trim(),
          nameAr: draft.nameAr.trim(),
          address: draft.address.trim() || undefined,
          phone: draft.phone.trim() || undefined,
        },
      });
      return `اتضاف ${draft.nameAr.trim()}.`;
    });
    if (done) {
      setCreating(false);
      setDraft({ ...EMPTY });
    }
  }

  async function save() {
    if (!editing) return;
    const done = await run(async () => {
      await api(`/branches/${editing.id}`, {
        method: 'PATCH',
        body: {
          name: editDraft.nameAr.trim(),
          nameAr: editDraft.nameAr.trim(),
          address: editDraft.address.trim(),
          phone: editDraft.phone.trim(),
        },
      });
      return `اتحدّث ${editDraft.nameAr.trim()}.`;
    });
    if (done) setEditing(null);
  }

  async function makeMain(b: Branch) {
    await run(async () => {
      await api(`/branches/${b.id}`, { method: 'PATCH', body: { isMain: true } });
      return `${nameOf(b)} بقى الفرع الرئيسي.`;
    });
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="الفروع"
        subtitle="كل فرع له مستخدموه وقضاياه. الفرع الرئيسي واحد، وبيتحدد من المنيو."
        actions={
          <button
            type="button"
            className={s.btnGold}
            onClick={() => {
              setCreating(true);
              setFormError(null);
            }}
          >
            + فرع جديد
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
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      <Card
        title="الفروع"
        aside={<span className={s.statHint}>{error ? null : loading ? 'جارٍ التحميل…' : `${counted(rows.length, BRANCH_FORMS)}`}</span>}
        bodyless
      >
        {loading ? (
          <LoadingRows rows={2} />
        ) : error ? null : rows.length === 0 ? (
          <EmptyState icon="⌂" title="مفيش فروع مسجلة" body="أضف أول فرع بالزرار اللي فوق." />
        ) : (
          <div style={{ display: 'grid', gap: 12, padding: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {rows.map((b) => (
              <div key={b.id} className={s.rowCard} style={{ alignItems: 'flex-start' }}>
                <div className={s.rowMain}>
                  <div className={s.row} style={{ gap: 8 }}>
                    <span className={s.rowName}>{nameOf(b)}</span>
                    {b.isMain ? (
                      <Pill tone="gold" dot>
                        الفرع الرئيسي
                      </Pill>
                    ) : null}
                    {b.isActive === false ? <Pill tone="red">موقوف</Pill> : null}
                  </div>
                  <div className={s.rowMeta}>
                    <span>{b.address ?? 'بدون عنوان'}</span>
                    {b.phone ? (
                      <span dir="ltr" className={s.mono}>
                        {b.phone}
                      </span>
                    ) : null}
                  </div>
                  <div className={s.rowMeta}>
                    <span>{counted(b.usersCount ?? 0, USER_FORMS)}</span>
                    <span aria-hidden="true">—</span>
                    <span>{counted(b.casesCount ?? 0, CASE_FORMS)}</span>
                  </div>
                </div>
                <div className={s.rowActions}>
                  <button
                    type="button"
                    className={s.btnGhost}
                    style={{ padding: '0 12px', fontSize: 12.5 }}
                    onClick={() => {
                      setEditing(b);
                      setEditDraft({ nameAr: nameOf(b), address: b.address ?? '', phone: b.phone ?? '' });
                      setFormError(null);
                    }}
                  >
                    تعديل
                  </button>
                  <Menu
                    label={`خيارات ${nameOf(b)}`}
                    actions={[
                      {
                        key: 'edit',
                        label: 'تعديل بيانات الفرع',
                        onSelect: () => {
                          setEditing(b);
                          setEditDraft({ nameAr: nameOf(b), address: b.address ?? '', phone: b.phone ?? '' });
                        },
                      },
                      { key: 'main', label: 'اجعله الفرع الرئيسي', disabled: b.isMain, onSelect: () => makeMain(b) },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title="فرع جديد"
        description="الفرع بيظهر فورًا في قوايم المستخدمين والقضايا."
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setCreating(false)} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={create} disabled={busy}>
              {busy ? 'جارٍ الإضافة…' : 'إضافة الفرع'}
            </button>
          </>
        }
      >
        <Field label="اسم الفرع" id="branch-name">
          <input
            id="branch-name"
            className={s.input}
            value={draft.nameAr}
            onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
            placeholder="مثال: فرع المنصورة"
          />
        </Field>
        <Field label="العنوان" id="branch-address" hint="اختياري">
          <input
            id="branch-address"
            className={s.input}
            value={draft.address}
            onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          />
        </Field>
        <Field label="التليفون" id="branch-phone" hint="اختياري">
          <input
            id="branch-phone"
            className={s.input}
            dir="ltr"
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          />
        </Field>
        {formError ? <Notice tone="error">{formError}</Notice> : null}
      </Sheet>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `تعديل ${nameOf(editing)}` : 'تعديل فرع'}
        footer={
          <>
            <button type="button" className={s.btnGhost} onClick={() => setEditing(null)} disabled={busy}>
              إلغاء
            </button>
            <button type="button" className={s.btnGold} onClick={save} disabled={busy}>
              {busy ? 'جارٍ الحفظ…' : 'حفظ التعديل'}
            </button>
          </>
        }
      >
        <Field label="اسم الفرع" id="edit-branch-name">
          <input
            id="edit-branch-name"
            className={s.input}
            value={editDraft.nameAr}
            onChange={(e) => setEditDraft({ ...editDraft, nameAr: e.target.value })}
          />
        </Field>
        <Field label="العنوان" id="edit-branch-address">
          <input
            id="edit-branch-address"
            className={s.input}
            value={editDraft.address}
            onChange={(e) => setEditDraft({ ...editDraft, address: e.target.value })}
          />
        </Field>
        <Field label="التليفون" id="edit-branch-phone">
          <input
            id="edit-branch-phone"
            className={s.input}
            dir="ltr"
            value={editDraft.phone}
            onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })}
          />
        </Field>
        {formError ? <Notice tone="error">{formError}</Notice> : null}
      </Sheet>
    </div>
  );
}
