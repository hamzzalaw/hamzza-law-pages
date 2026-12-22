'use client';

// إدارة تصنيفات القضايا: القايمة اللي شاشة «قضية جديدة» بتقرا منها.
//
// الفرق بين «عطّل» و«احذف» مش شكلي: التعطيل بيشيل التصنيف من القايمة الجديدة وبس،
// والقضايا اللي عليه بتفضل زي ما هي. الحذف ممنوع لو عليه قضايا، والرسالة بتقول العدد
// وبتقترح التعطيل بدله — عشان محدش يحذف تصنيف ويطلع عليه قضايا بلا تصنيف.

import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, LoadingRows, PageHeader, Pill } from '@/features/ui/kit';
import { api, errorText } from '@/lib/api';
import { CASE_FORMS, counted } from '@/lib/ar';

type Category = {
  id: string;
  key: string;
  nameAr: string;
  sortOrder: number;
  isActive: boolean;
  caseCount: number;
};

export function CategoriesScreen() {
  const [items, setItems] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<Category | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Category[] }>('/case-categories?includeInactive=1');
      setItems(res.items ?? []);
      setError(null);
    } catch (e) {
      // `[]` هنا بتخلي الشاشة تقول «مفيش تصنيفات» فوق رسالة الخطأ — ادعاء فراغ
      // على سؤال مالوش إجابة. الحالة تفضل «مش معروفة» (null) والخطأ هو اللي بيتعرض.
      setItems(null);
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api('/case-categories', { method: 'POST', body: { nameAr: name.trim() } });
      setName('');
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function save(c: Category, patch: Partial<Category>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api<Category>(`/case-categories/${c.id}`, {
        method: 'PATCH',
        body: { nameAr: patch.nameAr ?? c.nameAr, sortOrder: patch.sortOrder ?? c.sortOrder, isActive: patch.isActive ?? c.isActive },
      });
      // التعطيل على تصنيف عليه قضايا مسموح، بس المكتب لازم يشوف الرقم قبل ما يمشي.
      if (updated && updated.isActive === false && updated.caseCount > 0) {
        setNotice(
          `«${updated.nameAr}» اتعطّل. عليه ${counted(updated.caseCount, CASE_FORMS)} ولسه شغالة زي ما هي — هو بس مش هيظهر في «قضية جديدة».`,
        );
      }
      setEditing(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: Category) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api(`/case-categories/${c.id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="الإدارة"
        title="تصنيفات القضايا"
        subtitle="القايمة اللي بتظهر في «قضية جديدة». التعطيل بيخفيها من القايمة بس، ومبيمسحش قضايا."
      />

      <Card>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grow">
            <label className="block text-xs font-semibold" htmlFor="cat-name">
              تصنيف جديد
            </label>
            <input
              id="cat-name"
              className="input mt-1 w-full"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: تحكيم"
            />
          </div>
          <button type="button" className="btn btn-gold" disabled={busy || !name.trim()} onClick={add}>
            {busy ? 'بيتضاف…' : 'إضافة'}
          </button>
        </div>
        {error ? (
          <div className="mt-2" role="alert">
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
            <button type="button" className="btn-ghost mt-2" onClick={() => void load()}>
              إعادة المحاولة
            </button>
          </div>
        ) : null}
        {notice ? <p className="mt-2 text-sm text-[var(--text-muted)]">{notice}</p> : null}
      </Card>

      <Card>
        {items === null ? (
          error ? null : (
            <LoadingRows rows={5} />
          )
        ) : items.length === 0 && !error ? (
          <EmptyState title="مفيش تصنيفات" body="أضف تصنيف واحد على الأقل عشان تقدر تسجل قضية." />
        ) : (
          <>
            {/* على ٣٦٠ عمود الأزرار كان بره الشاشة: المستخدم بيشوف الصف ومش شايف
                «تعديل» ولا «تعطيل» ولا «حذف». الكارت بيحط الأزرار تحت البيانات. */}
            <ul className="space-y-2 md:hidden">
              {items.map((c) => (
                <li key={c.id} className="rounded-xl border border-[var(--border)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {editing?.id === c.id ? (
                        <input
                          className="input"
                          value={editing.nameAr}
                          onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })}
                          aria-label={`اسم ${c.nameAr}`}
                        />
                      ) : (
                        <>
                          <strong className="block">{c.nameAr}</strong>
                          <span className="muted block text-xs" dir="ltr">
                            {c.key}
                          </span>
                        </>
                      )}
                    </div>
                    <Pill tone={c.isActive ? 'navy' : 'muted'}>{c.isActive ? 'مفعّل' : 'معطّل'}</Pill>
                  </div>
                  <div className="muted mt-1 flex flex-wrap items-center gap-3 text-[11.5px]">
                    <span>
                      الترتيب:{' '}
                      {editing?.id === c.id ? (
                        <input
                          className="input inline-block w-16"
                          type="number"
                          value={editing.sortOrder}
                          onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                          aria-label={`ترتيب ${c.nameAr}`}
                        />
                      ) : (
                        c.sortOrder
                      )}
                    </span>
                    <span>القضايا: {c.caseCount}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {editing?.id === c.id ? (
                      <>
                        <button
                          type="button"
                          className="btn-ghost"
                          disabled={busy}
                          onClick={() => save(c, { nameAr: editing.nameAr, sortOrder: editing.sortOrder })}
                        >
                          حفظ
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                          إلغاء
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn-ghost" onClick={() => setEditing(c)}>
                          تعديل
                        </button>
                        <button type="button" className="btn-ghost" disabled={busy} onClick={() => save(c, { isActive: !c.isActive })}>
                          {c.isActive ? 'تعطيل' : 'تفعيل'}
                        </button>
                        {c.caseCount === 0 ? (
                          <button type="button" className="btn-ghost" disabled={busy} onClick={() => remove(c)}>
                            حذف
                          </button>
                        ) : (
                          <span className="muted text-xs">عليه {counted(c.caseCount, CASE_FORMS)} — يتعطّل مش يتحذف</span>
                        )}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-right">
                      <th className="p-2">التصنيف</th>
                      <th className="p-2">الترتيب</th>
                      <th className="p-2">الحالة</th>
                      <th className="p-2">القضايا</th>
                      <th className="p-2" aria-label="خيارات" />
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((c) => (
                      <tr key={c.id} className="border-t border-[var(--border)]">
                        <td className="p-2">
                          {editing?.id === c.id ? (
                            <input
                              className="input"
                              value={editing.nameAr}
                              onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })}
                              aria-label={`اسم ${c.nameAr}`}
                            />
                          ) : (
                            <>
                              <strong>{c.nameAr}</strong>
                              <span className="muted block text-xs" dir="ltr">
                                {c.key}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="p-2">
                          {editing?.id === c.id ? (
                            <input
                              className="input"
                              type="number"
                              value={editing.sortOrder}
                              onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                              aria-label={`ترتيب ${c.nameAr}`}
                            />
                          ) : (
                            c.sortOrder
                          )}
                        </td>
                        <td className="p-2">
                          <Pill tone={c.isActive ? 'navy' : 'muted'}>{c.isActive ? 'مفعّل' : 'معطّل'}</Pill>
                        </td>
                        <td className="p-2">{c.caseCount}</td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-2">
                            {editing?.id === c.id ? (
                              <>
                                <button
                                  type="button"
                                  className="btn-ghost"
                                  disabled={busy}
                                  onClick={() => save(c, { nameAr: editing.nameAr, sortOrder: editing.sortOrder })}
                                >
                                  حفظ
                                </button>
                                <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="btn-ghost" onClick={() => setEditing(c)}>
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  className="btn-ghost"
                                  disabled={busy}
                                  onClick={() => save(c, { isActive: !c.isActive })}
                                >
                                  {c.isActive ? 'تعطيل' : 'تفعيل'}
                                </button>
                                {c.caseCount === 0 ? (
                                  <button type="button" className="btn-ghost" disabled={busy} onClick={() => remove(c)}>
                                    حذف
                                  </button>
                                ) : (
                                  <span className="muted text-xs">عليه {counted(c.caseCount, CASE_FORMS)} — يتعطّل مش يتحذف</span>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
