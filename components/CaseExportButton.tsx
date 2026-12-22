'use client';

// The case archive: one ZIP of every document on the case. The API refuses with
// a reason when the case is too big or a blob is missing, and sends nothing in
// that case, so the screen has to show the refusal rather than an empty file.
import { useState } from 'react';
import { apiBlob, ApiError, errorText } from '@/lib/api';

export function CaseExportButton({ caseId }: { caseId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const blob = await apiBlob(`/documents/case/${caseId}/export`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'case-documents.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 422 ? errorText(e) : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className="btn-ghost text-xs" disabled={busy} onClick={run}>
        {busy ? 'جارٍ التجهيز…' : 'تصدير مستندات القضية (ZIP)'}
      </button>
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </span>
  );
}
