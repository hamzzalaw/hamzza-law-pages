'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiBlob, errorText } from '@/lib/api';
import { buildAppendixCanvas, stampPdf } from '@/lib/signatureAppendix';

// Signing is client-side: the API records the signature (image, document hash and
// the signer taken from the session) and hands back the pinned PDF, the image and
// the hashes; the browser stamps the appendix locally. Server-side stamping is off
// by default, so nothing here may expect a stamped PDF back from the API.
const SIGN_PATH = (documentId: string) => `/documents/${documentId}/sign`;

type SignResult = {
  reference: string;
  signedAt: string;
  documentHash: string;
  signatureImage?: string;
};

export function DocumentSign({ documentId, documentName }: { documentId: string; documentName: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SignResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0B1F3A';
  }, []);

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

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const sign = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) {
      setError('ارسم توقيعك في المربع الأول.');
      return;
    }
    if (!confirmed) {
      setError('لازم تأكّد إنك بتوقّع المستند بنفسك.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const signatureImage = canvas.toDataURL('image/png');
      // The signer is the signed-in account, taken from the session on the server:
      // no name is sent from this screen.
      const res = await api<any>(SIGN_PATH(documentId), { body: { signatureImage } });
      const reference = res?.reference ?? res?.signatureRef ?? res?.signature?.reference ?? res?.id ?? '';
      const signedAt = res?.signedAt ?? res?.signature?.signedAt ?? new Date().toISOString();
      const documentHash = res?.documentHash ?? res?.hash ?? res?.signature?.documentHash ?? '';
      const image = res?.signatureImage ?? signatureImage;
      setResult({ reference: String(reference), signedAt: String(signedAt), documentHash: String(documentHash), signatureImage: image });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }, [confirmed, documentId, hasInk]);

  // The preview is exactly what gets stamped: same canvas, same text.
  useEffect(() => {
    let alive = true;
    if (!result) {
      setPreview(null);
      return;
    }
    buildAppendixCanvas({
      officeName: 'مكتب محمد حمزة مهدي للمحاماة',
      reference: result.reference,
      signedAt: result.signedAt,
      documentHash: result.documentHash,
      signatureDataUrl: result.signatureImage ?? '',
    })
      .then((canvas) => alive && setPreview(canvas.toDataURL('image/png')))
      .catch(() => alive && setPreview(null));
    return () => {
      alive = false;
    };
  }, [result]);

  async function download() {
    if (!result) return;
    setDownloading(true);
    setError(null);
    try {
      const original = await apiBlob(`/documents/${documentId}/file`);
      const appendix = await buildAppendixCanvas({
        officeName: 'مكتب محمد حمزة مهدي للمحاماة',
        reference: result.reference,
        signedAt: result.signedAt,
        documentHash: result.documentHash,
        signatureDataUrl: result.signatureImage ?? '',
      });
      const bytes = await stampPdf(await original.arrayBuffer(), appendix);
      const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = documentName.replace(/\.pdf$/i, '') + '-موقّع.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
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
          التوقيع بيتسجل باسم الحساب اللي داخل دلوقتي، مش باسم مكتوب. المرفق بيتضاف على نسخة من المستند عندك في المتصفح، والخادم بيحفظ مرجع التوقيع والبصمة.
        </p>

        {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}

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
            className="w-full touch-none rounded-lg border border-slate-300 bg-white"
            style={{ maxWidth: 600, height: 200 }}
          />
          <button type="button" className="btn-ghost mt-2 text-xs" onClick={clear}>
            مسح التوقيع
          </button>
        </div>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
          <span>أقرّ بأنني راجعت المستند ووقّعته بنفسي، وأن التوقيع صادر عن حسابي.</span>
        </label>

        <button type="button" className="btn-gold" disabled={busy || !hasInk || !confirmed} onClick={sign}>
          {busy ? 'جارٍ تسجيل التوقيع…' : 'توقيع المستند'}
        </button>
      </section>

      {result ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">تم تسجيل التوقيع</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="muted text-xs">مرجع التوقيع</dt>
              <dd dir="ltr" className="font-mono text-xs">{result.reference || '—'}</dd>
            </div>
            <div>
              <dt className="muted text-xs">وقت التسجيل بالتوقيت العالمي</dt>
              <dd dir="ltr" className="font-mono text-xs">{result.signedAt || '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="muted text-xs">بصمة المستند الأصلي</dt>
              <dd dir="ltr" className="break-all font-mono text-xs">{result.documentHash || '—'}</dd>
            </div>
          </dl>

          {preview ? (
            <div>
              <div className="muted mb-1 text-xs">الملحق اللي هيتضاف على آخر المستند</div>
              <img src={preview} alt="ملحق التوقيع الإلكتروني" className="w-full max-w-md rounded-lg border border-slate-200" />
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
