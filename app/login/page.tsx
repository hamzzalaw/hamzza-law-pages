'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { errorText } from '@/lib/api';
import { asset } from '@/lib/base';
import { SITE } from '@/lib/site';
import { Flash } from '@/components/ui';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(identifier.trim(), password);
      router.replace('/');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <img src={asset('/mark.png')} alt={SITE.name} width={112} height={112} className="mx-auto mb-3 block rounded-full shadow-lg ring-1 ring-white/20" />
          <h1 className="text-2xl font-bold">{SITE.name}</h1>
          <p className="mt-1 text-sm text-white/60">{SITE.tagline}</p>
        </div>
        <form onSubmit={onSubmit} className="card card-pad space-y-4">
          <div>
            <label className="label">اسم المستخدم</label>
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} name="identifier" type="text" required className="input" placeholder="اسم المستخدم" autoComplete="username" />
          </div>
          <div>
            <label className="label">كلمة المرور</label>
            <input value={password} onChange={(e) => setPassword(e.target.value)} name="password" type="password" required className="input" autoComplete="current-password" />
          </div>
          <Flash error={error} />
          <button className="btn-gold w-full" type="submit" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'تسجيل الدخول'}</button>
        </form>
        <p className="mt-4 text-center text-xs text-white/40">الاتصال مشفّر، وكل عملية تُسجَّل في سجل التدقيق.</p>
      </div>
    </main>
  );
}
