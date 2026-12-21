'use client';

// عروض محفوظة لقايمة القضايا: الأعمدة اللي تظهر + الفلتر + الترتيب، لكل مستخدم على حدة.
// الشاشة مش بتخزّن حاجة بنفسها — كل كتابة بتروح للـAPI، وكل قراءة بترجع من عنده،
// عشان اللي بيتحفظ هو اللي المستخدم شايفه بالظبط مش نسخة تانية في المتصفح.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';

export type CaseColumn = 'client' | 'court' | 'status' | 'nextSession';

export const CASE_COLUMNS: { key: CaseColumn; label: string }[] = [
  { key: 'client', label: 'الموكل' },
  { key: 'court', label: 'المحكمة' },
  { key: 'status', label: 'الحالة' },
  { key: 'nextSession', label: 'الجلسة القادمة' },
];

type View = {
  id: string;
  name: string;
  columns: string[];
  filters: { status?: string; q?: string };
  isDefault: boolean;
};

export function SavedViewsBar({
  status,
  q,
  columns,
  onApply,
}: {
  status: string;
  q: string;
  columns: CaseColumn[];
  onApply: (v: { status: string; q: string; columns: CaseColumn[] }) => void;
}) {
  const [views, setViews] = useState<View[]>([]);
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<CaseColumn[]>(columns);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: View[] }>('/saved-views?entity=case');
      setViews(res.items ?? []);
      setError(null);
    } catch (e) {
      setViews([]);
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // العرض الافتراضي بيتطبق أول ما القايمة تيجي — ده معناه: «افتح القضية بالشكل اللي أنا باحببه».
  useEffect(() => {
    const def = views.find((v) => v.isDefault);
    if (def && !selected) apply(def);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views]);

  function apply(v: View) {
    setSelected(v.id);
    const cols = (v.columns ?? []).filter((c): c is CaseColumn => CASE_COLUMNS.some((k) => k.key === c));
    onApply({
      status: v.filters?.status ?? 'all',
      q: v.filters?.q ?? '',
      columns: cols.length ? cols : columns,
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const created = await api<View>('/saved-views', {
        method: 'POST',
        body: { entity: 'case', name: name.trim(), columns: picked, filters: { status, q }, sort: {} },
      });
      setName('');
      setOpen(false);
      await load();
      setSelected(created.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await api(`/saved-views/${id}`, { method: 'DELETE' });
      if (selected === id) setSelected('');
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function makeDefault(id: string) {
    setBusy(true);
    try {
      await api(`/saved-views/${id}/default`, { method: 'POST' });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const current = views.find((v) => v.id === selected) ?? null;

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className="block text-xs font-semibold" htmlFor="saved-view">عرض محفوظ</label>
        <select
          id="saved-view"
          className="input mt-1"
          value={selected}
          onChange={(e) => {
            const v = views.find((x) => x.id === e.target.value);
            if (v) apply(v);
            else setSelected('');
          }}
        >
          <option value="">— بدون عرض محفوظ —</option>
          {views.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
              {v.isDefault ? ' (افتراضي)' : ''}
            </option>
          ))}
        </select>
      </div>

      <button type="button" className="btn-ghost" onClick={() => { setPicked(columns); setOpen((o) => !o); }}>
        {open ? 'إغلاق' : 'احفظ العرض'}
      </button>

      {current ? (
        <>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => makeDefault(current.id)}>
            خليه افتراضي
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => remove(current.id)}>
            امسح العرض
          </button>
        </>
      ) : null}

      {open ? (
        <div className="w-full rounded-lg border border-[var(--border)] p-3">
          <label className="block text-xs font-semibold" htmlFor="view-name">اسم العرض</label>
          <input id="view-name" className="input mt-1 w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: قضايا نشطة بالمحكمة" />
          <p className="mt-2 text-xs font-semibold">الأعمدة اللي تظهر</p>
          <div className="mt-1 flex flex-wrap gap-3">
            {CASE_COLUMNS.map((c) => (
              <label key={c.key} className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={picked.includes(c.key)}
                  onChange={(e) =>
                    setPicked((p) => (e.target.checked ? [...p, c.key] : p.filter((k) => k !== c.key)))
                  }
                />
                {c.label}
              </label>
            ))}
          </div>
          <p className="muted mt-2 text-xs">
            بيتحفظ مع العرض كمان الفلتر الحالي ({status === 'all' ? 'كل الحالات' : status}) وكلمة البحث.
          </p>
          <button type="button" className="btn btn-gold mt-2" disabled={busy || !name.trim()} onClick={save}>
            {busy ? 'بيتحفظ…' : 'حفظ'}
          </button>
        </div>
      ) : null}

      {error ? <p className="w-full text-sm text-danger" role="alert">{error}</p> : null}
    </div>
  );
}
