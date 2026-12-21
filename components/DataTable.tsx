'use client';

// جدول موحّد: ترتيب، اختيار أعمدة، عروض محفوظة، تحديد متعدد وإجراءات جماعية.
// على الموبايل بيترسم كروت، والتحديد المتعدد والإجراءات الجماعية في شريط
// سفلي ثابت (مش أزرار فوق الجدول بتتزحلق برة الشاشة).
// كل الحالة (الأعمدة، الترتيب، العروض) بتتحفظ في المتصفح لكل جدول لوحده،
// والفلاتر بتبقى في الرابط عند الصفحة اللي بتستخدمه.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Bookmark, Columns3, Trash2, X } from 'lucide-react';
import { ROW_FORMS, arNum, counted } from '@/lib/ar';

export type Col<T> = {
  id: string;
  label: string;
  render: (row: T) => React.ReactNode;
  sort?: (row: T) => string | number | null;
  defaultHidden?: boolean;
  nowrap?: boolean;
};

export type SortState = { id: string; dir: 'asc' | 'desc' } | null;

type SavedView = {
  name: string;
  sort: SortState;
  cols: string[];
  filters?: Record<string, string>;
};

type Props<T> = {
  storageKey: string;
  columns: Col<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  renderCard?: (row: T) => React.ReactNode;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  initialSort?: SortState;
  bulkActions?: { label: string; run: (rows: T[]) => void }[];
  filters?: Record<string, string>;
  onApplyView?: (filters: Record<string, string>, sort: SortState) => void;
  emptyText?: string;
  emptyNode?: React.ReactNode;
  caption?: string;
};

function load<V>(key: string, fallback: V): V {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as V;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function DataTable<T>({
  storageKey,
  columns,
  rows,
  rowKey,
  renderCard,
  sort,
  onSort,
  initialSort = null,
  bulkActions = [],
  filters,
  onApplyView,
  emptyText = 'لا توجد صفوف مطابقة.',
  emptyNode,
  caption,
}: Props<T>) {
  const colsKey = `hl:cols:${storageKey}`;
  const viewsKey = `hl:views:${storageKey}`;
  const sortKey = `hl:sort:${storageKey}`;

  const defaults = useMemo(() => columns.filter((c) => c.defaultHidden).map((c) => c.id), [columns]);
  const [hidden, setHidden] = useState<string[]>(defaults);
  const [views, setViews] = useState<SavedView[]>([]);
  const [innerSort, setInnerSort] = useState<SortState>(initialSort);
  const [selected, setSelected] = useState<string[]>([]);
  const [panel, setPanel] = useState<'cols' | 'views' | null>(null);
  const [viewName, setViewName] = useState('');
  const boxRef = useRef<HTMLDivElement | null>(null);

  // الأعمدة والترتيب والعروض بتتقرأ بعد أول رسم (المتصفح بس).
  useEffect(() => {
    setHidden(load<string[]>(colsKey, defaults));
    setViews(load<SavedView[]>(viewsKey, []));
    if (sort === undefined) setInnerSort(load<SortState>(sortKey, initialSort));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colsKey]);

  useEffect(() => {
    function away(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setPanel(null);
    }
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const activeSort = sort !== undefined ? sort : innerSort;

  const setSort = useCallback(
    (next: SortState) => {
      if (onSort) onSort(next);
      if (sort === undefined) {
        setInnerSort(next);
        save(sortKey, next);
      }
    },
    [onSort, sort, sortKey]
  );

  function toggleSort(id: string) {
    if (!activeSort || activeSort.id !== id) return setSort({ id, dir: 'asc' });
    if (activeSort.dir === 'asc') return setSort({ id, dir: 'desc' });
    return setSort(null);
  }

  const visibleCols = useMemo(() => columns.filter((c) => !hidden.includes(c.id)), [columns, hidden]);

  const sorted = useMemo(() => {
    if (!activeSort) return rows;
    const col = columns.find((c) => c.id === activeSort.id);
    if (!col?.sort) return rows;
    const factor = activeSort.dir === 'asc' ? 1 : -1;
    return rows.slice().sort((a, b) => {
      const va = col.sort!(a);
      const vb = col.sort!(b);
      const na = va === null || va === undefined || va === '';
      const nb = vb === null || vb === undefined || vb === '';
      if (na && nb) return 0;
      if (na) return 1;
      if (nb) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;
      return String(va).localeCompare(String(vb), 'ar') * factor;
    });
  }, [rows, activeSort, columns]);

  const selectedRows = useMemo(() => sorted.filter((r) => selected.includes(rowKey(r))), [sorted, selected, rowKey]);
  const allOn = sorted.length > 0 && selected.length === sorted.length;

  function toggleRow(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  function toggleAll() {
    setSelected(allOn ? [] : sorted.map(rowKey));
  }

  function setCol(id: string, on: boolean) {
    setHidden((h) => {
      const next = on ? h.filter((x) => x !== id) : [...h, id];
      if (next.length >= columns.length) return h;
      save(colsKey, next);
      return next;
    });
  }

  function saveView() {
    const name = viewName.trim();
    if (!name) return;
    const next = [
      ...views.filter((v) => v.name !== name),
      { name, sort: activeSort, cols: columns.filter((c) => !hidden.includes(c.id)).map((c) => c.id), filters },
    ];
    setViews(next);
    save(viewsKey, next);
    setViewName('');
    setPanel(null);
  }

  function applyView(v: SavedView) {
    const nextHidden = columns.filter((c) => !v.cols.includes(c.id)).map((c) => c.id);
    setHidden(nextHidden);
    save(colsKey, nextHidden);
    setSort(v.sort);
    if (onApplyView) onApplyView(v.filters ?? {}, v.sort);
    setPanel(null);
  }

  function deleteView(name: string) {
    const next = views.filter((v) => v.name !== name);
    setViews(next);
    save(viewsKey, next);
  }

  const sortIcon = (id: string) => {
    if (activeSort?.id !== id) return <ArrowUpDown size={12} className="opacity-40" aria-hidden />;
    return activeSort.dir === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />;
  };

  const bar = bulkActions.length > 0 && selected.length > 0 ? (
    <div
      className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center gap-2 border-t bg-[var(--surface)] px-3 py-2 shadow-[var(--shadow)] md:hidden"
      style={{ borderColor: 'var(--border)', paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
      role="region"
      aria-label="إجراءات الصفوف المحددة"
    >
      <span className="text-[12px] font-semibold text-[var(--text)]">محدد: {arNum(selected.length)}</span>
      {bulkActions.map((a) => (
        <button key={a.label} type="button" className="btn-ghost h-11 px-2 text-[12px]" onClick={() => a.run(selectedRows)}>
          {a.label}
        </button>
      ))}
      <button type="button" className="mr-auto rounded p-1.5 text-[var(--text-subtle)]" onClick={() => setSelected([])} aria-label="إلغاء التحديد">
        <X size={15} />
      </button>
    </div>
  ) : null;

  return (
    <div className="card table-wrap">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2" style={{ borderColor: 'var(--border)' }} ref={boxRef}>
        <div className="relative">
          <button type="button" className="btn-ghost text-xs" onClick={() => setPanel(panel === 'cols' ? null : 'cols')} aria-expanded={panel === 'cols'}>
            <Columns3 size={14} /> الأعمدة
          </button>
          {panel === 'cols' ? (
            <div
              className="absolute z-30 mt-1 w-56 rounded-[var(--radius)] border bg-[var(--surface)] p-2 shadow-[var(--shadow)]"
              style={{ borderColor: 'var(--border)' }}
              role="group"
              aria-label="اختيار الأعمدة"
            >
              {columns.map((c) => (
                <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 text-[12.5px] hover:bg-[var(--surface-sunken)]">
                  <input type="checkbox" checked={!hidden.includes(c.id)} onChange={(e) => setCol(c.id, e.target.checked)} />
                  {c.label}
                </label>
              ))}
            </div>
          ) : null}
        </div>

        <div className="relative">
          <button type="button" className="btn-ghost text-xs" onClick={() => setPanel(panel === 'views' ? null : 'views')} aria-expanded={panel === 'views'}>
            <Bookmark size={14} /> عروض محفوظة
          </button>
          {panel === 'views' ? (
            <div
              className="absolute z-30 mt-1 w-64 rounded-[var(--radius)] border bg-[var(--surface)] p-2 shadow-[var(--shadow)]"
              style={{ borderColor: 'var(--border)' }}
            >
              {views.length === 0 ? <p className="px-2 py-1 text-[12px] text-[var(--text-subtle)]">لا يوجد عرض محفوظ بعد.</p> : null}
              {views.map((v) => (
                <div key={v.name} className="flex items-center gap-1">
                  <button type="button" className="flex-1 rounded px-2 py-1 text-right text-[12.5px] hover:bg-[var(--surface-sunken)]" onClick={() => applyView(v)}>
                    {v.name}
                  </button>
                  <button type="button" className="rounded p-1 text-[var(--text-subtle)] hover:text-danger" onClick={() => deleteView(v.name)} aria-label={`حذف العرض ${v.name}`}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <div className="mt-1 flex gap-1 border-t pt-2" style={{ borderColor: 'var(--border)' }}>
                <input className="input h-11 text-xs" value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="اسم العرض" aria-label="اسم العرض" />
                <button type="button" className="btn-primary h-11 px-2 text-xs" onClick={saveView} disabled={!viewName.trim()}>
                  حفظ
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {activeSort ? (
          <button type="button" className="btn-ghost text-xs" onClick={() => setSort(null)}>
            <X size={13} /> إلغاء الترتيب
          </button>
        ) : null}

        <span className="muted mr-auto text-[11.5px]">{counted(sorted.length, ROW_FORMS)}</span>

        {selected.length > 0 ? (
          <div className="hidden flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-sunken)] px-2 py-1 md:flex">
            <span className="text-[11.5px] font-semibold text-[var(--text)]">محدد: {arNum(selected.length)}</span>
            {bulkActions.map((a) => (
              <button key={a.label} type="button" className="btn-ghost h-11 px-2 text-[11.5px]" onClick={() => a.run(selectedRows)}>
                {a.label}
              </button>
            ))}
            <button type="button" className="rounded p-1 text-[var(--text-subtle)] hover:text-[var(--text)]" onClick={() => setSelected([])} aria-label="إلغاء التحديد">
              <X size={13} />
            </button>
          </div>
        ) : null}
      </div>

      {/* الموبايل: كروت + تحديد. */}
      {renderCard ? (
        <div className="space-y-2 p-3 md:hidden">
          {sorted.length === 0 ? emptyNode ?? <p className="py-4 text-center text-[12.5px] text-[var(--text-muted)]">{emptyText}</p> : null}
          {bulkActions.length > 0 && sorted.length > 0 ? (
            <label className="flex items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
              <input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="تحديد كل الصفوف" />
              تحديد الكل
            </label>
          ) : null}
          {sorted.map((row) => {
            const id = rowKey(row);
            const on = selected.includes(id);
            return (
              <div
                key={id}
                className={`rounded-[var(--radius-lg)] border bg-[var(--surface)] p-3 ${on ? 'ring-2' : ''}`}
                style={{ borderColor: on ? 'var(--accent)' : 'var(--border)' }}
              >
                <div className="flex items-start gap-2">
                  {bulkActions.length > 0 ? (
                    <input type="checkbox" className="mt-1" checked={on} onChange={() => toggleRow(id)} aria-label={`تحديد الصف ${id}`} />
                  ) : null}
                  <div className="min-w-0 flex-1">{renderCard(row)}</div>
                </div>
              </div>
            );
          })}
          {selected.length > 0 ? <div className="h-16" aria-hidden /> : null}
        </div>
      ) : null}

      <div className={renderCard ? 'hidden md:block' : undefined}>
        {sorted.length === 0 && emptyNode ? <div className="p-3">{emptyNode}</div> : (
        <table className="data">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr>
              {bulkActions.length > 0 ? (
                <th className="w-8">
                  <input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="تحديد كل الصفوف" />
                </th>
              ) : null}
              {visibleCols.map((c) => (
                <th key={c.id} aria-sort={activeSort?.id === c.id ? (activeSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {c.sort ? (
                    <button type="button" className="flex items-center gap-1 font-semibold" onClick={() => toggleSort(c.id)}>
                      {c.label}
                      {sortIcon(c.id)}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={visibleCols.length + (bulkActions.length > 0 ? 1 : 0)} className="py-6 text-center text-[var(--text-muted)]">
                  {emptyText}
                </td>
              </tr>
            ) : null}
            {sorted.map((row) => {
              const id = rowKey(row);
              const on = selected.includes(id);
              return (
                <tr key={id} className={on ? 'bg-[var(--surface-sunken)]' : undefined}>
                  {bulkActions.length > 0 ? (
                    <td className="w-8">
                      <input type="checkbox" checked={on} onChange={() => toggleRow(id)} aria-label={`تحديد الصف ${id}`} />
                    </td>
                  ) : null}
                  {visibleCols.map((c) => (
                    <td key={c.id} className={c.nowrap ? 'whitespace-nowrap' : undefined}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
      </div>
      {bar}
    </div>
  );
}
