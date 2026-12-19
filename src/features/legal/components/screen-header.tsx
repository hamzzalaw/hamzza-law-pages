'use client';

import type { ReactNode } from 'react';

// The shared page pattern for these screens: a thin gold eyebrow, the display
// face for the title, one sentence, then exactly one gold action.
export function ScreenHeader({
  eyebrow,
  title,
  hint,
  primary,
  secondary,
}: {
  eyebrow: string;
  title: string;
  hint?: ReactNode;
  primary?: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-[11.5px] font-bold tracking-[.06em]" style={{ color: 'var(--accent-ink)' }}>
          <span className="block h-px w-7" style={{ background: 'var(--accent-ink)' }} />
          {eyebrow}
        </div>
        <h1 className="display mt-2 text-[30px] md:text-[36px]" style={{ color: 'var(--text)' }}>
          {title}
        </h1>
        {hint ? (
          <p className="mt-1.5 max-w-[62ch] text-[13.5px] leading-7" style={{ color: 'var(--text-muted)' }}>
            {hint}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {secondary}
        {primary}
      </div>
    </header>
  );
}

// Arabic counts: 1 يوم, 2 يومين, 3-10 أيام, 11+ يوم.
function dayCount(n: number, prefix: string): string {
  if (n === 1) return `${prefix} يوم`;
  if (n === 2) return `${prefix} يومين`;
  if (n >= 3 && n <= 10) return `${prefix} ${n} أيام`;
  return `${prefix} ${n} يوم`;
}

export function countdownTone(days: number | null | undefined): { tone: 'danger' | 'warning' | 'gold' | 'neutral'; label: string } {
  if (days === null || days === undefined) return { tone: 'neutral', label: 'بدون تاريخ' };
  if (days < 0) return { tone: 'danger', label: dayCount(Math.abs(days), 'فات') };
  if (days === 0) return { tone: 'danger', label: 'النهاردة' };
  if (days <= 7) return { tone: 'warning', label: dayCount(days, 'باقي') };
  if (days <= 30) return { tone: 'gold', label: dayCount(days, 'باقي') };
  return { tone: 'neutral', label: dayCount(days, 'باقي') };
}
