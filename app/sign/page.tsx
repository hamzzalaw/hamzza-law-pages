'use client';

// صفحة التوقيع الخارجي: الموقّع مالوش حساب هنا. الرابط بيوصله من المكتب، والكود المكتب
// بيسلّمه بنفسه على قناة تانية — الاتنين مطلوبين مع الرقم القومي المسجل.
// الصفحة مش بتقرا أي بيانات عن القضية أو الموكل: اسم المستند ومين المفروض يوقّع وبس.

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { serverMessage } from '@/lib/server-message';

const API = (process.env.NEXT_PUBLIC_API_URL ?? 'https://hamzza-law.info-hamzzalaw.workers.dev/api').replace(/\/$/, '');

const LINK_PROBLEM = 'الرابط غلط أو مقطوع — افتحه من الرسالة الأصلية.';

type Summary = {
  documentTitle: string;
  signerName: string;
  status: string;
  statusLabel: string;
  expiresAt: string;
  attemptsLeft: number;
};

function Inner() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nationalId, setNationalId] = useState('');
  const [code, setCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ signerName: string; signedAt: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoadError('الرابط ناقص — افتحه من الرسالة اللي وصلتك كاملة.');
      return;
    }
    fetch(`${API}/sign-requests/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        // **مفيش رسالة سيرفر خام للعميل.** التوكن المقطوع بيعدّي على بوابة الجلسة ويرجع
        // ٤٠١ برسالة `unauthorized` لاتينية — والموقّع مش محتاج يعرف حاجة عن الجلسات.
        // رسالة الخادم بتتعرض بس لو عربية ومقروءة (`serverMessage`)، وإلا رسالة واحدة واضحة.
        if (!r.ok) throw new Error(serverMessage(body) ?? LINK_PROBLEM);
        setSummary(body as Summary);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [token]);

  const draw = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const x = (e.clientX - rect.left) * (c.width / rect.width);
    const y = (e.clientY - rect.top) * (c.height / rect.height);
    if (!drawing.current) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      drawing.current = true;
    } else {
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111';
    ctx.lineCap = 'round';
    ctx.stroke();
    setHasInk(true);
  }, []);

  function clearInk() {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
    drawing.current = false;
    setHasInk(false);
  }

  async function submit() {
    const c = canvasRef.current;
    if (!c || !hasInk) {
      setError('ارسم توقيعك الأول');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/sign-requests/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nationalId, code, signature: c.toDataURL('image/png'), consent }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(serverMessage(body) ?? 'مش قادر أوقّع الطلب ده — جرّب تاني أو كلّم المكتب.');
      setDone({ signerName: body.signerName, signedAt: body.signedAt });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <div className="card card-pad">
          <h1 className="display text-2xl">رابط التوقيع</h1>
          <p className="mt-3 text-sm text-danger" role="alert">{loadError}</p>
        </div>
      </main>
    );
  }

  if (!summary) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <div className="card card-pad"><p className="muted text-sm">بيتحمّل…</p></div>
      </main>
    );
  }

  if (done) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <div className="card card-pad">
          <h1 className="display text-2xl">تم التوقيع</h1>
          <p className="mt-3 text-sm">
            المستند: <strong>{summary.documentTitle}</strong>
          </p>
          <p className="muted mt-1 text-sm">
            باسم {done.signerName} · {new Date(done.signedAt).toLocaleString('ar-EG')}
          </p>
          <p className="mt-3 text-xs">المكتب هيشوف التوقيع والنسخة المختومة في ملف المستند.</p>
        </div>
      </main>
    );
  }

  const signable = summary.status === 'PENDING';

  return (
    <main className="mx-auto max-w-xl p-6">
      <div className="card card-pad">
        <p className="kicker">توقيع إلكتروني</p>
        <h1 className="display mt-2 text-2xl">{summary.documentTitle}</h1>
        <p className="muted mt-1 text-sm">
          المطلوب منك: <strong>{summary.signerName}</strong> · {summary.statusLabel}
        </p>

        {!signable ? (
          <p className="mt-4 text-sm text-danger" role="alert">
            الطلب ده مش قابل التوقيع دلوقتي ({summary.statusLabel}). كلّم المكتب لو محتاج رابط جديد.
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-3">
              <div>
                <label className="block text-xs font-semibold" htmlFor="nid">الرقم القومي</label>
                <input id="nid" className="input mt-1 w-full" dir="ltr" inputMode="numeric" value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)} placeholder="14 رقم" />
              </div>
              <div>
                <label className="block text-xs font-semibold" htmlFor="otp">كود التحقق (٦ أرقام)</label>
                <input id="otp" className="input mt-1 w-full" dir="ltr" inputMode="numeric" value={code}
                  onChange={(e) => setCode(e.target.value)} placeholder="000000" />
                <p className="muted mt-1 text-xs">
                  الكود سلّمه لك المكتب بنفسه. فاضل {summary.attemptsLeft} محاولات — بعدها الطلب بيتقفل.
                </p>
              </div>
              <div>
                <span className="block text-xs font-semibold">توقيعك</span>
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={200}
                  className="mt-1 w-full touch-none rounded-lg border border-[var(--border)] bg-white"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); draw(e); }}
                  onPointerMove={(e) => { if (drawing.current) draw(e); }}
                  onPointerUp={() => { drawing.current = false; }}
                  onPointerLeave={() => { drawing.current = false; }}
                />
                <button type="button" className="btn-ghost mt-2" onClick={clearInk}>مسح التوقيع</button>
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
                <span>أقرّ بأني راجعت المستند ووقّعته بنفسي، وأن التوقيع صادر عني.</span>
              </label>
            </div>

            {error ? <p className="mt-3 text-sm text-danger" role="alert">{error}</p> : null}

            <button type="button" className="btn btn-gold mt-4 w-full" disabled={busy} onClick={submit}>
              {busy ? 'بيتوقّع…' : 'وقّع المستند'}
            </button>
          </>
        )}
      </div>
    </main>
  );
}

export default function SignPublicPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-xl p-6"><div className="card card-pad">بيتحمّل…</div></main>}>
      <Inner />
    </Suspense>
  );
}
