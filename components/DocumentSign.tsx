'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiBlob, ApiError, errorText } from '@/lib/api';
import { buildAppendixCanvas, stampPdf } from '@/lib/signatureAppendix';
import { COLORS } from '@/lib/theme';

// Signing is client-side. The API records the signature (image, checksum of the
// previewed PDF, the signer from the session) and hands back identifiers and
// hashes only; the pinned PDF and the signature image are fetched separately, the
// PDF is checked against documentHash, and the appendix is stamped in the browser.
const OFFICE = 'مكتب محمد حمزة مهدي للمحاماة';

type SignatureRecord = {
  id: string;
  documentId: string;
  documentVersionId?: string;
  signerName?: string;
  signedAt: string;
  documentHash: string;
  signatureHash?: string;
  stampedHash?: string | null;
  stampMode?: string;
};

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('image read failed'));
    reader.readAsDataURL(blob);
  });
}

export function DocumentSign({ documentId, documentName }: { documentId: string; documentName: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ bytes: ArrayBuffer; checksum: string } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [record, setRecord] = useState<SignatureRecord | null>(null);
  const [appendix, setAppendix] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const resetPad = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORS.navy;
    setHasInk(false);
  }, []);

  // Load and hash the PDF that would be signed. The checksum in the request must be
  // of exactly these bytes, so a stale preview is a refused signature, not a wrong one.
  const loadPreview = useCallback(async () => {
    setPreviewing(true);
    setError(null);
    try {
      const blob = await apiBlob(`/documents/${documentId}/file`);
      const bytes = await blob.arrayBuffer();
      const checksum = await sha256Hex(bytes);
      setPreview({ bytes, checksum });
    } catch (e) {
      setError(errorText(e));
      setPreview(null);
    } finally {
      setPreviewing(false);
    }
  }, [documentId]);

  useEffect(() => {
    resetPad();
    loadPreview();
  }, [loadPreview, resetPad]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * canvas.width, y: ((e.clientY - rect.top) / rect.height) * canvas.height };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawing.current = true;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    canvasRef.current?.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (!hasInk) setHasInk(true);
  };

  const end = () => {
    drawing.current = false;
  };

  const sign = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) return setError('ارسم توقيعك في المربع الأول.');
    if (!confirmed) return setError('لازم تأكّد إنك بتوقّع المستند بنفسك.');
    if (!preview) return setError('المستند لسه بيتحمّل — استنى لحظة وأعد المحاولة.');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const image = canvas.toDataURL('image/png');
      const res = await api<SignatureRecord>(`/signatures/${documentId}`, {
        body: { image, expectedChecksum: preview.checksum, confirmed: true },
      });
      setRecord(res);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Stale checksum: the previewed bytes are no longer the current version.
        // Throw the signature and the tick away and force a fresh preview.
        resetPad();
        setConfirmed(false);
        setRecord(null);
        setAppendix(null);
        // Refresh first: loadPreview clears the error, and the server's own Arabic
        // reason has to survive the refresh or the pad just blanks with no explanation.
        await loadPreview();
        setError(e.message || 'نسخة المستند اتغيّرت أثناء التوقيع. اتعرضت النسخة الجديدة، ارسم توقيعك تاني وأكّد من جديد.');
      } else if (e instanceof ApiError && e.status === 422) {
        setError('حجم المستند أكبر من حد التوقيع (8 ميجابايت).');
      } else if (e instanceof ApiError && e.status === 503) {
        setError('ملف المستند مش متاح للتوقيع دلوقتي. جرّب تاني بعد شوية.');
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  }, [confirmed, documentId, hasInk, loadPreview, preview, resetPad]);

  // Fetch the recorded signature image and build the appendix preview from the
  // server's own values, not from what the browser drew.
  useEffect(() => {
    let alive = true;
    if (!record) {
      setAppendix(null);
      return;
    }
    (async () => {
      try {
        const imgBlob = await apiBlob(`/signatures/${record.id}/image`);
        const imgUrl = await blobToDataUrl(imgBlob);
        const canvas = await buildAppendixCanvas({
          officeName: OFFICE,
          reference: record.id,
          signedAt: record.signedAt,
          documentHash: record.documentHash,
          signatureDataUrl: imgUrl,
        });
        if (alive) setAppendix(canvas.toDataURL('image/png'));
      } catch (e) {
        if (alive) setError(errorText(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [record]);

  async function download() {
    if (!record) return;
    setDownloading(true);
    setError(null);
    setNotice(null);
    try {
      const sourceBlob = await apiBlob(`/signatures/${record.id}/source`);
      const source = await sourceBlob.arrayBuffer();
      // Refuse to stamp bytes that are not the document this signature covers.
      const actual = await sha256Hex(source);
      if (actual !== record.documentHash) {
        setError('بصمة الملف المسحوب لا تطابق بصمة المستند الموقّع — تم رفض الإضافة.');
        return;
      }
      const imgBlob = await apiBlob(`/signatures/${record.id}/image`);
      const canvas = await buildAppendixCanvas({
        officeName: OFFICE,
        reference: record.id,
        signedAt: record.signedAt,
        documentHash: record.documentHash,
        signatureDataUrl: await blobToDataUrl(imgBlob),
      });
      const bytes = await stampPdf(source, canvas);
      const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = documentName.replace(/\.pdf$/i, '') + '-موقّع.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setNotice('تم تجهيز المستند الموقّع على جهازك، وبصمته مطابقة للمستند الموقّع.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="card card-pad space-y-3">
        <h2 className="h-title">توقيع المستند</h2>
        <p className="muted text-sm">
          التوقيع بيتسجل باسم الحساب اللي داخل دلوقتي، مش باسم مكتوب. المرفق بيتضاف على نسخة من المستند عندك في المتصفح بعد التأكد من بصمتها، والخادم بيحفظ مرجع التوقيع والبصمة.
        </p>

        {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}
        {notice ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">{notice}</div> : null}

        <div className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">
          <div className="muted">بصمة النسخة المعروضة (SHA-256)</div>
          <div dir="ltr" className="break-all font-mono">
            {previewing ? 'جارٍ حساب البصمة…' : preview ? preview.checksum : '—'}
          </div>
          <button type="button" className="mt-1 text-xs text-gold underline" onClick={loadPreview} disabled={previewing}>
            تحديث المعاينة
          </button>
        </div>

        <div>
          <div className="muted mb-1 text-xs">ارسم توقيعك</div>
          <canvas
            ref={canvasRef}
            width={600}
            height={200}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerLeave={end}
            className="w-full touch-none rounded-lg border border-[var(--border-strong)] "
            style={{ maxWidth: 600, height: 200 }}
          />
          <button type="button" className="btn-ghost mt-2 text-xs" onClick={resetPad}>
            مسح التوقيع
          </button>
        </div>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
          <span>أقرّ بأنني راجعت المستند ووقّعته بنفسي، وأن التوقيع صادر عن حسابي.</span>
        </label>

        <button type="button" className="btn-gold" disabled={busy || !hasInk || !confirmed || !preview} onClick={sign}>
          {busy ? 'جارٍ تسجيل التوقيع…' : 'توقيع المستند'}
        </button>
      </section>

      {record ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">تم تسجيل التوقيع</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="muted text-xs">مرجع التوقيع</dt>
              <dd dir="ltr" className="break-all font-mono text-xs">{record.id}</dd>
            </div>
            <div>
              <dt className="muted text-xs">وقت التسجيل بالتوقيت العالمي</dt>
              <dd dir="ltr" className="font-mono text-xs">{record.signedAt}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="muted text-xs">بصمة المستند الأصلي</dt>
              <dd dir="ltr" className="break-all font-mono text-xs">{record.documentHash}</dd>
            </div>
            {record.signerName ? (
              <div>
                <dt className="muted text-xs">الموقّع</dt>
                <dd className="text-xs">{record.signerName}</dd>
              </div>
            ) : null}
            <div>
              <dt className="muted text-xs">وضع الختم</dt>
              <dd className="text-xs">{record.stampMode === 'server' ? 'على الخادم' : 'في المتصفح'}</dd>
            </div>
          </dl>

          {appendix ? (
            <div>
              <div className="muted mb-1 text-xs">الملحق اللي هيتضاف على آخر المستند</div>
              <img src={appendix} alt="ملحق التوقيع الإلكتروني" className="w-full max-w-md rounded-lg border border-[var(--border)]" />
            </div>
          ) : null}

          <button type="button" className="btn-gold" disabled={downloading} onClick={download}>
            {downloading ? 'جارٍ تجهيز الملف…' : 'تحميل المستند الموقّع'}
          </button>
        </section>
      ) : null}
    </div>
  );
}
