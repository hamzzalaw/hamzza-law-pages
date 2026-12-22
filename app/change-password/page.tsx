'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { api, errorText, setToken } from '@/lib/api';

export default function ChangePasswordPage() {
  const { me, refresh, setTheme, theme } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < 10) return setError('كلمة المرور الجديدة لازم تكون 10 حروف على الأقل.');
    if (next !== confirm) return setError('كلمة المرور الجديدة وتأكيدها غير متطابقين.');
    setBusy(true);
    try {
      await api('/auth/change-password', { body: { currentPassword: current, newPassword: next } });
      // The change revokes every session, so the token in hand is dead.
      setToken(null);
      setDone(true);
      await refresh();
      setTimeout(() => router.replace('/login'), 1200);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <div className="mb-6 text-center">
        <h1 className="display text-2xl">تغيير كلمة المرور</h1>
        <p className="muted mt-1 text-sm">
          {me?.mustChangePassword ? 'كلمة المرور الحالية مؤقتة. يجب تغييرها قبل فتح أي شاشة أخرى.' : 'اختار كلمة مرور جديدة لحسابك.'}
        </p>
      </div>

      <form onInvalid={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.('املأ هذا الحقل بالشكل الصحيح'); }} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} onSubmit={submit} className="card card-pad space-y-3">
        {done ? (
          <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">تم تغيير كلمة المرور. سجّل الدخول من جديد.</div>
        ) : null}
        {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}

        <label className="block text-sm">
          <span className="muted">كلمة المرور الحالية</span>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className="input mt-1" required autoComplete="current-password" />
        </label>
        <label className="block text-sm">
          <span className="muted">كلمة المرور الجديدة (10 حروف على الأقل)</span>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} className="input mt-1" required minLength={10} autoComplete="new-password" />
        </label>
        <label className="block text-sm">
          <span className="muted">تأكيد كلمة المرور</span>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input mt-1" required autoComplete="new-password" />
        </label>

        <button type="submit" className="btn-gold w-full" disabled={busy || done}>
          {busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور الجديدة'}
        </button>
        <button
          type="button"
          className="w-full text-xs text-[var(--text-muted)] underline"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          تبديل الوضع {theme === 'dark' ? 'النهاري' : 'الليلي'}
        </button>
      </form>
    </div>
  );
}
