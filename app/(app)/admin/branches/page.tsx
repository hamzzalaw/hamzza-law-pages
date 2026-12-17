'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
import { api, errorText } from '@/lib/api';
import { Empty, Flash, Spinner } from '@/components/ui';
import { AdminTabs } from '@/components/AdminTabs';

type Branch = {
  id: string;
  name?: string;
  nameAr: string;
  address?: string | null;
  phone?: string | null;
  isMain: boolean;
  isActive?: boolean;
  usersCount?: number;
  casesCount?: number;
};

const EMPTY = { nameAr: '', address: '', phone: '', isMain: false };

export default function AdminBranchesPage() {
  const { me } = useAuth();
  const isAdmin = (me?.roles ?? []).includes('ADMIN');
  const [rows, setRows] = useState<Branch[] | null>(null);
  const [activeOnly, setActiveOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [draft, setDraft] = useState({ ...EMPTY });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<Branch>>({});

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<{ items: Branch[] }>(`/branches${activeOnly ? '?active=1' : ''}`);
      setRows(res.items ?? []);
    } catch (e) {
      setError(errorText(e));
      setRows([]);
    }
  }, [activeOnly]);

  useEffect(() => {
    load();
  }, [load]);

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
    run('new', async () => {
      if (!draft.nameAr.trim()) throw new Error('اسم الفرع مطلوب.');
      const body: any = { name: draft.nameAr.trim(), nameAr: draft.nameAr.trim(), isMain: draft.isMain };
      if (draft.address.trim()) body.address = draft.address.trim();
      if (draft.phone.trim()) body.phone = draft.phone.trim();
      await api('/branches', { body });
      setDraft({ ...EMPTY });
      setCreating(false);
      return 'تمت إضافة الفرع.';
    });

  const save = (b: Branch) =>
    run(b.id, async () => {
      const body: any = {};
      if (editDraft.nameAr !== undefined && editDraft.nameAr !== b.nameAr) {
        body.name = String(editDraft.nameAr).trim();
        body.nameAr = String(editDraft.nameAr).trim();
      }
      if (editDraft.address !== undefined && (editDraft.address ?? '') !== (b.address ?? '')) body.address = String(editDraft.address ?? '').trim();
      if (editDraft.phone !== undefined && (editDraft.phone ?? '') !== (b.phone ?? '')) body.phone = String(editDraft.phone ?? '').trim();
      if (Object.keys(body).length === 0) throw new Error('مفيش تغيير محفوظ.');
      await api(`/branches/${b.id}`, { method: 'PATCH', body });
      setEditing(null);
      setEditDraft({});
      return `تم تحديث ${b.nameAr}.`;
    });

  const makeMain = (b: Branch) =>
    run(b.id, async () => {
      await api(`/branches/${b.id}`, { method: 'PATCH', body: { isMain: true } });
      return `${b.nameAr} بقى الفرع الرئيسي.`;
    });

  const remove = (b: Branch) =>
    run(b.id, async () => {
      await api(`/branches/${b.id}`, { method: 'DELETE' });
      return `تم حذف ${b.nameAr}.`;
    });

  if (!isAdmin) {
    return (
      <div className="space-y-5">
        <header>
          <div className="kicker">الإدارة</div>
          <h1 className="display mt-2 text-[28px] sm:text-[34px]">الفروع</h1>
        </header>
        <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">الصفحة دي لمدير المكتب بس.</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الإدارة</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">الفروع</h1>
        <p className="muted mt-1">{rows ? `${rows.length} فرعًا` : 'جارٍ التحميل…'} — كل فرع له مستخدموه وقضاياه، والفرع الرئيسي واحد.</p>
      </header>

      <AdminTabs />
      <Flash ok={ok} error={error} />

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-gold" onClick={() => setCreating((v) => !v)}>
          {creating ? 'إغلاق' : '+ فرع جديد'}
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
          الفروع النشطة فقط
        </label>
      </div>

      {creating ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">فرع جديد</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="muted">اسم الفرع *</span>
              <input className="input mt-1" value={draft.nameAr} onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="muted">التليفون</span>
              <input className="input mt-1" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="muted">العنوان</span>
              <input className="input mt-1" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.isMain} onChange={(e) => setDraft({ ...draft, isMain: e.target.checked })} />
              الفرع الرئيسي
            </label>
          </div>
          <button type="button" className="btn-gold" disabled={busy === 'new'} onClick={create}>
            {busy === 'new' ? 'جارٍ الإضافة…' : 'إضافة الفرع'}
          </button>
        </section>
      ) : null}

      {!rows && !error ? <Spinner label="جارٍ تحميل الفروع…" /> : null}
      {rows && rows.length === 0 ? <Empty>لا فروع بعد.</Empty> : null}

      {rows && rows.length > 0 ? (
        <div className="space-y-3">
          {rows.map((b) => {
            const isEditing = editing === b.id;
            return (
              <section key={b.id} className="card card-pad space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy">{b.nameAr}</span>
                      {b.isMain ? <span className="badge bg-amber-50 text-warn">الفرع الرئيسي</span> : null}
                      {b.isActive === false ? <span className="badge bg-red-50 text-danger">موقوف</span> : null}
                    </div>
                    <div className="muted mt-1 text-xs">
                      {b.address ?? 'بدون عنوان'}
                      {b.phone ? ` · ${b.phone}` : ''}
                      {` · ${b.usersCount ?? 0} مستخدم · ${b.casesCount ?? 0} قضية`}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button type="button" className="btn-ghost" onClick={() => { setEditing(isEditing ? null : b.id); setEditDraft({ nameAr: b.nameAr, address: b.address ?? '', phone: b.phone ?? '' }); }}>
                      {isEditing ? 'إلغاء' : 'تعديل'}
                    </button>
                    {!b.isMain ? (
                      <button type="button" className="btn-ghost" disabled={busy === b.id} onClick={() => makeMain(b)}>
                        اجعله الرئيسي
                      </button>
                    ) : null}
                    {!b.isMain ? (
                      <button type="button" className="btn-ghost text-danger" disabled={busy === b.id} onClick={() => remove(b)}>
                        حذف
                      </button>
                    ) : null}
                  </div>
                </div>

                {isEditing ? (
                  <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                    <label className="block text-xs">
                      <span className="muted">اسم الفرع</span>
                      <input className="input mt-1" value={(editDraft.nameAr ?? b.nameAr) as string} onChange={(e) => setEditDraft({ ...editDraft, nameAr: e.target.value })} />
                    </label>
                    <label className="block text-xs">
                      <span className="muted">التليفون</span>
                      <input className="input mt-1" dir="ltr" value={(editDraft.phone ?? '') as string} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} />
                    </label>
                    <label className="block text-xs sm:col-span-2">
                      <span className="muted">العنوان</span>
                      <input className="input mt-1" value={(editDraft.address ?? '') as string} onChange={(e) => setEditDraft({ ...editDraft, address: e.target.value })} />
                    </label>
                    <div className="sm:col-span-2">
                      <button type="button" className="btn-gold" disabled={busy === b.id} onClick={() => save(b)}>
                        {busy === b.id ? 'جارٍ الحفظ…' : 'حفظ التعديل'}
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
