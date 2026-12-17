'use client';

import { useEffect, useState } from 'react';
import { api, apiSafe, errorText } from '@/lib/api';
import { TASK_PRIORITY } from '@/lib/format';

type CaseOption = { id: string; caseNumber: string; caseYear: number; subject?: string | null };

export function TaskCreateForm({ onDone }: { onDone?: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [dueDate, setDueDate] = useState('');
  const [caseId, setCaseId] = useState('');
  const [cases, setCases] = useState<CaseOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiSafe<{ items: CaseOption[] }>('/cases').then((res) => setCases(res?.items ?? []));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/tasks', {
        body: {
          title: title.trim(),
          description: description || null,
          priority,
          dueDate: dueDate || null,
          caseId: caseId || null,
        },
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-2 md:grid-cols-5">
      <input value={title} onChange={(e) => setTitle(e.target.value)} required className="input md:col-span-2" placeholder="عنوان المهمة" />
      <select value={caseId} onChange={(e) => setCaseId(e.target.value)} className="input">
        <option value="">بدون قضية</option>
        {cases.map((c) => (
          <option key={c.id} value={c.id}>{c.caseNumber} / {c.caseYear} — {c.subject?.slice(0, 30)}</option>
        ))}
      </select>
      <select value={priority} onChange={(e) => setPriority(e.target.value)} className="input">
        {Object.entries(TASK_PRIORITY).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
      <input value={dueDate} onChange={(e) => setDueDate(e.target.value)} type="date" className="input" dir="ltr" />
      <input value={description} onChange={(e) => setDescription(e.target.value)} className="input md:col-span-4" placeholder="وصف مختصر (اختياري)" />
      <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'إضافة مهمة'}</button>
      {error ? <div className="md:col-span-5 rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">{error}</div> : null}
    </form>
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
        <button type="button" onClick={() => setStatus('COMPLETED')} disabled={busy} className="text-xs font-semibold text-ok">إتمام</button>
      ) : null}
      {status === 'NEW' ? (
        <button type="button" onClick={() => setStatus('IN_PROGRESS')} disabled={busy} className="text-xs font-semibold text-gold">بدء</button>
      ) : null}
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </div>
  );
}
