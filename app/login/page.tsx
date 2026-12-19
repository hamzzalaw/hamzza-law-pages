'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { errorText } from '@/lib/api';
import { asset } from '@/lib/base';
import { Flash } from '@/components/ui';

export default function LoginPage() {
  const { login, completeTwoFactor, completeWebAuthn, openAccessError } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The second step: the API answered a challenge instead of a token.
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  // خطوة البصمة: الخادم بيرجّع webauthnRequired مع الـchallenge. لو المستخدم
  // لغى البصمة، بنروح على خطوة الكود بنفس الـchallenge.
  const [webauthn, setWebauthn] = useState<{ challengeId: string; options: any } | null>(null);
  // التبديل لخانة الرمز الاحتياطي — نفس الحقل، والفرق في الشرح.
  const [useRecovery, setUseRecovery] = useState(false);
  // الفورم ميتفعّلش قبل ما الجافاسكريبت يشتغل: submit افتراضي بيحط الباسورد
  // في عنوان الصفحة (?password=...) وده بيتسجل في تاريخ المتصفح وفي لوجات الوسيط.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await login(identifier.trim(), password);
      // البصمة الأول لما الحساب عنده مفتاح مسجل (الخادم بيرجّع الإعدادات جوه webauthn).
      if (res?.webauthnRequired && res.webauthnOptions) {
        setWebauthn({ challengeId: res.webauthnChallengeId ?? '', options: res.webauthnOptions });
        setChallenge(res.challenge ?? null);
        return;
      }
      if (res?.webauthnRequired && !res.webauthnOptions) {
        // webauthnRequired من غير إعدادات: مش بنخترع نداء، وبنقول للمستخدم بصراحة.
        setError('الخادم طلب البصمة من غير إعدادات مفتاح — ادخل بكلمة المرور تاني أو كلّم مدير المكتب.');
        return;
      }
      if (res?.twoFactorRequired) {
        // المسار المخصص لخطوة التحقق بيقرا التحدي من هنا؛ نفس الشاشة موجودة
        // جوه /login كاحتياط لو الجلسة اتمسحت.
        // خطوة الكود بتتعرض في نفس الصفحة. المسار /login/2fa لسه موجود لكنه
        // مش الطريق الأساسي: الراوتر كان بيرجّع لـ/login ويضيّع التحدي.
        try { window.sessionStorage.setItem('hl_2fa_challenge', String(res.challenge ?? '')); } catch {}
        setChallenge(res.challenge ?? '');
        return;
      }
      router.replace('/');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function onWebauthn() {
    if (!webauthn) return;
    setBusy(true);
    setError(null);
    try {
      await completeWebAuthn(webauthn.challengeId, webauthn.options);
      router.replace('/');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function onCode(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      await completeTwoFactor(challenge, code.trim());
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
          <img src={asset('/mark.png')} alt="HAMZZA LAW" width={112} height={112} className="mx-auto mb-3 block rounded-full shadow-lg ring-1 ring-white/20" />
          <h1 className="text-2xl font-bold">HAMZZA LAW</h1>
          <p className="mt-1 text-sm text-white/60">كل قضية في مكانها، وكل موعد تحت السيطرة.</p>
        </div>
        {webauthn ? (
          <div className="card card-pad space-y-4">
            <div className="text-sm font-semibold">الدخول بالبصمة</div>
            <p className="muted text-xs">الحساب ده عليه مفتاح دخول. أكّد ببصمتك أو بوجهك من الجهاز ده.</p>
            <Flash error={error} />
            <button type="button" className="btn-gold w-full" disabled={busy} onClick={onWebauthn}>
              {busy ? 'جارٍ التحقق…' : 'ادخل بالبصمة'}
            </button>
            <button
              type="button"
              className="text-xs text-[var(--text-muted)] underline"
              onClick={() => {
                // البصمة اتلغت: لو فيه 2FA كمان بنكمل بكوده بنفس الـchallenge،
                // ولو مفيش، بنقول للمستخدم إن البديل كلمة المرور — مفيش طريق مسدود.
                setWebauthn(null);
                if (!challenge) setError('البصمة اتلغت. ادخل بكلمة المرور تاني.');
                else setError(null);
              }}
            >
              مش شغالة؟ اكتب كود التحقق
            </button>
          </div>
        ) : challenge ? (
          <form method="post" onInvalid={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.('املأ هذا الحقل بالشكل الصحيح'); }} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} onSubmit={onCode} className="card card-pad space-y-4">
            <div className="text-sm font-semibold">خطوة التحقق</div>
            <p className="muted text-xs">
              الحساب ده عليه تحقق بخطوتين. اكتب الكود اللي في تطبيق المصادقة، أو كود استعادة لو مش معاك التطبيق. الصلاحية خمس دقايق.
            </p>
            <div>
              <label className="label">{useRecovery ? 'رمز احتياطي' : 'كود التحقق'}</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="input"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                autoFocus
              />
            </div>
            <Flash error={error} />
            <button className="btn-gold w-full" type="submit" disabled={!mounted || busy || code.trim().length === 0}>
              {busy ? 'جارٍ التحقق…' : 'تحقق وادخل'}
            </button>
            {/* الرابطان تحت بعض: كانوا على سطر واحد ومتراكبين. */}
            <div className="flex flex-col items-center gap-2 pt-1">
              <button
                type="button"
                className="text-xs text-[var(--text-muted)] underline"
                onClick={() => { setUseRecovery(!useRecovery); setCode(''); setError(null); }}
              >
                {useRecovery ? 'استخدم كود التطبيق' : 'استخدم رمز احتياطي'}
              </button>
              <button
                type="button"
                className="text-xs text-[var(--text-muted)]"
                onClick={() => {
                  setChallenge(null);
                  setCode('');
                  setError(null);
                  setPassword('');
                }}
              >
                رجوع لشاشة الدخول
              </button>
            </div>
          </form>
        ) : (
        <form method="post" onInvalid={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.('املأ هذا الحقل بالشكل الصحيح'); }} onInput={(e) => { const t = e.target as HTMLInputElement; t.setCustomValidity?.(''); }} onSubmit={onSubmit} className="card card-pad space-y-4">
          <div>
            <label className="label">اسم المستخدم</label>
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} name="identifier" type="text" required className="input" placeholder="اسم المستخدم" autoComplete="username" />
          </div>
          <div>
            <label className="label">كلمة المرور</label>
            <input value={password} onChange={(e) => setPassword(e.target.value)} name="password" type="password" required className="input" autoComplete="current-password" />
          </div>
          {/* سبب الرجوع لشاشة الدخول لما الدخول المفتوح يفشل — مش شاشة بيضا. */}
          {openAccessError && !error ? <Flash error={openAccessError} /> : null}
          <Flash error={error} />
          <button className="btn-gold w-full" type="submit" disabled={!mounted || busy}>{busy ? 'جارٍ الدخول…' : mounted ? 'تسجيل الدخول' : 'جارٍ التجهيز…'}</button>
        </form>
        )}
        <p className="mt-4 text-center text-xs text-white/40">الاتصال مشفّر، وكل عملية تُسجَّل في سجل التدقيق.</p>
      </div>
    </main>
  );
}
