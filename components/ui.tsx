'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { STATUS_LABEL, STATUS_STYLE } from '@/lib/format';

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={`badge ${STATUS_STYLE[status] ?? 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}>{label ?? STATUS_LABEL[status] ?? status}</span>;
}

export function StatCard({ label, value, hint, href, tone = 'navy' }: { label: string; value: number | string; hint?: string; href?: string; tone?: 'navy' | 'gold' | 'ok' | 'warn' | 'danger' }) {
  const tones: Record<string, string> = { navy: 'text-[var(--text)]', gold: 'text-gold', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger' };
  const inner = (
    <div className="card card-pad h-full transition hover:shadow-md">
      <div className="muted">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tones[tone]}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-[var(--text-subtle)]">{hint}</div> : null}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export function Section({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="card">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <h2 className="h-title">{title}</h2>
        {action}
      </div>
      <div className="card-pad">{children}</div>
    </section>
  );
}

export function Flash({ ok, error }: { ok?: string | null; error?: string | null }) {
  if (!ok && !error) return null;
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${error ? 'border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] text-danger' : 'border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] text-ok'}`}>
      {error ?? ok}
    </div>
  );
}

// الحالة الفارغة: جملة تقول الشاشة بتعمل إيه + خطوة أولى واضحة، من غير صورة كبيرة.
export function Empty({ title, hint, action, children }: { title?: string; hint?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div
      className="flex flex-col items-center gap-1.5 rounded-[var(--radius-lg)] border border-dashed px-5 py-7 text-center"
      style={{ borderColor: 'var(--border-strong)', background: 'var(--surface-sunken)' }}
    >
      {title ? <p className="text-[13.5px] font-bold text-[var(--text)]">{title}</p> : null}
      {hint ? <p className="max-w-[48ch] text-[13px] leading-6 text-[var(--text-muted)]">{hint}</p> : null}
      {children ? <p className="max-w-[48ch] text-[13px] leading-6 text-[var(--text-muted)]">{children}</p> : null}
      {action ? <div className="mt-1.5">{action}</div> : null}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-[var(--text-subtle)]">{hint}</span> : null}
    </label>
  );
}

export function Spinner({ label = 'جارٍ التحميل…' }: { label?: string }) {
  return <div className="px-4 py-10 text-center text-sm" style={{ color: 'var(--muted)' }}>{label}</div>;
}

// انتظار مالوش سقف = شاشة بتستنى للأبد. بعد `afterMs` بنقول للمستخدم إيه اللي
// بيحصل ونديله زرار يعمل حاجة. ده بيحصل فعلًا بعد كل نشر: HTML قديم في الكاش
// بيشاور على chunk اتشال، والصفحة تفضل «جارٍ التحقق من الجلسة…» للأبد.
export function WaitingTooLong({
  what = 'الصفحة مش قادرة تكمّل التحميل',
  afterMs = 8000,
  active = true,
}: {
  what?: string;
  afterMs?: number;
  active?: boolean;
}) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) {
      setLate(false);
      return;
    }
    const t = setTimeout(() => setLate(true), afterMs);
    return () => clearTimeout(t);
  }, [active, afterMs]);
  if (!late) return null;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
      <p className="text-[15px] font-semibold">{what}</p>
      <p className="max-w-sm text-[13px]" style={{ color: 'var(--muted)' }}>
        الملفات اللي الصفحة محتاجاها ماجتش. لو الموقع اتحدّث قريب، الصفحة القديمة المحفوظة عندك بتشاور على ملفات اتشالت — إعادة
        التحميل بتحلّها.
      </p>
      <button type="button" className="hl-btn" style={{ minHeight: 44, padding: '0 20px' }} onClick={() => window.location.reload()}>
        إعادة تحميل الصفحة
      </button>
    </div>
  );
}
