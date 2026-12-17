'use client';

import { useState } from 'react';
import { apiBlob } from '@/lib/api';

// The API needs the bearer token, so a plain link cannot fetch the file:
// the browser downloads it as a blob and saves it under its real name.
export function DownloadButton({ documentId, fileName, className }: { documentId: string; fileName: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function onClick() {
    setBusy(true);
    setError(false);
    try {
      const blob = await apiBlob(`/documents/${documentId}/file`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={onClick} disabled={busy} className={className ?? 'text-sm font-semibold text-gold'}>
      {busy ? 'جارٍ التحميل…' : error ? 'تعذّر التحميل' : 'تحميل'}
    </button>
  );
}
