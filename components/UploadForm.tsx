'use client';

import { useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { DOC_ACCEPT_ATTR, DOC_ALLOWED_LABEL } from '@/lib/upload';

const MAX_BYTES = 20 * 1024 * 1024;

export function UploadForm({ caseId, onDone }: { caseId: string; onDone?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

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
      setError('أقصى حجم للملف ٢٠ ميجابايت');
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
      setFileName(null);
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onInvalid={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.('املأ الحقل ده بالشكل الصحيح'); }} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} onSubmit={submit} className="mb-4 grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] p-3 md:grid-cols-4">
      <div className="md:col-span-2">
        {/* اللابل مش في ترتيب الـtab، والإنبوت المخفي مش قابل للفوكس — فمستخدم
            الكيبورد مكانش يقدر يرفع ملف خالص. الزرار ده بديل بيشتغل بالكيبورد. */}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="btn-ghost w-full justify-center"
        >
          اختار ملف ({DOC_ALLOWED_LABEL})
        </button>
        <input
          ref={inputRef}
          id="doc-file"
          type="file"
          accept={DOC_ACCEPT_ATTR}
          className="hidden"
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
        />
        <div className="muted mt-1 truncate text-xs">{fileName ?? 'لم يُختر ملف'}</div>
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="عنوان المستند (اختياري)" />
      <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'جارٍ الرفع…' : 'رفع'}</button>
      {error ? <div role="alert" className="md:col-span-4 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-danger">{error}</div> : null}
      {ok ? <div className="md:col-span-4 rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-xs text-ok">{ok}</div> : null}
    </form>
  );
}
