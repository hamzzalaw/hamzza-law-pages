'use client';

// خلفية شاشة الدخول: طبقات ثابتة (أعمدة، ميزان، شعاع، فينييت) + غبار ذهبي على canvas.
// كل الحركة بتقف مع prefers-reduced-motion، والـcanvas بيتوقف كمان لما التاب يخفى.
import { useEffect, useRef } from 'react';

export function LoginBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduce.matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // narrowing بيتلغي جوه الـclosures، فبنمسك مراجع ثابتة بعد الفحص.
    const cv = canvas;
    const g = ctx;

    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // أجهزة ضعيفة: نص الجزيئات، ومن غير rim light ولا blur (بيتقروا من CSS
    // عبر data-lowend). التقدير من عدد الأنوية والذاكرة المعلنة.
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 2;
    if (lowEnd) document.documentElement.dataset.lowend = '1';

    type P = { x: number; y: number; r: number; a: number; vy: number; sway: number; phase: number };
    let parts: P[] = [];

    function seed() {
      const base = w < 520 ? 28 : 48;
      const count = lowEnd ? Math.round(base / 2) : base;
      parts = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.4 + Math.random(),
        a: 0.15 + Math.random() * 0.35,
        vy: 0.2 + Math.random() * 0.4,
        sway: 4 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
      }));
    }

    function resize() {
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }

    let last = 0;
    function frame(t: number) {
      raf = requestAnimationFrame(frame);
      // سقف ~40 إطار/ثانية: الغبار مش محتاج أكتر، والبطارية أولى.
      if (t - last < 25) return;
      last = t;
      g.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y -= p.vy;
        if (p.y < -4) {
          p.y = h + 4;
          p.x = Math.random() * w;
        }
        const x = p.x + Math.sin((t / 1600) + p.phase) * p.sway;
        g.beginPath();
        g.arc(x, p.y, p.r, 0, Math.PI * 2);
        g.fillStyle = `rgba(245,217,138,${p.a})`;
        g.fill();
      }
    }

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div aria-hidden className="hl-bg">
      {/* أعمدة كلاسيكية على الحافتين */}
      <svg className="hl-bg-cols" viewBox="0 0 120 600" preserveAspectRatio="none" focusable="false">
        <g stroke="currentColor" fill="none" strokeWidth="2">
          <path d="M14 40h24v520H14z" />
          <path d="M18 40v520M34 40v520" />
          <path d="M10 30h32M10 570h32" />
          <path d="M22 52c-3 60-3 120 0 180M30 52c3 60 3 120 0 180" />
          <path d="M22 300c-3 60-3 120 0 180M30 300c3 60 3 120 0 180" />
          <path d="M68 90h30v430H68z" />
          <path d="M74 90v430M92 90v430" />
          <path d="M62 80h42M62 530h42" />
        </g>
      </svg>
      <svg className="hl-bg-cols hl-bg-cols-l" viewBox="0 0 120 600" preserveAspectRatio="none" focusable="false">
        <g stroke="currentColor" fill="none" strokeWidth="2">
          <path d="M14 40h24v520H14z" />
          <path d="M18 40v520M34 40v520" />
          <path d="M10 30h32M10 570h32" />
          <path d="M68 90h30v430H68z" />
          <path d="M74 90v430M92 90v430" />
          <path d="M62 80h42M62 530h42" />
        </g>
      </svg>

      {/* ميزان كبير شبه شفاف */}
      <svg className="hl-bg-scales" viewBox="0 0 200 220" focusable="false">
        <g stroke="currentColor" fill="none" strokeWidth="3" strokeLinecap="round">
          <path d="M100 20v150M60 182h80M100 170l-40 12M100 170l40 12" />
          <path d="M40 46h120" />
          <path d="M40 46l-18 42h36zM160 46l-18 42h36z" />
          <circle cx="100" cy="20" r="7" />
        </g>
      </svg>

      <div className="hl-bg-beam" />
      <canvas ref={canvasRef} className="hl-bg-dust" />
      <div className="hl-bg-vignette" />
    </div>
  );
}
