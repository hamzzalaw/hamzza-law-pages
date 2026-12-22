'use client';

import { useState } from 'react';
import { apiBlob, ApiError } from '@/lib/api';

// Exports need the bearer token, so they cannot be plain links: the file is
// fetched as a blob and saved under a name the office can recognise.
export function ExportButton({
  path,
  fileName,
  label,
  className = 'btn-ghost',
}: {
  path: string;
  fileName: string;
  label: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      const blob = await apiBlob(path);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      // 422 means the result is too large: narrow the filters, do not retry.
      if (e instanceof ApiError && e.status === 422) setError('النتيجة أكبر من حد التصدير — ضيّق الفلاتر.');
      else if (e instanceof ApiError && e.status === 403) setError('مش مسموح لك بالتصدير.');
      else setError('تعذّر التصدير.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className={className} disabled={busy} onClick={onClick}>
        {busy ? 'جارٍ التصدير…' : label}
      </button>
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </span>
  );
}
