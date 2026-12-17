'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { d, TASK_PRIORITY, TASK_STATUS } from '@/lib/format';
import { Empty, Spinner } from '@/components/ui';
import { TaskCreateForm, TaskRowActions } from '@/components/TaskCreateForm';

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

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('OPEN');
  const [onlyLate, setOnlyLate] = useState(false);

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
    return rows
      .filter((t) => {
        if (status === 'OPEN' && !OPEN.includes(t.status)) return false;
        if (status === 'COMPLETED' && t.status !== 'COMPLETED') return false;
        if (status === 'LATE' && !isLate(t)) return false;
        if (onlyLate && !isLate(t)) return false;
        if (!needle) return true;
        return [t.title, t.description, t.caseNumber, t.assigneeName].filter(Boolean).some((v) => String(v).includes(needle));
      })
      .slice()
      .sort((a, b) => {
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      });
  }, [tasks, q, status, onlyLate]);

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المهام</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">مهام المكتب</h1>
        <p className="muted mt-1">كل مهمة مربوطة بقضية، وكل واحدة ليها مسؤول وموعد استحقاق.</p>
      </header>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

      <section className="card card-pad">
        <h2 className="h-title mb-3">مهمة جديدة</h2>
        <TaskCreateForm onDone={load} />
      </section>

      <div className="card card-pad grid gap-2 sm:grid-cols-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} className="input sm:col-span-2" placeholder="ابحث في المهمة أو القضية أو المسؤول…" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="input">
          <option value="OPEN">الشغّالة</option>
          <option value="LATE">اللي فات موعدها</option>
          <option value="COMPLETED">المكتملة</option>
          <option value="ALL">الكل</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyLate} onChange={(e) => setOnlyLate(e.target.checked)} />
          فات موعدها فقط
        </label>
      </div>

      <div className="card strip">
        {[
          { label: 'كل المهام', value: counts.total },
          { label: 'شغّالة', value: counts.open },
          { label: 'فات موعدها', value: counts.overdue },
          { label: 'مكتملة', value: counts.done },
        ].map((s) => (
          <div key={s.label} className="stat">
            <b>{tasks ? s.value : '—'}</b>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {tasks === null && !error ? <div className="card"><Spinner /></div> : null}
      {tasks && tasks.length === 0 ? <Empty>مفيش مهام مسجلة.</Empty> : null}
      {tasks && tasks.length > 0 && visible.length === 0 ? <Empty>مفيش مهام مطابقة للفلتر.</Empty> : null}

      {visible.length > 0 ? (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>المهمة</th>
                <th>القضية</th>
                <th>المسؤول</th>
                <th>الاستحقاق</th>
                <th>الأولوية</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => {
                const late = t.dueDate && new Date(t.dueDate).getTime() < Date.now() && OPEN.includes(t.status);
                return (
                  <tr key={t.id}>
                    <td>
                      <div className="font-semibold">{t.title}</div>
                      {t.description ? <div className="text-xs text-slate-400">{t.description}</div> : null}
                    </td>
                    <td className="whitespace-nowrap">
                      {t.caseId && t.caseNumber ? (
                        <Link href={`/cases/view?id=${t.caseId}`} className="text-navy hover:text-gold">{t.caseNumber}</Link>
                      ) : '—'}
                    </td>
                    <td>{t.assigneeName ?? '—'}</td>
                    <td className={`whitespace-nowrap ${late ? 'font-semibold text-danger' : ''}`}>{t.dueDate ? d(t.dueDate) : '—'}</td>
                    <td><span className={`pill ${t.priority === 'URGENT' || t.priority === 'HIGH' ? 'pill-red' : ''}`}>{t.priorityLabel ?? TASK_PRIORITY[t.priority] ?? t.priority}</span></td>
                    <td><span className="badge bg-slate-100 text-slate-700">{t.statusLabel ?? TASK_STATUS[t.status] ?? t.status}</span></td>
                    <td><TaskRowActions taskId={t.id} status={t.status} onDone={load} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
