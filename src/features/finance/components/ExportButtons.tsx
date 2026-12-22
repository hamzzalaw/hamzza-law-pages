'use client';

import { useState } from 'react';
import { apiBlob, ApiError } from '@/lib/api';
import { styles as s } from '@/features/ui/kit';

// Secondary actions: the gold button on this screen belongs to adding a fee,
// not to exporting. These stay quiet.
export function ExportButtons({ path, baseName }: { path: string; baseName: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(format: 'xlsx' | 'csv') {
    setBusy(format);
    setError(null);
    try {
      const blob = await apiBlob(`${path}?format=${format}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setError('النتيجة أكبر من حد التصدير — ضيّق الفترة.');
      else if (e instanceof ApiError && e.status === 403) setError('التصدير خارج صلاحياتك.');
      else setError('تعذّر التصدير. جرّب تاني.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
      <div className={s.row}>
        <button type="button" className={s.btnGhost} onClick={() => download('xlsx')} disabled={busy !== null}>
          {busy === 'xlsx' ? '…' : 'تصدير Excel'}
        </button>
        <button type="button" className={s.btnGhost} onClick={() => download('csv')} disabled={busy !== null}>
          {busy === 'csv' ? '…' : 'تصدير CSV'}
        </button>
      </div>
      {error ? (
        <span role="alert" style={{ fontSize: 11.5, color: 'var(--danger-ink)' }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
