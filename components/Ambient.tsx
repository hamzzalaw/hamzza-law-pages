'use client';

import { LiveBackdrop } from '@/components/LiveBackdrop';

// خلفية الشل: تدرّج ثابت + طبقة الجزيئات الحية.
// الطبقة تحت المحتوى (`z-index: -1` و`pointer-events: none`)، فمفيش جزيء بيقعد فوق نص أو زرار.
export function Ambient() {
  return (
    <div className="hl-ambient" aria-hidden>
      <LiveBackdrop />
    </div>
  );
}
