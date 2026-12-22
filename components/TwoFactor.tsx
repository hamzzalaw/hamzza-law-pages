'use client';

// Two-step verification, coded to the contract the Worker owner exercised:
//   GET  /auth/2fa/status  -> {enabled, pending, recoveryCodesRemaining, required}
//   POST /auth/2fa/setup   {password} -> {pending, secret, otpauth, account, issuer}
//   POST /auth/2fa/enable  {code} -> {ok, recoveryCodes[10]}   (أي حقل تاني = 400)
//   POST /auth/2fa/recovery-codes {password} -> {ok, recoveryCodes[10]}
//   POST /auth/2fa/disable {password, code} -> {ok}            (الاتنين مطلوبين)
// تفعيل أو تعطيل التحقق بيقفل كل الجلسات التانية للحساب — الشاشة بتقول ده قبل التنفيذ.
// Setup answers a NEW secret every call, so the screen always uses the most recent
// one and says so: a stale QR is a wrong code, not a broken app.

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api, ApiError, errorText } from '@/lib/api';
import { Spinner } from '@/components/ui';

type Status = { enabled: boolean; pending: boolean; recoveryCodesRemaining: number; required?: boolean };

type Setup = { pending?: boolean; secret: string; otpauth: string; account?: string; issuer?: string };

export function TwoFactor() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  // الأكواد مش بتختفي غير لما المستخدم يقول إنه حفظها — الإغلاق قبل كده تحذير.
  const [codesSaved, setCodesSaved] = useState(false);

  // قفل الصفحة قبل الحفظ = الأكواد تضيع للأبد. المتصفح بيسأل بدل ما يخسرها بصمت.
  useEffect(() => {
    if (!codes || codesSaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [codes, codesSaved]);
  const [copied, setCopied] = useState(false);

  // تجديد الرموز بكلمة المرور (مش بكود من التطبيق).
  const [regenPassword, setRegenPassword] = useState('');
  const [disPassword, setDisPassword] = useState('');
  const [disCode, setDisCode] = useState('');

  // الحالة الحقيقية للتحقق بخطوتين — مصدر واحد للشارة والنص.
  const twoFaOn = status?.enabled === true;

  const load = useCallback(async () => {
    try {
      const res = await api<Status>('/auth/2fa/status');
      setStatus(res);
      setError(null);
    } catch (e) {
      setStatus(null);
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    if (!setup?.otpauth) {
      setQr(null);
      setQrFailed(false);
      return;
    }
    QRCode.toDataURL(setup.otpauth, { margin: 1, width: 220 })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {
        // فشل توليد الرمز مش «مفيش رمز» — الشاشة كانت تفضل فاضية وهو مش عارف ليه.
        if (alive) setQrFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [setup]);

  async function startSetup() {
    setBusy(true);
    setError(null);
    setNotice(null);
    setCodes(null);
    try {
      const res = await api<Setup>('/auth/2fa/setup', { body: { password } });
      setSetup(res);
      setPassword('');
      setNotice('امسح الكود بالمصادقة، وبعدين اكتب الكود اللي هيظهر لتأكيد التشغيل.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setError('التحقق بخطوتين شغّال بالفعل.');
      else if (e instanceof ApiError && e.status === 429) setError('الحساب مقفول مؤقتًا — جرّب بعد شوية.');
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function enable() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ ok: boolean; recoveryCodes: string[] }>('/auth/2fa/enable', { body: { code } });
      setCodes(Array.isArray(res.recoveryCodes) ? res.recoveryCodes : []);
      setCodesSaved(false);
      setSetup(null);
      setCode('');
      setNotice('التحقق بخطوتين اتفعّل. احفظ أكواد الاستعادة دلوقتي — مش هتظهر تاني.');
      // الشارة والنص لازم يقروا نفس الحالة: بعد التفعيل الناجح بنعلّمها مفعّلة
      // فورًا، وبعدها بنقرا من الخادم اللي هو الحكم النهائي.
      setStatus((prev) => ({ ...(prev ?? { pending: false, recoveryCodesRemaining: 0 }), enabled: true, pending: false }));
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setError(errorText(e));
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function regenerate() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ ok: boolean; recoveryCodes: string[] }>('/auth/2fa/recovery-codes', { body: { password: regenPassword } });
      setCodes(Array.isArray(res.recoveryCodes) ? res.recoveryCodes : []);
      setCodesSaved(false);
      setRegenPassword('');
      setNotice('أكواد استعادة جديدة. الأكواد القديمة بقت مش صالحة.');
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api('/auth/2fa/disable', { body: { password: disPassword, code: disCode } });
      setDisPassword('');
      setDisCode('');
      setCodes(null);
      setNotice('التحقق بخطوتين اتوقف. الحساب بقى محمي بكلمة المرور بس.');
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // تنزيل الرموز كملف نصي — بتتكتب في ملف على الجهاز، ومش بتتحفظ في المتصفح.
  function downloadCodes() {
    if (!codes || typeof window === 'undefined') return;
    const text = ['HAMZZA LAW — رموز الاستعادة', 'كل رمز بيتستخدم مرة واحدة.', '', ...codes].join('\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hamzza-law-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyCodes() {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('المتصفح رفض النسخ — انسخهم بإيدك.');
    }
  }

  if (status === null && !error) return <div className="card"><Spinner label="جارٍ قراءة حالة التحقق…" /></div>;

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">الأمان</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">التحقق بخطوتين</h1>
        <p className="muted mt-1">كود من تطبيق المصادقة على موبايلك مع كلمة المرور. من غيره، كلمة المرور لوحدها كفاية لأي حد يعرفها.</p>
      </header>

      {error ? <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}
      {notice ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">{notice}</div> : null}

      <section className="card card-pad space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h-title">الحالة</h2>
          {/* شارة واحدة، ونص واحد، من نفس القيمة: مفيش حالتين متعارضتين على الشاشة. */}
          <span className="badge" data-2fa-state={twoFaOn ? 'on' : status?.pending ? 'pending' : 'off'}
            style={twoFaOn
              ? { background: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' }
              : status?.pending
                ? { background: 'var(--warning-bg)', color: 'var(--warning)', border: '1px solid var(--warning-border)' }
                : { background: 'var(--surface-sunken)', color: 'var(--text-muted)' }}>
            {twoFaOn ? 'مفعّل' : status?.pending ? 'اتبدأ ومش متأكد' : 'مقفول'}
          </span>
        </div>
        <p className="muted text-sm">
          {twoFaOn
            ? `مفعّل — باقي ${status?.recoveryCodesRemaining ?? 0} كود استعادة.`
            : status?.pending
              ? 'فيه إعداد بدأ ومحتاج كود التأكيد. لو مش انت اللي بدأته، ابدأ من جديد بمحاولة تانية — ده بيلغي السر القديم.'
              : 'مقفول. الحساب محمي بكلمة المرور بس.'}
        </p>
        {status?.required ? <p className="text-sm text-[var(--warning-ink)]">المكتب بيطلب التحقق بخطوتين على الحساب ده.</p> : null}
      </section>

      {codes ? (
        <section className="card card-pad space-y-3 border border-[color-mix(in_srgb,var(--brand-gold)_40%,transparent)]">
          <h2 className="h-title">أكواد الاستعادة</h2>
          <p className="text-sm text-danger">احفظ الأكواد دي. لو ضاع موبايلك، دي الطريقة الوحيدة، أو مدير المكتب يعيد التعيين.</p>
          <p className="text-xs text-[var(--text-subtle)]">دي آخر مرة هتظهر. كل كود بيشتغل مرة واحدة.</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" dir="ltr">
            {codes.map((c) => (
              <li key={c} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm">
                {c}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-ghost" onClick={copyCodes}>
              {copied ? 'اتنسخوا' : 'انسخ الأكواد'}
            </button>
            <button type="button" className="btn-ghost" onClick={downloadCodes}>
              نزّلهم كملف
            </button>
            <button
              type="button"
              className={codesSaved ? 'btn-ghost' : 'btn-gold'}
              onClick={() => {
                if (!codesSaved) {
                  setCodesSaved(true);
                  return;
                }
                setCodes(null);
              }}
            >
              {codesSaved ? 'إخفاء الأكواد' : 'حفظتهم'}
            </button>
          </div>
          {!codesSaved ? (
            <p className="text-xs text-danger">مش هتختفي الأكواد غير لما تدوس «حفظتهم» — لو قفلت الصفحة دلوقتي هتضيع.</p>
          ) : null}
          <p className="text-xs text-danger">
            لو ضيّعت الرموز ونسيت كلمة المرور، مفيش دخول — إلا إن مدير المكتب يعيد التعيين.
          </p>
        </section>
      ) : null}

      {!status?.enabled ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">التشغيل</h2>
          {!setup ? (
            <>
              <label className="block text-sm">
                <span className="muted">كلمة المرور</span>
                <input type="password" className="input mt-1" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </label>
              <button type="button" className="btn-gold" disabled={busy || password.length === 0} onClick={startSetup}>
                {busy ? '…' : 'ابدأ الإعداد'}
              </button>
            </>
          ) : (
            <>
              <p className="text-sm">امسح الكود بتطبيق المصادقة (Google Authenticator أو أي تطبيق TOTP)، وبعدين اكتب الكود اللي هيظهر.</p>
              <div className="flex flex-wrap items-center gap-4">
                {qr ? (
                  <img src={qr} alt="كود QR للتحقق بخطوتين" width={220} height={220} className="rounded-lg border border-[var(--border)]  p-2" />
                ) : qrFailed ? (
                  <p className="text-sm text-[var(--danger)]">
                    تعذّر تجهيز كود QR — استخدم المفتاح اليدوي اللي تحت، أو أعد المحاولة.
                  </p>
                ) : (
                  <Spinner label="جارٍ تجهيز الكود…" />
                )}
                <div className="text-sm">
                  <div className="muted text-xs">لو مش عارف تمسح الكود، اكتب السر ده في التطبيق:</div>
                  <div className="mt-1 rounded bg-[color-mix(in_srgb,var(--brand-navy)_5%,transparent)] px-2 py-1 font-mono text-sm" dir="ltr">{setup.secret}</div>
                  {setup.account ? <div className="muted mt-2 text-xs" dir="ltr">{setup.account}{setup.issuer ? ` — ${setup.issuer}` : ''}</div> : null}
                </div>
              </div>
              <p className="muted text-xs">لو بدأت الإعداد تاني، السر اللي هنا بيتلغي — استخدم آخر سر ظهر.</p>
              <label className="block text-sm">
                <span className="muted">كود التأكيد</span>
                <input className="input mt-1" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" dir="ltr" />
              </label>
              <p className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--warning-border, var(--border))', background: 'var(--warning-bg, var(--surface-sunken))', color: 'var(--warning, var(--text))' }}>
                تفعيل التحقق بخطوتين بيقفل كل الجلسات التانية على حسابك. هتفضل داخلة من الجهاز ده بس.
              </p>
              <button type="button" className="btn-gold" disabled={busy || code.trim().length === 0} onClick={enable}>
                {busy ? '…' : 'فعّل التحقق بخطوتين'}
              </button>
            </>
          )}
        </section>
      ) : (
        <>
          <section className="card card-pad space-y-3">
            <h2 className="h-title">أكواد استعادة جديدة</h2>
            <p className="muted text-sm">بيحتاج كلمة المرور. الأكواد القديمة كلها بتبقى مش صالحة بعد التجديد.</p>
            <label className="block text-sm">
              <span className="muted">كلمة المرور</span>
              <input type="password" className="input mt-1" value={regenPassword} onChange={(e) => setRegenPassword(e.target.value)} autoComplete="current-password" />
            </label>
            <button type="button" className="btn-ghost" disabled={busy || regenPassword.length === 0} onClick={regenerate}>
              {busy ? '…' : 'جدّد الأكواد'}
            </button>
          </section>

          <section className="card card-pad space-y-3">
            <h2 className="h-title">إيقاف التحقق بخطوتين</h2>
            <p className="muted text-sm">الإيقاف بيحتاج كلمة المرور وكود من التطبيق مع بعض، عشان حد واقف على الجهاز لوحده ما يقدرش يقفله.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="muted">كلمة المرور</span>
                <input type="password" className="input mt-1" value={disPassword} onChange={(e) => setDisPassword(e.target.value)} autoComplete="current-password" />
              </label>
              <label className="block text-sm">
                <span className="muted">كود من التطبيق</span>
                <input className="input mt-1" value={disCode} onChange={(e) => setDisCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" dir="ltr" />
              </label>
            </div>
            <p className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              إيقاف التحقق بخطوتين بيقفل كل الجلسات التانية على حسابك، والحساب بيرجع محمي بكلمة المرور بس.
            </p>
            <button type="button" className="btn-err" disabled={busy || !disPassword || !disCode} onClick={disable}>
              {busy ? '…' : 'أوقف التحقق بخطوتين'}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
