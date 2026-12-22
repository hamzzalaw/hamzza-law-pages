'use client';

// A50 — المعاينة داخل النظام. البايتات بتيجي من /documents/:id/preview بصلاحية
// المستخدم، فبتتحوّل لـobject URL وبتتعرض في درج جوّه الصفحة (مش تاب جديد،
// عشان المحامي مايفقدش مكانه في القايمة). الـURL بيتلغى عند الإغلاق.
import { useEffect, useRef, useState } from 'react';
import { apiBlob, errorText } from '@/lib/api';
import { Spinner } from '@/components/ui';
import { PdfCanvasViewer } from '@/components/PdfCanvasViewer';


export function DocumentPreview({ documentId, fileName, mimeType, onClose }: { documentId: string; fileName: string; mimeType?: string | null; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isImage = !!mimeType && mimeType.startsWith('image/');
  const isPdf = !mimeType || mimeType === 'application/pdf';

  useEffect(() => {
    let revoked = false;
    let made: string | null = null;
    (async () => {
      try {
        const blob = await apiBlob(`/documents/${documentId}/preview`);
        if (revoked) return;
        blobRef.current = blob;
        made = URL.createObjectURL(blob);
        setUrl(made);
      } catch (e) {
        setError(errorText(e));
      }
    })();
    return () => {
      revoked = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [documentId]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--text)]">{fileName}</p>
        <button type="button" className="btn-ghost" onClick={onClose}>إغلاق المعاينة</button>
      </div>
      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
      {!url && !error ? <div className="card card-pad"><Spinner /></div> : null}
      {url && isImage ? <img src={url} alt={fileName} className="max-h-[70vh] w-auto rounded-lg border border-[var(--border)]" /> : null}
      {/* المعاينة المدمجة: pdf.js بيرسم الصفحات على canvas جوّه الدرج، وبياخد
          cmaps الخطوط من نفس أصل الموقع عشان العربي يطلع كامل. لو العارض فشل،
          الرسالة بتظهر جوّه الدرج وبيبقى فيه تاب جديد وتنزيل تحت. */}
      {url && isPdf && blobRef.current ? (
        <div className="space-y-2">
          <div className="max-h-[70vh] overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2">
            <PdfCanvasViewer blob={blobRef.current} />
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn-ghost">فتح في تاب جديد</a>
            <a href={url} download={fileName} className="btn-ghost">تنزيل</a>
          </div>
        </div>
      ) : null}
      {url && !isImage && !isPdf ? (
        <div className="card card-pad text-sm text-[var(--text-muted)]">
          النوع ده مش بيتعرض جوّه النظام ({mimeType ?? 'غير معروف'}) — نزّله وشوفه بره.
        </div>
      ) : null}
    </div>
  );
}
