'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD } from '@/features/ui/format';
import { Card, ChipBar, EmptyState, LoadingRows, Notice, PageHeader, Pill } from '@/features/ui/kit';
import { ErrorState } from '@/components';
import { Drawer } from '@/components/ds';
import { TaskCreateForm, TaskRowActions } from '@/components/TaskCreateForm';
import s from '@/features/ui/ui.module.css';

// عقد /tasks: الحقول دي بالظبط هي اللي بيرجّعها الخادم لكل مهمة.
type TaskRow = {
  id: string;
  title: string;
  priority?: string | null;
  priorityLabel?: string | null;
  status: string;
  statusLabel?: string | null;
  description?: string | null;
  caseId?: string | null;
  caseNumber?: string | null;
  assigneeName?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  caseOutOfScope?: boolean | null;
};

type TasksPayload = { items: TaskRow[]; limited?: boolean };

const STATUS_FILTERS = [
  { value: 'all', label: 'الكل' },
  { value: 'NEW', label: 'جديدة' },
  { value: 'IN_PROGRESS', label: 'قيد التنفيذ' },
  { value: 'COMPLETED', label: 'مكتملة' },
  { value: 'OVERDUE', label: 'متأخرة' },
  { value: 'CANCELLED', label: 'ملغاة' },
] as const;

function priorityTone(p?: string | null): 'red' | 'warn' | 'muted' {
  if (p === 'URGENT' || p === 'HIGH') return 'red';
  if (p === 'NORMAL') return 'warn';
  return 'muted';
}

function statusTone(st: string): 'ok' | 'red' | 'navy' | 'muted' {
  if (st === 'COMPLETED') return 'ok';
  if (st === 'OVERDUE') return 'red';
  if (st === 'IN_PROGRESS') return 'navy';
  return 'muted';
}

export function TasksScreen() {
  const [status, setStatus] = useState<string>('all');
  const [mine, setMine] = useState(false);
  const [creating, setCreating] = useState(false);

  // TODO(pagination): /tasks بيتجاهل limit/page/cursor وسقفه 200 صف.
  //  الشاشة بتعرض اللي راجع كله؛ لو السقف بقى مشكلة، ده مكان pagination حقيقي.
  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (status !== 'all') params.set('status', status);
    if (mine) params.set('mine', '1');
    const qs = params.toString();
    return api<TasksPayload>(`/tasks${qs ? `?${qs}` : ''}`);
  }, [status, mine]);

  const { data, error, loading, reload } = useResource(load, [status, mine]);

  const rows = data?.items ?? [];
  const hasRows = rows.length > 0;
  const filtered = status !== 'all' || mine;

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const r of rows) out[r.status] = (out[r.status] ?? 0) + 1;
    return out;
  }, [rows]);

  return (
    <div className={s.page}>
      <PageHeader
        kicker="العمل اليومي"
        title="المهام"
        subtitle="كل مهمة مربوطة بقضية، وليها مسؤول وموعد استحقاق."
        actions={
          hasRows ? (
            <span className="hidden md:inline-block">
              <button type="button" className="btn btn-gold" onClick={() => setCreating(true)}>
                مهمة جديدة
              </button>
            </span>
          ) : null
        }
      />

      <div className={s.toolbar}>
        <ChipBar
          label="تصفية بالحالة"
          value={status}
          onChange={setStatus}
          options={STATUS_FILTERS.map((f) => ({
            value: f.value,
            label: f.label,
            // في وضع الخطأ مفيش عدّ — «0» معناها «مفيش مهام»، وده ادعاء
            // والبيانات ماوصلتش. الشريحة بتفضل من غير رقم.
            count: error || loading ? undefined : f.value === 'all' ? rows.length : counts[f.value],
          }))}
        />
        {/* فلتر مدعوم على الخادم (mine=1) — مش تصفية محلية */}
        <button type="button" className={mine ? s.chipOn : s.chip} aria-pressed={mine} onClick={() => setMine((v) => !v)}>
          مهامي
        </button>
      </div>

      <Card>
        {loading ? (
          <LoadingRows rows={6} />
        ) : error ? (
          <ErrorState onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtered ? 'مفيش مهام بالفلتر ده' : 'مفيش مهام مسجلة بعد'}
            body={filtered ? 'جرّب حالة تانية أو شيل فلتر «مهامي».' : 'أول مهمة تتسجل هتظهر هنا بمسؤولها وموعد استحقاقها.'}
            action={
              filtered ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setStatus('all');
                    setMine(false);
                  }}
                >
                  مسح الفلاتر
                </button>
              ) : (
                <span className="hidden md:inline-block">
                  <button type="button" className="btn btn-gold" onClick={() => setCreating(true)}>
                    تسجيل أول مهمة
                  </button>
                </span>
              )
            }
          />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>المهمة</th>
                    <th>الأولوية</th>
                    <th>الحالة</th>
                    <th>المسؤول</th>
                    <th>الاستحقاق</th>
                    <th>القضية</th>
                    <th aria-label="إجراء" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <span className={s.rowLink}>
                          <span>{r.title}</span>
                          {r.description ? <span className={s.sub}>{r.description}</span> : null}
                        </span>
                      </td>
                      {/* شارة بلون حالة واسمها «—» بتقول حاجة وتنفيها في نفس الوقت.
                          من غير ليبل من الخادم مفيش شارة — شرطة محايدة بس. */}
                      <td>
                        {r.priorityLabel ? (
                          <Pill tone={priorityTone(r.priority)}>{r.priorityLabel}</Pill>
                        ) : (
                          <span className={s.sub}>—</span>
                        )}
                      </td>
                      <td>{r.statusLabel ? <Pill tone={statusTone(r.status)}>{r.statusLabel}</Pill> : <span className={s.sub}>—</span>}</td>
                      <td>{r.assigneeName ?? '—'}</td>
                      <td className={s.num}>{r.dueDate ? dateYMD(r.dueDate) : '—'}</td>
                      <td>
                        {r.caseId ? (
                          <Link href={`/cases/view?id=${r.caseId}`} className={s.num}>
                            {r.caseNumber ?? '—'}
                          </Link>
                        ) : (
                          <span className={s.sub}>—</span>
                        )}
                      </td>
                      <td>
                        <TaskRowActions taskId={r.id} status={r.status} onDone={reload} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className={s.cards}>
              {rows.map((r) => (
                <li key={r.id} className={s.rowCard}>
                  <div className={s.rowBetween}>
                    <span className={s.rowLink}>
                      <span>{r.title}</span>
                      {r.description ? <span className={s.sub}>{r.description}</span> : null}
                    </span>
                    {r.statusLabel ? <Pill tone={statusTone(r.status)}>{r.statusLabel}</Pill> : <span className={s.sub}>—</span>}
                  </div>
                  <div className={s.metaGrid}>
                    <span>الأولوية: {r.priorityLabel ?? '—'}</span>
                    <span>المسؤول: {r.assigneeName ?? '—'}</span>
                    <span>الاستحقاق: {r.dueDate ? dateYMD(r.dueDate) : '—'}</span>
                  </div>
                  {r.caseId ? (
                    <Link href={`/cases/view?id=${r.caseId}`} className={s.sub}>
                      القضية {r.caseNumber ?? ''}
                    </Link>
                  ) : null}
                  <TaskRowActions taskId={r.id} status={r.status} onDone={reload} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {error ? <Notice tone="error">مش قادر أحدّث القايمة. جرّب تاني.</Notice> : null}

      {/* الموبايل: فعل أساسي واحد ثابت تحت */}
      <span className="sticky bottom-4 z-40 md:hidden self-start">
        <button type="button" className="btn btn-gold" onClick={() => setCreating(true)}>
          مهمة جديدة
        </button>
      </span>

      <Drawer open={creating} onClose={() => setCreating(false)} title="مهمة جديدة">
        {creating ? (
          <TaskCreateForm
            onDone={() => {
              setCreating(false);
              void reload();
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}
