'use client';

import { useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';

const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx';

export function UploadForm({ caseId, onDone }: { caseId: string; onDone?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const file = inputRef.current?.files?.[0];
    setError(null);
    setOk(null);
    if (!file) {
      setError('اختر ملفًا أولًا');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('أقصى حجم للملف 20 ميجابايت');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('caseId', caseId);
      if (title.trim()) fd.append('title', title.trim());
      await api('/documents', { form: fd });
      setOk('تم رفع المستند');
      setTitle('');
      if (inputRef.current) inputRef.current.value = '';
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mb-4 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-4">
      <input ref={inputRef} type="file" accept={ACCEPT} className="input md:col-span-2 file:me-2 file:rounded file:border-0 file:bg-navy file:px-2 file:py-1 file:text-white" />
      <input value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="عنوان المستند (اختياري)" />
      <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'جارٍ الرفع…' : 'رفع'}</button>
      {error ? <div className="md:col-span-4 rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-xs text-danger">{error}</div> : null}
      {ok ? <div className="md:col-span-4 rounded-lg border border-ok/30 bg-emerald-50 px-3 py-2 text-xs text-ok">{ok}</div> : null}
    </form>
  );
}
