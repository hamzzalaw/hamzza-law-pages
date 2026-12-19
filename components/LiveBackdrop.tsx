'use client';

// خلفية حية: جزيئات ذهبية بطيئة، بارالاكس على مؤشر الماوس/الميل،
// وبتقف خالص لما التاب يختفي أو لما النظام يطلب تقليل الحركة.
//
// قاعدة الاتنين اللي مش قابلة للنقاش:
// ١) الجزيئات مش بتتحط فوق نص ولا زرار — الطبقة `pointer-events: none` و`z-index` تحت المحتوى،
//    وكثافتها منخفضة عند أطراف الشاشة.
// ٢) أي حركة ليها `prefers-reduced-motion` بتوقفها.

import { useEffect, useRef } from 'react';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  phase: number;
};

const COUNT_MIN = 20;
const COUNT_MAX = 40;
const SPEED_MIN = 0.2; // px/s
const SPEED_MAX = 0.6;

export function LiveBackdrop({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: Particle[] = [];
    let raf = 0;
    let last = 0;
    // البارالاكس: الإزاحة الحالية والهدف. بتتحرك بلطف مش بتقفز مع الماوس.
    let offX = 0;
    let offY = 0;
    let targetX = 0;
    let targetY = 0;

    const rnd = (min: number, max: number) => min + Math.random() * (max - min);

    function build() {
      const area = width * height;
      const count = Math.max(COUNT_MIN, Math.min(COUNT_MAX, Math.round(area / 42000)));
      particles = Array.from({ length: count }, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = rnd(SPEED_MIN, SPEED_MAX);
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: rnd(0.7, 2.1),
          a: rnd(0.15, 0.5),
          phase: Math.random() * Math.PI * 2,
        };
      });
    }

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      draw(0, true);
    }

    function draw(dt: number, still = false) {
      ctx!.clearRect(0, 0, width, height);
      offX += (targetX - offX) * 0.06;
      offY += (targetY - offY) * 0.06;

      for (const p of particles) {
        if (!still) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.phase += dt * 0.6;
          if (p.x < -8) p.x = width + 8;
          if (p.x > width + 8) p.x = -8;
          if (p.y < -8) p.y = height + 8;
          if (p.y > height + 8) p.y = -8;
        }
        // لمعان خفيف: الشفافية بتتنفّس حوالين قيمتها الأصلية.
        const alpha = p.a * (0.78 + 0.22 * Math.sin(p.phase));
        ctx!.beginPath();
        ctx!.arc(p.x + offX, p.y + offY, p.r, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(217,183,102,${alpha.toFixed(3)})`;
        ctx!.fill();
      }
    }

    function frame(now: number) {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      draw(dt);
      raf = window.requestAnimationFrame(frame);
    }

    function start() {
      if (raf || reduced.matches) return;
      last = 0;
      raf = window.requestAnimationFrame(frame);
    }

    function stop() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    }

    function onVisibility() {
      if (document.hidden) stop();
      else start();
    }

    function onPointer(e: PointerEvent) {
      // ±14px بس: بارالاكس محسوس من غير ما يشدّ العين.
      targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * -28;
      targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * -18;
    }

    function onMotionChange() {
      stop();
      if (reduced.matches) {
        targetX = 0;
        targetY = 0;
        draw(0, true);
      } else start();
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    if (reduced.matches) draw(0, true);
    else start();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onPointer, { passive: true });
    reduced.addEventListener('change', onMotionChange);

    return () => {
      stop();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointer);
      reduced.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={className}
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0 }}
    >
      {/* عمودين خفيفين على الجنبين */}
      <div
        style={{
          position: 'absolute',
          insetBlock: 0,
          insetInlineStart: 18,
          width: 1,
          background: 'linear-gradient(180deg, rgba(217,183,102,0) 0%, rgba(217,183,102,0.16) 22%, rgba(217,183,102,0.16) 78%, rgba(217,183,102,0) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          insetBlock: 0,
          insetInlineEnd: 18,
          width: 1,
          background: 'linear-gradient(180deg, rgba(217,183,102,0) 0%, rgba(217,183,102,0.16) 22%, rgba(217,183,102,0.16) 78%, rgba(217,183,102,0) 100%)',
        }}
      />
      {/* ميزان شبح ٤٪ */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0.04,
        }}
      >
        <svg width="62%" height="62%" viewBox="0 0 24 24" fill="none" stroke="#D9B766" strokeWidth="0.5" strokeLinecap="round">
          <path d="M12 3v18M7 21h10M4 8h16M4 8l-2.4 5.2a3.2 3.2 0 0 0 4.8 0Z" />
          <path d="M20 8l2.4 5.2a3.2 3.2 0 0 1-4.8 0Z" />
        </svg>
      </div>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}
