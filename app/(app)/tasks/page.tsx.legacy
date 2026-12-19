'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { PRIORITY, TASK_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { copyText, downloadCsv } from '@/lib/csv';
import { Empty, Spinner } from '@/components/ui';
import { TaskCreateForm, TaskRowActions } from '@/components/TaskCreateForm';
import { DataTable, type Col } from '@/components/DataTable';
import { Drawer } from '@/components/ds';
import { SlidersHorizontal } from 'lucide-react';

type Task = {
  id: string;
  title: string;
  description?: string | null;
  priority: string;
  status: string;
  startDate?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  assigneeName?: string | null;
  statusLabel?: string | null;
  priorityLabel?: string | null;
};

const OPEN = ['NEW', 'IN_PROGRESS', 'OVERDUE'];

function TasksInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const q = sp.get('q') ?? '';
  const status = sp.get('status') ?? 'OPEN';
  const onlyLate = sp.get('late') === '1';

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Task[] }>('/tasks');
      setTasks(res.items ?? []);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const rows = tasks ?? [];
    const open = rows.filter((t) => OPEN.includes(t.status)).length;
    const overdue = rows.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < Date.now() && OPEN.includes(t.status)).length;
    return { total: rows.length, open, overdue, done: rows.filter((t) => t.status === 'COMPLETED').length };
  }, [tasks]);

  const visible = useMemo(() => {
    const rows = tasks ?? [];
    const needle = q.trim();
    const isLate = (t: Task) => !!t.dueDate && new Date(t.dueDate).getTime() < Date.now() && OPEN.includes(t.status);
    return rows.filter((t) => {
      if (status === 'OPEN' && !OPEN.includes(t.status)) return false;
      if (status === 'COMPLETED' && t.status !== 'COMPLETED') return false;
      if (status === 'LATE' && !isLate(t)) return false;
      if (onlyLate && !isLate(t)) return false;
      if (!needle) return true;
      return [t.title, t.description, t.caseNumber, t.assigneeName].filter(Boolean).some((v) => String(v).includes(needle));
    });
  }, [tasks, q, status, onlyLate]);

  function pushParams(next: { q?: string; status?: string; late?: boolean }) {
    const qs = new URLSearchParams();
    const nq = next.q ?? q;
    const ns = next.status ?? status;
    const nl = next.late ?? onlyLate;
    if (nq) qs.set('q', nq);
    if (ns && ns !== 'OPEN') qs.set('status', ns);
    if (nl) qs.set('late', '1');
    router.push(`/tasks${qs.toString() ? `?${qs}` : ''}`);
  }

  const isLateRow = (t: Task) => !!t.dueDate && new Date(t.dueDate).getTime() < Date.now() && OPEN.includes(t.status);

  const columns: Col<Task>[] = useMemo(
    () => [
      {
        id: 'title',
        label: 'المهمة',
        sort: (t) => t.title,
        render: (t) => (
          <>
            <div className="font-semibold">{t.title}</div>
            {t.description ? <div className="text-xs text-[var(--text-subtle)]">{t.description}</div> : null}
          </>
        ),
      },
      {
        id: 'case',
        label: 'القضية',
        nowrap: true,
        sort: (t) => t.caseNumber ?? null,
        render: (t) =>
          t.caseId && t.caseNumber ? (
            <Link href={`/cases/view?id=${t.caseId}`} className="text-[var(--text)] hover:text-gold">
              {t.caseNumber}
            </Link>
          ) : (
            '—'
          ),
      },
      { id: 'assignee', label: 'المسؤول', sort: (t) => t.assigneeName ?? null, render: (t) => t.assigneeName ?? '—' },
      {
        id: 'due',
        label: 'الاستحقاق',
        nowrap: true,
        sort: (t) => (t.dueDate ? new Date(t.dueDate).getTime() : null),
        render: (t) => <span className={isLateRow(t) ? 'font-semibold text-danger' : undefined}>{t.dueDate ? d(t.dueDate) : '—'}</span>,
      },
      {
        id: 'priority',
        label: 'الأولوية',
        sort: (t) => t.priorityLabel ?? label(PRIORITY, t.priority),
        render: (t) => (
          <span className={`pill ${t.priority === 'URGENT' || t.priority === 'HIGH' ? 'pill-red' : ''}`}>
            {t.priorityLabel ?? label(PRIORITY, t.priority)}
          </span>
        ),
      },
      {
        id: 'status',
        label: 'الحالة',
        sort: (t) => t.statusLabel ?? TASK_STATUS[t.status] ?? t.status,
        render: (t) => <span className="badge bg-[var(--surface-sunken)] text-[var(--text)]">{t.statusLabel ?? TASK_STATUS[t.status] ?? t.status}</span>,
      },
      {
        id: 'start',
        label: 'البداية',
        nowrap: true,
        defaultHidden: true,
        sort: (t) => (t.startDate ? new Date(t.startDate).getTime() : null),
        render: (t) => (t.startDate ? d(t.startDate) : '—'),
      },
      {
        id: 'done',
        label: 'تاريخ الإتمام',
        nowrap: true,
        defaultHidden: true,
        sort: (t) => (t.completedAt ? new Date(t.completedAt).getTime() : null),
        render: (t) => (t.completedAt ? d(t.completedAt) : '—'),
      },
      { id: 'actions', label: '', render: (t) => <TaskRowActions taskId={t.id} status={t.status} onDone={load} /> },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  async function copyTitles(rows: Task[]) {
    const ok = await copyText(rows.map((t) => t.title).join('\n'));
    setNote(ok ? `تم نسخ ${arNum(rows.length)} مهمة.` : 'المتصفح منع النسخ. جرّب تصدير CSV.');
  }

  const filterForm = (
    <div className="card card-pad grid gap-2 sm:grid-cols-4">
        <label className="block text-xs font-semibold text-[var(--text-muted)] sm:col-span-2">
          بحث
          <input className="input mt-1" value={q} onChange={(e) => pushParams({ q: e.target.value })} placeholder="المهمة أو القضية أو المسؤول" />
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          حالة المهمة
          <select value={status} onChange={(e) => pushParams({ status: e.target.value })} className="input mt-1">
            <option value="OPEN">الشغّالة</option>
            <option value="LATE">تجاوز موعدها</option>
            <option value="COMPLETED">المكتملة</option>
            <option value="ALL">الكل</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyLate} onChange={(e) => pushParams({ late: e.target.checked })} />
          فات موعدها فقط
        </label>
    </div>
  );

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المهام</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">مهام المكتب</h1>
        <p className="muted mt-1">كل مهمة مربوطة بقضية، وكل واحدة ليها مسؤول وموعد استحقاق.</p>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {note ? <div className="rounded-lg bg-[var(--surface-sunken)] px-4 py-2 text-xs text-[var(--text)]">{note}</div> : null}

      <section className="card card-pad">
        <h2 className="h-title mb-3">مهمة جديدة</h2>
        <TaskCreateForm onDone={load} />
      </section>

      <div className="hidden md:block">{filterForm}</div>
      <div className="flex items-center gap-2 md:hidden">
        <button type="button" className="btn-ghost" onClick={() => setFiltersOpen(true)}>
          <SlidersHorizontal size={15} /> الفلاتر{q || status !== 'OPEN' || onlyLate ? ' (مفعّلة)' : ''}
        </button>
      </div>
      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="فلاتر المهام"
        footer={<button type="button" className="btn-primary w-full" onClick={() => setFiltersOpen(false)}>تم</button>}
      >
        {filterForm}
      </Drawer>

      <div className="card strip">
        {[
          { label: 'كل المهام', value: arNum(counts.total) },
          { label: 'شغّالة', value: arNum(counts.open) },
          { label: 'فات موعدها', value: arNum(counts.overdue) },
          { label: 'مكتملة', value: arNum(counts.done) },
        ].map((s) => (
          <div key={s.label} className="stat">
            <b>{tasks ? s.value : '—'}</b>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {tasks === null && !error ? <div className="card"><Spinner /></div> : null}
      {tasks && tasks.length === 0 ? (
        <Empty
          title="لسه مفيش مهام"
          hint="المهام هي اللي بتفكّرك بمواعيدها. كل مهمة ليها مسؤول وموعد استحقاق. أضف أول مهمة من الزرار اللي فوق."
        />
      ) : null}

      {tasks && tasks.length > 0 ? (
        <DataTable
          storageKey="tasks"
          caption="قائمة المهام"
          columns={columns}
          rows={visible}
          rowKey={(t) => t.id}
          initialSort={{ id: 'due', dir: 'asc' }}
          filters={{ q, status, late: onlyLate ? '1' : '' }}
          onApplyView={(f) => pushParams({ q: f.q ?? '', status: f.status || 'OPEN', late: f.late === '1' })}
          emptyText="لا توجد مهام مطابقة للفلتر."
          bulkActions={[
            {
              label: 'تصدير المحدد',
              run: (rows) =>
                downloadCsv(
                  'tasks-selected.csv',
                  ['المهمة', 'القضية', 'المسؤول', 'الاستحقاق', 'الأولوية', 'الحالة'],
                  rows.map((t) => [t.title, t.caseNumber, t.assigneeName, t.dueDate ? d(t.dueDate) : '', t.priorityLabel ?? label(PRIORITY, t.priority), t.statusLabel ?? label(TASK_STATUS, t.status)])
                ),
            },
            { label: 'نسخ العناوين', run: copyTitles },
          ]}
          renderCard={(t) => (
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-[var(--text)]">{t.title}</span>
                <span className={`pill shrink-0 ${t.priority === 'URGENT' || t.priority === 'HIGH' ? 'pill-red' : ''}`}>
                  {t.priorityLabel ?? label(PRIORITY, t.priority)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                <span className={`badge ${isLateRow(t) ? 'pill-red' : 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}>
                  {t.statusLabel ?? TASK_STATUS[t.status] ?? t.status}
                </span>
                <span>{t.assigneeName ?? 'بدون مسؤول'}</span>
                <span className={isLateRow(t) ? 'font-semibold text-[var(--danger)]' : ''}>{t.dueDate ? d(t.dueDate) : 'بدون استحقاق'}</span>
                {t.caseId && t.caseNumber ? <Link href={`/cases/view?id=${t.caseId}`} className="text-[var(--accent-ink)]">قضية {t.caseNumber}</Link> : null}
              </div>
              <div className="mt-2"><TaskRowActions taskId={t.id} status={t.status} onDone={load} /></div>
            </div>
          )}
        />
      ) : null}
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <TasksInner />
    </Suspense>
  );
}
