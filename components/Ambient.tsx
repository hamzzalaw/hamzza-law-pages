'use client';

import { useEffect, useState } from 'react';

// طبقة الخلفية: تدرّج + جزيئات ذهبية بتطفو + بارالاكس خفيف مع السكرول.
// كلها pointer-events: none، وبتتوقف تمامًا مع prefers-reduced-motion.
const PARTICLES = [
  { left: 6, delay: 0, dur: 26, size: 3 },
  { left: 14, delay: 6, dur: 32, size: 2 },
  { left: 22, delay: 12, dur: 28, size: 4 },
  { left: 31, delay: 3, dur: 34, size: 2 },
  { left: 39, delay: 15, dur: 30, size: 3 },
  { left: 47, delay: 9, dur: 36, size: 2 },
  { left: 56, delay: 18, dur: 27, size: 3 },
  { left: 64, delay: 5, dur: 33, size: 2 },
  { left: 72, delay: 21, dur: 29, size: 4 },
  { left: 81, delay: 11, dur: 35, size: 2 },
  { left: 89, delay: 2, dur: 31, size: 3 },
  { left: 95, delay: 17, dur: 37, size: 2 },
];

export function Ambient() {
  const [shift, setShift] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setShift(Math.min(window.scrollY * 0.06, 40)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="hl-ambient" aria-hidden style={{ transform: `translate3d(0, ${-shift}px, 0)` }}>
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className="hl-ambient-particle"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
          }}
        />
      ))}
    </div>
  );
}
