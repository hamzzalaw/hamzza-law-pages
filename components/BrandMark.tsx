'use client';

import { asset } from '@/lib/base';

// ختم المكتب: الصورة الأصلية زي ما هي، وحواليها حلقة ذهبية بتلف مرة واحدة
// وتستقر — حركة واحدة عند الظهور، مش حركة مستمرة بتشتت العين.
export function BrandMark({
  src = '/mark.png',
  size = 46,
  ring = true,
  alt = 'HAMZZA LAW',
}: {
  src?: string;
  size?: number;
  ring?: boolean;
  alt?: string;
}) {
  return (
    <span className="hl-mark" style={{ width: size, height: size }}>
      <img src={asset(src)} alt={alt} width={size} height={size} className="hl-mark-img" />
      {ring ? (
        <svg className="hl-mark-ring" viewBox="0 0 100 100" aria-hidden focusable="false">
          <defs>
            <linearGradient id="hlRingGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F5D98A" />
              <stop offset="55%" stopColor="#D4AF37" />
              <stop offset="100%" stopColor="#8C6B1F" />
            </linearGradient>
          </defs>
          <circle className="hl-mark-arc" cx="50" cy="50" r="46" stroke="url(#hlRingGrad)" />
        </svg>
      ) : null}
    </span>
  );
}
