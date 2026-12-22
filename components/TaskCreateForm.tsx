'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { toast } from '@/components/Toast';
import { TASK_PRIORITY } from '@/lib/format';
import { DateField } from '@/components/DateField';
import { DraftNote, rules, useLeaveGuard, useSmartForm } from '@/components/smartForm';

type CaseOption = { id: string; caseNumber: string; caseYear: number; subject?: string | null };

export function TaskCreateForm({ onDone }: { onDone?: () => void }) {
  const initial = useMemo(() => ({ title: '', description: '', priority: 'NORMAL', dueDate: '', caseId: '' }), []);
  const f = useSmartForm('task-new', initial, {
    title: [rules.required('عنوان المهمة'), rules.minLen('عنوان المهمة', 3)],
  });
  const { dialog } = useLeaveGuard(f.dirty);

  const [cases, setCases] = useState<CaseOption[]>([]);
  // فشل تحميل القضايا مش «مفيش قضايا»: القايمة الفاضية كانت بتخلي الاختيار يقول
  // «بدون قضية» كأنه الحقيقة، والمهمة تتسجل من غير ربط ومحدش يعرف ليه.
  const [casesFailed, setCasesFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<{ items: CaseOption[] }>('/cases')
      .then((res) => {
        if (alive) setCases(res?.items ?? []);
      })
      .catch(() => {
        if (alive) setCasesFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    f.setSubmitted(true);
    if (!f.valid) {
      setError('عنوان المهمة مطلوب.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/tasks', {
        body: {
          title: f.values.title.trim(),
          description: f.values.description || null,
          priority: f.values.priority,
          dueDate: f.values.dueDate || null,
          caseId: f.values.caseId || null,
        },
      });
      f.clearDraft();
      toast('اتضافت المهمة.');
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-2 md:grid-cols-5">
        <label className="block text-xs font-semibold text-[var(--text-muted)] md:col-span-2">
          عنوان المهمة *
          <input {...f.bind('title')} className="input mt-1" placeholder="ما المطلوب عمله؟" />
          {f.errorFor('title') ? (
            <span id="err-title" className="mt-1 block text-[11.5px] font-semibold text-danger">{f.errorFor('title')}</span>
          ) : null}
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          القضية
          {casesFailed ? (
            <span className="mt-1 block text-[11.5px] font-semibold text-danger">تعذّر تحميل القضايا — مش هينفع تربط المهمة بقضية دلوقتي.</span>
          ) : null}
          <select {...f.bind('caseId')} className="input mt-1">
            <option value="">بدون قضية</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>{c.caseNumber}/{c.caseYear} — {c.subject?.slice(0, 30)}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          الأولوية
          <select {...f.bind('priority')} className="input mt-1">
            {Object.entries(TASK_PRIORITY).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          تاريخ الاستحقاق
          <div className="mt-1"><DateField value={f.values.dueDate} onChange={(v) => f.setValues({ ...f.values, dueDate: v })} placeholder="اختر التاريخ" /></div>
        </label>
        <label className="block text-xs font-semibold text-[var(--text-muted)] md:col-span-4">
          وصف مختصر (اختياري)
          <input {...f.bind('description')} className="input mt-1" placeholder="تفاصيل إضافية" />
        </label>
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'إضافة مهمة'}</button>
        {error ? <div role="alert" className="md:col-span-5 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
        <div className="md:col-span-5">
          <DraftNote savedAt={f.savedAt} restored={f.restored} onDiscard={f.discardDraft} />
        </div>
      </form>
      {dialog}
    </>
  );
}

export function TaskRowActions({ taskId, status, onDone }: { taskId: string; status: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function setStatus(next: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/tasks/${taskId}`, { method: 'PATCH', body: { status: next } });
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {status !== 'COMPLETED' ? (
        <button type="button" onClick={() => setStatus('COMPLETED')} disabled={busy} className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-xs font-semibold text-ok">إتمام</button>
      ) : null}
      {status === 'NEW' ? (
        <button type="button" onClick={() => setStatus('IN_PROGRESS')} disabled={busy} className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-xs font-semibold text-gold">بدء</button>
      ) : null}
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </div>
  );
}
