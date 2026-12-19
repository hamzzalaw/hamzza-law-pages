'use client';

// A51 — تصدير مستندات القضية ZIP. الخادم بيبني الأرشيف ويرجّعه، فالواجهة بتستلم
// blob واحد وبتنزّله؛ مفيش تجميع ملفات في المتصفح.
import { useState } from 'react';
import { apiBlob } from '@/lib/api';

export function CaseZipButton({ caseId, caseNumber }: { caseId: string; caseNumber?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function onClick() {
    setBusy(true);
    setError(false);
    try {
      const blob = await apiBlob(`/documents/case/${caseId}/export`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `مستندات-${caseNumber ?? caseId}.zip`;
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
    <button type="button" onClick={onClick} disabled={busy} className="btn-ghost">
      {busy ? 'جارٍ التجهيز…' : error ? 'تعذّر التصدير' : 'تصدير المستندات (ZIP)'}
    </button>
  );
}
