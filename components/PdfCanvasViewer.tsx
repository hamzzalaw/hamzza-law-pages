'use client';

// عارض PDF على canvas. الـiframe بيعتمد على عارض المتصفح، واللي مش موجود في كل
// بيئة (وبيطلع زرار «Open» بيفتح تاب جديد). pdf.js بيرسم الصفحات جوّه الدرج،
// والـworker بيتقدّم من نفس أصل الموقع تحت بادئة النشر.
//
// الصفحة بتترسم بعرض الحاوية مش بمقاسها الأصلي، وبتتعاد الرسمة لما الدرج يتغيّر
// مقاسه — وإلا مستند حقيقي يطلع صغير جدًا أو أوسع من الشاشة.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PAGE_FORMS, arNum, counted } from '@/lib/ar';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const MAX_PAGES = 20;

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<any> };

export function PdfCanvasViewer({ blob }: { blob: Blob }) {
  const holder = useRef<HTMLDivElement>(null);
  const docRef = useRef<PdfDoc | null>(null);
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [pages, setPages] = useState(0);

  const paint = useCallback(async () => {
    const doc = docRef.current;
    const host = holder.current;
    if (!doc || !host) return;
    // حد أدنى ٦٤٠ بكسل: الدرج ضيق، ورسم الصفحة بعرضه بيخلي النص العربي صغير
    // ومتعب. الحاوية بتسكرول أفقيًا لو مش كفاية.
    const width = Math.max(640, host.clientWidth);
    host.innerHTML = '';
    const count = Math.min(doc.numPages, MAX_PAGES);
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(3, Math.max(0.3, width / base.width));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = 'mb-3 w-full rounded border border-[var(--border)] bg-white';
      host.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      await page.render({ canvasContext: ctx, viewport } as Parameters<typeof page.render>[0]).promise;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // الـworker بيتقدّم من جذر الموقع تحت بادئة النشر. كان على /pdfjs/ والمجلد
        // فاضي، فالطلب كان بيرجع ٤٠٤ والعارض بيفضل معلّق على التحميل.
        const workerUrl = `${BASE}/pdf.worker.min.mjs`;
        let pdfjs: typeof import('pdfjs-dist');
        try {
          pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        } catch (importErr) {
          setStatus('error');
          setMessage('تعذّر تحميل عارض PDF: ' + (importErr instanceof Error ? importErr.message : String(importErr)));
          return;
        }
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const buf = await blob.arrayBuffer();
        // خرائط الحروف (cmaps) والخطوط القياسية: من غيرها المستند العربي بيترسم
        // ناقص حروف ونقط. الاتنين بيتقدّموا من نفس أصل الموقع تحت بادئة النشر.
        const doc = await pdfjs.getDocument({
          data: new Uint8Array(buf),
          isEvalSupported: false,
          cMapUrl: `${BASE}/pdfjs/cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${BASE}/pdfjs/standard_fonts/`,
        }).promise;
        if (cancelled) return;
        docRef.current = doc as unknown as PdfDoc;
        setPages(doc.numPages);
        await paint();
        if (cancelled) return;
        if (doc.numPages > MAX_PAGES) {
          setMessage(`المعاينة بتعرض أول ${counted(MAX_PAGES, PAGE_FORMS)} من ${arNum(doc.numPages)}. نزّل المستند لو عايز الباقي.`);
        }
        setStatus('done');
      } catch (e) {
        if (cancelled) return;
        setStatus('error');
        setMessage(e instanceof Error ? e.message : 'تعذّرت معاينة الملف.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, paint]);

  // إعادة الرسم لما الدرج يتغيّر مقاسه (تدوير الموبايل، تكبير النافذة).
  useEffect(() => {
    const host = holder.current;
    if (!host || typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver(() => {
      if (!docRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        paint().catch(() => {});
      }, 250);
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [paint]);

  return (
    <div>
      {status === 'loading' ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-4 text-sm text-[var(--text-muted)]">
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" />
          جارٍ تجهيز المعاينة… المستندات الكبيرة بتاخد لحظة.
        </div>
      ) : null}
      {status === 'error' ? (
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">
          {message ?? 'تعذّرت معاينة الملف.'} — استخدم «تحميل» من الجدول.
        </div>
      ) : null}
      {status === 'done' && pages > 0 ? <p className="mb-2 text-[11.5px] text-[var(--text-subtle)]">{counted(pages, PAGE_FORMS)}</p> : null}
      <div ref={holder} className="max-h-[70vh] overflow-y-auto" />
      {message && status === 'done' ? <p className="mt-2 text-[11.5px] text-[var(--text-subtle)]">{message}</p> : null}
    </div>
  );
}
