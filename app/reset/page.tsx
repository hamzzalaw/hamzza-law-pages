'use client';

// Setting a password from a reset link. The token arrives in the query string,
// is used once and is never stored or logged: it goes into the request body and
// nowhere else. The only rule the screen enforces is the server's own length
// rule; every refusal is shown exactly as the server wrote it.
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorText, setToken } from '@/lib/api';
import { BASE_PATH } from '@/lib/base';

function Inner() {
  const sp = useSearchParams();
  // Minted links carry the token in the hash (`#token=…`), which the server never
  // sees and which stays out of referrers; older links put it in the query
  // string. Both are read, and a page with neither asks for the code instead.
  const hashToken = (() => {
    if (typeof window === 'undefined') return '';
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return '';
    const params = new URLSearchParams(raw);
    return params.get('token') ?? '';
  })();
  const queryToken = sp.get('token') ?? hashToken;
  // The office keeps a reset token as a string in its vault, not as a URL. Asking
  // someone at midnight to paste a code into the address bar is not a flow, so a
  // page without a token in the link asks for it here instead.
  const [typedToken, setTypedToken] = useState('');
  const token = (queryToken || typedToken).trim();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError('الرابط غير صالح أو انتهت صلاحيته');
      return;
    }
    if (password.length < 10 || password.length > 128) {
      setError('كلمة المرور لازم تكون من ١٠ إلى ١٢٨ حرف.');
      return;
    }
    if (password !== confirm) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    try {
      await api('/auth/reset', { body: { token, newPassword: password } });
      // Every other session on the account is signed out, so this browser must
      // not keep a token that no longer means anything.
      setToken(null);
      setDone(true);
      setPassword('');
      setConfirm('');
      setTypedToken('');
      // A full page load, not a client-side route change: the auth provider may
      // still hold the previous user in memory, and a soft push to /login would
      // bounce straight back into the app with no session behind it.
      setTimeout(() => window.location.replace(`${BASE_PATH}/login/`), 2500);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 p-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-[var(--text)]">تعيين كلمة مرور جديدة</h1>
        <p className="muted mt-1 text-sm">
          {queryToken
            ? 'اكتب كلمة المرور الجديدة مرتين. هذا الرابط يعمل مرة واحدة.'
            : 'الصق الكود الموجود معك، واكتب كلمة المرور الجديدة مرتين. الكود يعمل مرة واحدة.'}
        </p>
      </div>

      <form onSubmit={submit} className="card card-pad space-y-3">
        {done ? (
          <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-sm text-ok">
            تم تعيين كلمة المرور. سُجِّل خروج كل جلسة أخرى على هذا الحساب. جارٍ التحويل إلى شاشة الدخول…
          </div>
        ) : null}
        {error ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
        {!queryToken ? (
          <label className="block">
            <span className="label">الكود من الرابط</span>
            <input
              className="input"
              value={typedToken}
              onChange={(e) => setTypedToken(e.target.value)}
              autoComplete="one-time-code"
              dir="ltr"
              placeholder="الصق الكود هنا"
              disabled={done}
            />
            <span className="muted mt-1 block text-xs">هذا الكود يعمل مرة واحدة، ولا يُحفظ ولا يظهر بعد الإرسال.</span>
          </label>
        ) : null}

        <label className="block">
          <span className="label">كلمة المرور الجديدة</span>
          <input
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            dir="ltr"
            required
            minLength={10}
            maxLength={128}
            disabled={done}
          />
        </label>
        <label className="block">
          <span className="label">تأكيد كلمة المرور</span>
          <input
            type="password"
            className="input"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            dir="ltr"
            required
            minLength={10}
            maxLength={128}
            disabled={done}
          />
        </label>
        <button type="submit" className="btn-gold w-full" disabled={busy || done || !token}>
          {busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}
        </button>
        <p className="text-center text-xs">
          <Link href="/login" className="text-gold hover:underline">
            رجوع لشاشة الدخول
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function ResetPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-sm">جارٍ التحميل…</div>}>
      <Inner />
    </Suspense>
  );
}
