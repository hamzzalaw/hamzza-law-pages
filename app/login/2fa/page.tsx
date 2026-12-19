'use client';

// خطوة التحقق بخطوتين كمسار مستقل (/login/2fa) — البند A07 بيطلبها كصفحة،
// مش حالة جوه شاشة الدخول. التحدي بيتاخد من جلسة المتصفح اللي شاشة الدخول كتبته،
// والكود بيتحقق من /auth/2fa/verify عن طريق completeTwoFactor.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { errorText } from '@/lib/api';
import { asset } from '@/lib/base';
import { Flash } from '@/components/ui';

export default function TwoFactorLoginPage() {
  const { completeTwoFactor, me, loading } = useAuth();
  const router = useRouter();
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // نفس حماية شاشة الدخول: مفيش submit افتراضي قبل ما الصفحة تجهز.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    try { setChallenge(window.sessionStorage.getItem('hl_2fa_challenge')); } catch {}
  }, []);

  // لو الجلسة اتحسمت ومفيش تحدي، مفيش حاجة تتعمل هنا.
  useEffect(() => {
    if (!loading && me) router.replace('/');
  }, [loading, me, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      await completeTwoFactor(challenge, code.trim());
      try { window.sessionStorage.removeItem('hl_2fa_challenge'); } catch {}
      router.replace('/');
    } catch (err) {
      const msg = errorText(err);
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <img src={asset('/mark.png')} alt="HAMZZA LAW" width={96} height={96} className="mx-auto mb-3 block rounded-full shadow-lg ring-1 ring-white/20" />
          <h1 className="text-xl font-bold">خطوة التحقق</h1>
          <p className="mt-1 text-sm text-white/60">اكتب الكود اللي في تطبيق المصادقة، أو كود استعادة لو مش معاك التطبيق.</p>
        </div>
        <form method="post" onSubmit={onSubmit} className="card card-pad space-y-3">
          <Flash error={error} />
          {challenge ? (
            <>
              <label className="block text-xs font-semibold text-[var(--text-muted)]">
                كود التحقق
                <input value={code} onChange={(e) => setCode(e.target.value)} className="input mt-1" inputMode="text" autoComplete="one-time-code" dir="ltr" required />
              </label>
              <button type="submit" className="btn-gold w-full" disabled={!mounted || busy || code.trim().length === 0}>
                {busy ? 'جارٍ التحقق…' : 'تحقق وادخل'}
              </button>
            </>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">
              مفيش خطوة تحقق مفتوحة في المتصفح ده — ابدأ من شاشة الدخول، والكود هيظهر في نفس الصفحة.
            </p>
          )}
          <Link href="/login" className="btn-ghost w-full">رجوع لشاشة الدخول</Link>
        </form>
      </div>
    </main>
  );
}
