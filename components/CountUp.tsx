'use client';

// عدّاد كروت الأرقام: الرقم بيطلع من قيمته القديمة للجديدة في ٧٠٠ms.
// الحركة بتتحوّل لصفر لما النظام يطلب تقليل الحركة — الرقم بيظهر نهائي على طول.

import { useEffect, useRef, useState } from 'react';

export function CountUp({
  value,
  ms = 700,
  format,
}: {
  value: number;
  ms?: number;
  format?: (n: number) => string;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (!Number.isFinite(value)) {
      setShown(value);
      return;
    }
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(origin + (value - origin) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);

  return <>{format ? format(shown) : shown}</>;
}
