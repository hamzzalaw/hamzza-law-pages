'use client';

// Setting a password from a reset link.
//
// The token arrives in the URL, is used once, and is never stored, printed or
// logged: it is read at mount, copied into memory, and stripped out of the
// address bar immediately so it cannot be seen, re-shared, or left in history.
// The only rules this screen enforces are the two the API cannot: the two
// password fields must match, and the token must exist. Everything else — the
// length rule, an expired link, a used link — is the server's answer, shown
// exactly as the server wrote it.
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorText, setToken } from '@/lib/api';
import { onInvalidName } from '@/lib/required-field';
import { LETTER_FORMS, counted } from '@/lib/ar';

const MIN_LENGTH = 10;
const MAX_LENGTH = 128;

function Inner() {
  const sp = useSearchParams();
  // The token is read straight off `window.location` at mount, not from
  // `useSearchParams`: on a static export that hook fills in after hydration,
  // and the strip below would have already removed the token by then — the
  // page would then claim the link is missing while holding a valid one.
  const [linkToken, setLinkToken] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('token') ?? '';
    const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token') ?? '';
    const found = fromQuery || fromHash;
    if (found) setLinkToken(found);
    if (params.has('token') || window.location.hash) {
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      url.hash = '';
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    }
  }, []);
  const queryToken = linkToken || (sp.get('token') ?? '');

  // The office keeps a reset token as a string in its vault, not as a URL. A
  // page with no token in the link asks for the code instead of dead-ending.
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
    if (password !== confirm) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    try {
      await api('/auth/reset', { body: { token, newPassword: password } });
      // The reset signs out every session on the account, so this browser must
      // not keep a token that no longer means anything.
      setToken(null);
      setDone(true);
      setPassword('');
      setConfirm('');
      setTypedToken('');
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
        <p className="muted mt-1 text-sm">الرابط يعمل مرة واحدة، وصلاحيته ٣٠ دقيقة من وقت طلبه.</p>
      </div>

      <form onSubmit={submit} onInvalid={onInvalidName(setError)} className="card card-pad space-y-3">
        {done ? (
          <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-sm text-ok">
            <p>تم تعيين كلمة المرور، وسُجِّل خروج كل جلسة أخرى على هذا الحساب.</p>
            <p className="mt-1">ادخل بكلمة المرور الجديدة.</p>
            <Link href="/login" className="btn-gold mt-3 block w-full text-center">
              ادخل بحسابك
            </Link>
          </div>
        ) : (
          <>
            {!token ? (
              <div className="rounded-lg border border-[color-mix(in_srgb,var(--warning)_30%,transparent)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-warn">
                <p className="font-semibold">الرابط ناقص</p>
                <p className="mt-1">الرابط اللي وصلت بيه مفيهوش كود. اطلب رابط جديد من شاشة الدخول، أو الصق الكود اللي معاك تحت.</p>
              </div>
            ) : null}
            {error ? (
              <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">
                <p>{error}</p>
                <p className="mt-1">
                  لو الرابط انتهت صلاحيته أو استخدمته قبل كده، اطلب رابط جديد من{' '}
                  <Link href="/login" className="underline">
                    شاشة الدخول
                  </Link>
                  .
                </p>
              </div>
            ) : null}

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
                minLength={MIN_LENGTH}
                maxLength={MAX_LENGTH}
                disabled={done}
              />
              <span className="muted mt-1 block text-xs">من {counted(MIN_LENGTH, LETTER_FORMS)} إلى {counted(MAX_LENGTH, LETTER_FORMS)}.</span>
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
                minLength={MIN_LENGTH}
                maxLength={MAX_LENGTH}
                disabled={done}
              />
            </label>
            <button type="submit" className="btn-gold w-full" disabled={busy || !token}>
              {busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}
            </button>
            <p className="text-center text-xs">
              <Link href="/login" className="text-gold hover:underline">
                رجوع لشاشة الدخول
              </Link>
            </p>
          </>
        )}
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
