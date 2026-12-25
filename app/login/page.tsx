'use client';

// شاشة الدخول — الشكل اللي صلاح بعته: كحلي غامق بتدرّج، إطار دهبي رفيع،
// اللوجو الدهبي في النص، حقول بحواف دهبية، وزرار «دخول» دهبي متدرّج.
// المنطق زي ما هو: دخول عادي، بصمة، ثم كود 2FA جوّه نفس الصفحة.

import { LoginBackdrop } from '@/components/LoginBackdrop';
import { useEffect, useState } from 'react';
import { takeReturnPath } from '@/lib/session-draft';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { api, errorText } from '@/lib/api';
import { asset } from '@/lib/base';

const GOLD = '#D9B766';
const _GOLD_SOFT = 'rgba(217,183,102,0.55)';
const GOLD_LINE = 'rgba(217,183,102,0.35)';

const inputStyle: React.CSSProperties = {
  width: '100%',
  height: 56,
  background: 'rgba(5,8,16,0.72)',
  border: '1px solid rgba(212,175,55,0.28)',
  borderRadius: 16,
  padding: '22px 46px 8px 16px',
  color: 'var(--ink)',
  // 16px بيمنع تكبير iOS التلقائي عند الكتابة.
  fontSize: 16,
  outline: 'none',
  textAlign: 'right',
  boxShadow: '0 1px 0 rgba(255,255,255,0.03) inset, 0 6px 18px rgba(0,0,0,0.35)',
};

const goldButton: React.CSSProperties = {
  width: '100%',
  height: 56,
  background: 'linear-gradient(180deg,#F5D98A 0%,#D4AF37 55%,#B8902F 100%)',
  // لون خلفية صريح *بعد* التدرّج: الـ`background` المختصر بيرجّع `background-color`
  // لشفاف، وأدوات قياس التباين بتقرا الخاصية دي فبتقيس النص على خلفية الصفحة الغامقة.
  // الصورة (التدرّج) بتترسم فوق اللون، فالشكل ما بيتغيّرش.
  backgroundColor: '#D4AF37',
  color: '#1A1204',
  border: '1px solid rgba(246,222,160,0.75)',
  borderRadius: 16,
  fontWeight: 800,
  fontSize: 18,
  letterSpacing: 0.6,
  boxShadow: '0 10px 26px rgba(217,183,102,0.22), 0 1px 0 rgba(255,255,255,0.45) inset',
  cursor: 'pointer',
};

function Ornament({ tone = 'rgba(217,183,102,0.55)' }: { tone?: string }) {
  return (
    <div aria-hidden style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <span style={{ display: 'block', width: 54, height: 1, background: `linear-gradient(90deg, rgba(217,183,102,0) 0%, ${tone} 100%)` }} />
      <span style={{ display: 'block', width: 6, height: 6, transform: 'rotate(45deg)', border: `1px solid ${tone}` }} />
      <span style={{ display: 'block', width: 54, height: 1, background: `linear-gradient(270deg, rgba(217,183,102,0) 0%, ${tone} 100%)` }} />
    </div>
  );
}

export default function LoginPage() {
  const { login, completeTwoFactor, completeWebAuthn, openAccessError } = useAuth();
  useEffect(() => {
    try {
      if (sessionStorage.getItem('hl_session_expired') === '1') setExpired(true);
    } catch {}
  }, []);
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [webauthn, setWebauthn] = useState<{ challengeId: string; options: any } | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [caps, setCaps] = useState(false);
  const [showPw, setShowPw] = useState(false);
  // «انتهت الجلسة» بتظهر **لما تحصل** بس (علم من lib/api.ts على ٤٠١)، مش سطر ثابت
  // في الشاشة — السطر الثابت محدش بيقراه.
  const [expired, setExpired] = useState(false);
  // رمز المكتب: اختياري. مالك المنصة بيدخل من غيره، وموظف المكتب بياخده من مدير مكتبه.
  const [officeCode, setOfficeCode] = useState('');
  const [codeTip, setCodeTip] = useState(false);
  // إعادة التعيين بالايميل: الراوت موجود على الخادم بس مش متظبط في المكتب (بيرجّع 503)،
  // فالرسالة بتيجي من رد الخادم نفسه — مفيش وعد بإيميل مش جاي.
  const [resetNote, setResetNote] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [ok, setOk] = useState(false);
  // الفورم ميتفعّلش قبل ما الجافاسكريبت يشتغل: submit افتراضي بيحط الباسورد
  // في عنوان الصفحة (?password=...) وده بيتسجل في تاريخ المتصفح وفي لوجات الوسيط.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // زائر رجع في نفس الجلسة: مقدمة قصيرة 600ms بدل 1.8s.
  const [quick] = useState(() => {
    try {
      const seen = window.sessionStorage.getItem('hl_seen');
      window.sessionStorage.setItem('hl_seen', '1');
      return Boolean(seen);
    } catch {
      return false;
    }
  });
  // «تذكرني» هنا معناها تذكّر **اسم المستخدم** على الجهاز ده — مفيش تمديد لجلسة
  // httpOnly لأن التوكن لسه في localStorage والـAPI على دومين تاني. الواجهة مش
  // هتوعد بحاجة السيرفر مش بيعملها.
  const [remember, setRemember] = useState(false);
  // القفل: بنعدّ المحاولات هنا للعرض، و**المدة بتيجي من الخادم** (`retryAfter*`)
  // مش من عدّاد من عندنا — عداد من غير مصدر = وقت وهمي.
  const [failCount, setFailCount] = useState(0);
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!lockUntil) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [lockUntil]);
  const lockedMs = lockUntil ? Math.max(0, lockUntil - now) : 0;
  const locked = lockedMs > 0;
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hl_user');
      if (saved) {
        setIdentifier(saved);
        setRemember(true);
      }
    } catch {}
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim() && !password) { setError('اكتب اسم المستخدم وكلمة المرور.'); return; }
    if (!identifier.trim()) { setError('اكتب اسم المستخدم.'); return; }
    if (!password) { setError('اكتب كلمة المرور.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await login(identifier.trim(), password, officeCode);
      if (res?.webauthnRequired && res.webauthnOptions) {
        setWebauthn({ challengeId: res.webauthnChallengeId ?? '', options: res.webauthnOptions });
        setChallenge(res.challenge ?? null);
        return;
      }
      if (res?.webauthnRequired && !res.webauthnOptions) {
        setError('الخادم طلب البصمة من غير إعدادات مفتاح — ادخل بكلمة المرور تاني أو كلّم مدير المكتب.');
        return;
      }
      if (res?.twoFactorRequired) {
        try { window.sessionStorage.setItem('hl_2fa_challenge', String(res.challenge ?? '')); } catch {}
        setChallenge(res.challenge ?? '');
        return;
      }
      try {
        if (remember) window.localStorage.setItem('hl_user', identifier.trim());
        else window.localStorage.removeItem('hl_user');
      } catch {}
      setOk(true);
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(15);
      window.setTimeout(() => router.replace(takeReturnPath() ?? '/'), 700);
    } catch (err) {
      setError(errorText(err));
      setFailCount((n) => n + 1);
      // لو الخادم قال إن الحساب مقفول وحدد مدة، بنعرض عدّاد بالمدة دي بالظبط.
      const body = (err as { body?: { retryAfterMinutes?: number; retryAfterSeconds?: number } })?.body;
      const secs = body?.retryAfterSeconds ?? (body?.retryAfterMinutes ? body.retryAfterMinutes * 60 : null);
      if (secs && secs > 0) setLockUntil(Date.now() + secs * 1000);
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([20, 40, 20]);
    } finally {
      setBusy(false);
    }
  }

  async function sendReset() {
    setResetNote(null);
    if (!identifier.trim()) {
      setResetNote('اكتب اسم المستخدم الأول، وبعدها اطلب إعادة التعيين.');
      return;
    }
    setResetBusy(true);
    try {
      await api('/auth/forgot', { method: 'POST', body: { identifier: identifier.trim() } });
      setResetNote('لو الحساب موجود، هيوصلك على إيميل المكتب رابط لإعادة التعيين.');
    } catch (err) {
      setResetNote(errorText(err));
    } finally {
      setResetBusy(false);
    }
  }

  async function onCode(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    if (!code.trim()) { setError('اكتب كود التحقق.'); return; }
    setBusy(true);
    setError(null);
    try {
      await completeTwoFactor(challenge, code.trim());
      setOk(true);
      window.setTimeout(() => router.replace(takeReturnPath() ?? '/'), 700);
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
      router.replace(takeReturnPath() ?? '/');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const errBox = error ? (
    <div className="hl-err" style={{ border: '1px solid rgba(220,110,110,0.45)', background: 'rgba(120,30,30,0.35)', color: '#F3B8B8', borderRadius: 8, padding: '9px 12px', fontSize: 13 }}>
      {error}
    </div>
  ) : null;

  return (
    <main dir="rtl" className={quick ? 'hl-quick' : undefined} style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '28px 16px', overflow: 'hidden', background: 'linear-gradient(180deg, #05070D 0%, #0B1020 100%)' }}>
      <style>{`
        main input::placeholder { color: rgba(240,232,214,0.62); }
        main input { caret-color: #E4C983; transition: border-color .25s ease, box-shadow .25s ease; }
        main input:focus { border-color: rgba(217,183,102,0.85) !important; box-shadow: 0 0 0 3px rgba(217,183,102,0.12) !important; }
        /* توكنز الشاشة (مصدر واحد) — المواصفة بتستبدل توكنز البريف هنا بس. */
        main {
          --bg-0: #05070d; --bg-1: #0b1020; --card: rgba(15,22,41,.72);
          --gold-100: #f5d98a; --gold-300: #d4af37; --gold-600: #8a6a1e;
          --ink: #ede6d3; --ink-muted: #a8955f; --line: rgba(212,175,55,.22);
          --danger: #e5584f; --success: #2fbf8a;
        }
        .hl-bg { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
        .hl-bg-cols { position: absolute; top: 0; bottom: 0; right: 0; width: 120px; color: var(--gold-300); opacity: .06; filter: blur(2px); }
        .hl-bg-cols-l { right: auto; left: 0; }
        .hl-bg-scales { position: absolute; top: 50%; left: 50%; width: min(64vw, 520px); transform: translate(-50%, -50%); color: var(--gold-300); opacity: .05; }
        .hl-bg-beam { position: absolute; top: -12%; left: 50%; width: min(72vw, 720px); height: 72vh; transform: translateX(-50%); background: radial-gradient(50% 50% at 50% 0%, rgba(212,175,55,.10) 0%, rgba(212,175,55,0) 70%); filter: blur(8px); }
        .hl-bg-dust { position: absolute; inset: 0; width: 100%; height: 100%; }
        .hl-bg-vignette { position: absolute; inset: 0; background: radial-gradient(120% 90% at 50% 40%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%); }
        .hl-seal { position: relative; width: clamp(190px, 53vw, 320px); aspect-ratio: 1 / 1; border-radius: 50%; overflow: hidden; display: block; }
        /* الظل على الحاوية مش على الـimg: فلتر drop-shadow على صورة مصغّرة (512→138px)
           كان بيخلي كروم ميرسمهاش خالص على المقاسات الكبيرة (اتأكد بالفحص البصري). */
        .hl-seal {
          filter: drop-shadow(0 8px 18px rgba(0,0,0,.5));
          /* شبكة أمان: حلقة دهبية مرسومة بـCSS تبان لو الصورة اتأخر رسمها */
          box-shadow: inset 0 0 0 1px rgba(198,161,91,.55), inset 0 0 24px rgba(198,161,91,.16);
        }
        /* المصدر الجديد فيه هامش أسود ~4% حوالين الختم، فالـscale بيرجّعه ملزوق بالحلقة
           زي الملف القديم بالظبط (نسبة الحبر 0.960 × 1.042 = 1.000). */
        .hl-seal-img { width: 100%; height: 100%; display: block; object-fit: contain; transform: scale(1.042); }
        .hl-rim { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, rgba(255,240,200,0) 0deg, rgba(255,240,200,.9) 40deg, rgba(255,240,200,0) 90deg); -webkit-mask: radial-gradient(closest-side, transparent 86%, #000 88%, #000 98%, transparent 100%); mask: radial-gradient(closest-side, transparent 86%, #000 88%, #000 98%, transparent 100%); mix-blend-mode: screen; animation: hlRim 8s linear infinite; }
        @keyframes hlRim { to { transform: rotate(360deg); } }
        /* الشاشات القصيرة: ضغط المسافات عشان الكارت كله يدخل من غير scrollbar (360×640+) */
        @media (max-height: 820px) {
          .hl-seal { width: clamp(120px, 20vh, 172px); }
          .hl-card { padding: 22px 20px 20px !important; }
          .hl-tag { margin: 10px 0 6px !important; font-size: 14px !important; }
          .hl-orn { margin-bottom: 12px !important; }
          .hl-form { gap: 9px !important; }
        }
        /* ارتفاع ديناميكي (شريط عنوان الموبايل) + احترام الحواف الآمنة */
        @supports (min-height: 100dvh) { main { min-height: 100dvh !important; } }
        @media (max-width: 520px) {
          main {
            padding-left: max(14px, env(safe-area-inset-left)) !important;
            padding-right: max(14px, env(safe-area-inset-right)) !important;
            padding-bottom: max(12px, env(safe-area-inset-bottom)) !important;
          }
        }
        .hl-card { forced-color-adjust: none; }
        html[data-lowend='1'] .hl-card { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
        html[data-lowend='1'] .hl-rim { display: none !important; }
        html[data-lowend='1'] .hl-bg-beam { filter: none !important; }
        @media (max-height: 700px) {
          main { padding: 8px 14px !important; }
          .hl-seal { width: clamp(96px, 30vw, 130px); }
          .hl-card { padding: 12px 16px 12px !important; border-radius: 24px !important; }
          .hl-tag { margin: 6px 0 4px !important; font-size: 12.5px !important; }
          .hl-orn { display: none !important; }
          .hl-form { gap: 7px !important; }
          main input { height: 50px !important; }
          .hl-remember { margin-top: 0 !important; }
        }
        @media (max-height: 720px) { .hl-seal { width: clamp(130px, 38vw, 210px); } }
        @media (max-height: 600px) { .hl-seal { width: clamp(110px, 30vw, 160px); } }
        @media (max-height: 480px) {
          main { padding: 4px 10px !important; }
          .hl-card { padding: 6px 12px 10px !important; border-radius: 20px !important; }
          .hl-tag, .hl-foot { display: none !important; }
          .hl-seal { width: 60px !important; }
          main input { height: 44px !important; }
          .hl-form { gap: 3px !important; }
          .hl-logo { margin-top: -4px !important; }
          .hl-remember label { min-height: 40px !important; }
          main button[type='submit'] { height: 48px !important; min-height: 48px !important; }
        }
        .hl-halo { position: absolute; top: -8%; left: 50%; width: 78%; aspect-ratio: 1; transform: translateX(-50%); border-radius: 50%; background: radial-gradient(circle, rgba(212,175,55,.35) 0%, rgba(212,175,55,0) 70%); filter: blur(28px); pointer-events: none; animation: hlHalo 6s ease-in-out infinite; }
        @keyframes hlHalo { 0%, 100% { opacity: .6; transform: translateX(-50%) scale(1); } 50% { opacity: .9; transform: translateX(-50%) scale(1.08); } }
        .hl-remember { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 2px 2px 0; }
        .hl-remember label { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; color: var(--ink-muted); font-size: 13px; cursor: pointer; }
        .hl-remember input { width: 20px; height: 20px; accent-color: var(--gold-300); }

        @keyframes hlRise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @keyframes hlSweep { 0% { background-position: 190% 0; } 55%, 100% { background-position: -90% 0; } }
        @keyframes hlGlow { 0%, 100% { box-shadow: 0 10px 26px rgba(217,183,102,0.20), 0 1px 0 rgba(255,255,255,0.45) inset; } 50% { box-shadow: 0 12px 32px rgba(217,183,102,0.34), 0 1px 0 rgba(255,255,255,0.45) inset; } }
        @keyframes hlBreath { 0% { opacity: .75; transform: translateY(0); } 100% { opacity: 1; transform: translateY(-1.5%); } }
        @keyframes hlErr { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
        @keyframes hlShake { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(3px); } 40% { transform: translateX(-3px); } 60% { transform: translateX(2px); } 80% { transform: translateX(-2px); } }

        .hl-card { animation: hlRise .58s cubic-bezier(.2,.7,.2,1) both; }
        .hl-logo { animation: hlRise .5s cubic-bezier(.2,.7,.2,1) both; }
        .hl-form { animation: hlRise .5s cubic-bezier(.2,.7,.2,1) .14s both; }
        .hl-foot { animation: hlRise .5s cubic-bezier(.2,.7,.2,1) .26s both; }
        .hl-err { animation: hlErr .26s ease both; }
        .hl-shake { animation: hlShake .34s ease both; }
        .hl-glow { animation: hlGlow 4.2s ease-in-out infinite; transition: transform .12s ease, box-shadow .25s ease; }
        .hl-glow:hover { box-shadow: 0 14px 34px rgba(217,183,102,0.42), 0 1px 0 rgba(255,255,255,0.45) inset; }
        .hl-glow:active { transform: scale(0.985); }
        .hl-shimmer {
          position: absolute; inset: 0; border-radius: 50%;
          background-image: linear-gradient(115deg, rgba(255,246,214,0) 40%, rgba(255,246,214,0.65) 50%, rgba(255,246,214,0) 60%);
          background-size: 260% 100%; background-repeat: no-repeat;
          mix-blend-mode: soft-light; pointer-events: none;
          animation: hlSweep 6s ease-in-out infinite;
        }
        .hl-breathe { animation: hlBreath 26s ease-in-out infinite alternate; }

        .hl-field { position: relative; }
        .hl-field input { height: 58px; padding: 24px 46px 8px 16px; }
        .hl-label { position: absolute; right: 46px; top: 50%; transform: translateY(-50%); color: rgba(237,230,211,0.55); font-size: 14.5px; pointer-events: none; transition: top .18s ease, font-size .18s ease, color .18s ease, transform .18s ease; }
        .hl-field input:focus + .hl-label,
        .hl-field input:not(:placeholder-shown) + .hl-label { top: 8px; transform: none; font-size: 11.5px; color: #E4C983; }
        .hl-field.hl-filled .hl-label { top: 8px; transform: none; font-size: 11.5px; color: #E4C983; }
        .hl-ico { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); color: rgba(217,183,102,0.75); display: flex; pointer-events: none; }
        .hl-eye { position: absolute; left: 4px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 0; width: 44px; height: 44px; display: grid; place-items: center; color: rgba(217,183,102,0.8); cursor: pointer; line-height: 0; border-radius: 8px; }
        .hl-eye:hover { color: #F5D98A; background: rgba(217,183,102,0.10); }
        .hl-caps { color: #F0C9A0; font-size: 12px; margin: -4px 2px 0; }
        .hl-spin { display: inline-block; width: 18px; height: 18px; border: 2px solid rgba(30,22,8,0.35); border-top-color: #1E1608; border-radius: 50%; animation: hlSpin .7s linear infinite; }
        @keyframes hlSpin { to { transform: rotate(360deg); } }
        .hl-pulse { animation: hlPulse 2.6s ease-in-out infinite; }
        @keyframes hlPulse { 0%, 100% { box-shadow: 0 10px 26px rgba(217,183,102,0.20), 0 1px 0 rgba(255,255,255,0.45) inset; } 50% { box-shadow: 0 12px 34px rgba(217,183,102,0.40), 0 1px 0 rgba(255,255,255,0.45) inset; } }
        .hl-ok { background: linear-gradient(180deg,#BFE7B0 0%,#8FD07C 100%) !important; color: #10250B !important; border-color: rgba(160,220,140,0.8) !important; }

        /* ── تايم لاين الدخول (transform/opacity بس) ── */
        @keyframes hlUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        @keyframes hlCardIn { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
        @keyframes hlSeal { from { opacity: 0; transform: scale(.9); } to { opacity: 1; transform: none; } }
        .hl-card { animation: hlCardIn .62s cubic-bezier(.2,.8,.2,1) 120ms both; position: relative; }
        .hl-logo { animation: hlSeal .7s cubic-bezier(.16,1,.3,1) 350ms both; }
        .hl-tag { animation: hlUp .4s ease 800ms both; }
        .hl-orn { animation: hlUp .4s ease 860ms both; }
        .hl-form .hl-field:nth-of-type(1) { animation: hlUp .38s ease 950ms both; }
        .hl-form .hl-field:nth-of-type(2) { animation: hlUp .38s ease 1030ms both; }
        .hl-form .hl-field:nth-of-type(3) { animation: hlUp .38s ease 1110ms both; }
        .hl-remember { animation: hlUp .4s ease 1250ms both; }
        .hl-submit { animation: hlUp .42s ease 1400ms both; }
        .hl-quick .hl-card { animation-duration: .3s; animation-delay: 0ms; }
        .hl-quick .hl-logo, .hl-quick .hl-tag, .hl-quick .hl-orn { animation-delay: 60ms; animation-duration: .3s; }
        .hl-quick .hl-form .hl-field, .hl-quick .hl-remember, .hl-quick .hl-submit { animation-delay: 120ms; animation-duration: .3s; }
        .hl-draw { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
        .hl-draw rect { stroke-dasharray: 100; stroke-dashoffset: 100; animation: hlDraw 1.1s ease 200ms forwards, hlDrawFade .3s ease 1.32s forwards; }
        @keyframes hlDraw { to { stroke-dashoffset: 0; } }
        @keyframes hlDrawFade { to { opacity: 0; } }
        .hl-wipe { position: fixed; inset: 0; z-index: 5; pointer-events: none; background: linear-gradient(115deg, rgba(245,217,138,0) 30%, rgba(245,217,138,.55) 50%, rgba(245,217,138,0) 70%); background-size: 260% 100%; animation: hlWipe .45s ease forwards; }
        @keyframes hlWipe { from { background-position: 180% 0; opacity: 0; } 40% { opacity: 1; } to { background-position: -80% 0; opacity: 0; } }
        .hl-lock { border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; background: rgba(229,88,79,.08); color: var(--ink); font-size: 13.5px; line-height: 1.8; }
        .hl-lock b { color: var(--danger); font-variant-numeric: tabular-nums; }
        @media (prefers-reduced-motion: reduce) {
          .hl-card, .hl-logo, .hl-form, .hl-foot, .hl-err, .hl-shake, .hl-glow, .hl-shimmer, .hl-breathe, .hl-halo { animation: none !important; }
          .hl-glow:active { transform: none; }
          .hl-bg-dust { display: none !important; }
          .hl-rim { animation: none !important; }
          .hl-draw rect { animation: none !important; stroke-dashoffset: 0; opacity: 1; }
          .hl-wipe { display: none !important; }
          .hl-card, .hl-logo, .hl-tag, .hl-orn, .hl-form .hl-field, .hl-remember, .hl-submit { animation-duration: .15s !important; animation-delay: 0ms !important; }
        }
      `}</style>
      <LoginBackdrop />
      {ok ? <div aria-hidden className="hl-wipe" /> : null}
      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 430 }}>
        <div
          className="hl-card"
          style={{
            border: '1px solid transparent',
            borderRadius: 32,
            padding: '32px 24px 26px',
            background:
              'linear-gradient(180deg, rgba(15,22,41,0.92) 0%, rgba(11,16,32,0.94) 100%) padding-box, linear-gradient(135deg,#F5D98A 0%,#8A6A1E 35%,#D4AF37 65%,#8A6A1E 100%) border-box',
            backdropFilter: 'blur(18px) saturate(140%)',
            WebkitBackdropFilter: 'blur(18px) saturate(140%)',
            boxShadow: '0 30px 80px rgba(0,0,0,.6), 0 0 80px rgba(212,175,55,.10), inset 0 1px 0 rgba(255,255,255,.06)',
          }}
        >
          <svg aria-hidden className="hl-draw" viewBox="0 0 100 100" preserveAspectRatio="none">
            <rect x="0.5" y="0.5" width="99" height="99" rx="6" fill="none" stroke="rgba(245,217,138,.85)" strokeWidth="0.6" pathLength={100} />
          </svg>
          <div className="hl-logo" style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
            <span aria-hidden className="hl-halo" />
            <div className="hl-seal" role="img" aria-label="شعار مكتب حمزة للمحاماة">
              <img
                className="hl-seal-img"
                src={asset('/logo-gold-768.webp')}
                srcSet={`${asset('/logo-gold-256.webp')} 256w, ${asset('/logo-gold-512.webp')} 512w, ${asset('/logo-gold-768.webp')} 768w, ${asset('/logo-gold-1024.webp')} 1024w`}
                sizes="(max-width: 480px) 200px, (max-height: 820px) 180px, 340px"
                alt=""
                width={1264}
                height={1264}
                decoding="sync"
                fetchPriority="high"
              />
              <span aria-hidden className="hl-rim" />
              <span aria-hidden className="hl-shimmer" />
            </div>
          </div>

          <p className="hl-tag" style={{ textAlign: 'center', color: 'var(--gold-100)', fontSize: 15.5, letterSpacing: 0.3, margin: '18px 0 10px' }}>
            نظام متكامل لإدارة مكاتب المحاماة
          </p>
          <div className="hl-orn" style={{ marginBottom: 20 }}>
            <Ornament />
          </div>

          {webauthn ? (
            <form method="post" onSubmit={(e) => { e.preventDefault(); void onWebauthn(); }} className="hl-form" style={{ display: 'grid', gap: 12 }}>
              <div style={{ color: '#EAE2D2', fontSize: 14, fontWeight: 700 }}>الدخول بالبصمة</div>
              <p style={{ color: 'rgba(234,226,210,0.65)', fontSize: 12.5, margin: 0 }}>الحساب ده عليه مفتاح دخول. أكّد ببصمتك أو بوجهك من الجهاز ده.</p>
              {errBox}
              <button type="submit" style={goldButton} disabled={!mounted || busy}>{busy ? 'جارٍ التحقق…' : 'ادخل بالبصمة'}</button>
              <button type="button" onClick={() => { setWebauthn(null); if (!challenge) setError('البصمة اتلغت. ادخل بكلمة المرور تاني.'); else setError(null); }}
                style={{ background: 'none', border: 0, color: 'rgba(234,226,210,0.6)', fontSize: 12.5, textDecoration: 'underline', cursor: 'pointer' }}>
                مش شغالة؟ اكتب كود التحقق
              </button>
            </form>
          ) : challenge ? (
            <form method="post" noValidate onSubmit={onCode} className="hl-form" style={{ display: 'grid', gap: 12 }}>
              <div style={{ color: '#EAE2D2', fontSize: 14, fontWeight: 700 }}>خطوة التحقق</div>
              <p style={{ color: 'rgba(234,226,210,0.65)', fontSize: 12.5, margin: 0 }}>
                الحساب ده عليه تحقق بخطوتين. اكتب الكود اللي في تطبيق المصادقة، أو كود استعادة لو مش معاك التطبيق. الصلاحية خمس دقايق.
              </p>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ color: GOLD, fontSize: 12 }}>{useRecovery ? 'رمز احتياطي' : 'كود التحقق'}</span>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  style={{ ...inputStyle, direction: 'ltr', textAlign: 'left' }}
                  inputMode="text"
                  autoComplete="one-time-code"
                  autoFocus
                />
              </label>
              {errBox}
              <button type="submit" style={goldButton} disabled={!mounted || busy || code.trim().length === 0}>
                {busy ? 'جارٍ التحقق…' : 'تحقق وادخل'}
              </button>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <button type="button" onClick={() => { setUseRecovery(!useRecovery); setCode(''); setError(null); }}
                  style={{ background: 'none', border: 0, color: 'rgba(234,226,210,0.6)', fontSize: 12.5, textDecoration: 'underline', cursor: 'pointer' }}>
                  {useRecovery ? 'استخدم كود التطبيق' : 'استخدم رمز احتياطي'}
                </button>
                <button type="button" onClick={() => { setChallenge(null); setCode(''); setError(null); setPassword(''); }}
                  style={{ background: 'none', border: 0, color: 'rgba(234,226,210,0.45)', fontSize: 12, cursor: 'pointer' }}>
                  رجوع لشاشة الدخول
                </button>
              </div>
            </form>
          ) : (
            <form method="post" noValidate onSubmit={onSubmit} className="hl-form" style={{ display: 'grid', gap: 14 }}>
              <div key={String(error)} className={error ? 'hl-shake' : undefined} style={{ display: 'grid', gap: 14 }}>
              <div className={identifier ? 'hl-field hl-filled' : 'hl-field'}>
                <input
                  id="hl-user"
                  disabled={locked}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  name="identifier"
                  type="text"
                  placeholder=" "
                  inputMode="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-label="اسم المستخدم"
                  style={inputStyle}
                />
                <label className="hl-label" htmlFor="hl-user">اسم المستخدم</label>
                <span className="hl-ico" aria-hidden>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="8" r="3.4" /><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" /></svg>
                </span>
              </div>
              <div className={password ? 'hl-field hl-filled' : 'hl-field'}>
                <input
                  id="hl-pass"
                  disabled={locked}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCaps(e.getModifierState && e.getModifierState('CapsLock'))}
                  onKeyDown={(e) => setCaps(e.getModifierState && e.getModifierState('CapsLock'))}
                  onBlur={() => setCaps(false)}
                  name="password"
                  type={showPw ? 'text' : 'password'}
                  placeholder=" "
                  autoComplete="current-password"
                  aria-label="كلمة المرور"
                  style={inputStyle}
                />
                <label className="hl-label" htmlFor="hl-pass">كلمة المرور</label>
                <span className="hl-ico" aria-hidden>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="4.5" y="10.5" width="15" height="9.5" rx="2.2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
                </span>
                <button type="button" className="hl-eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-pressed={showPw}>
                  {showPw
                    ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 12s3.6-6 9-6 9 6 9 6-3.6 6-9 6-9-6-9-6Z" /><circle cx="12" cy="12" r="2.6" /><path d="M4 20 20 4" /></svg>
                    : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 12s3.6-6 9-6 9 6 9 6-3.6 6-9 6-9-6-9-6Z" /><circle cx="12" cy="12" r="2.6" /></svg>}
                </button>
              </div>
              <div className={officeCode ? 'hl-field hl-filled' : 'hl-field'}>
                <input
                  id="hl-code"
                  disabled={locked}
                  value={officeCode}
                  onChange={(e) => setOfficeCode(e.target.value)}
                  name="officeCode"
                  type="text"
                  placeholder=" "
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-label="رمز المكتب (اختياري)"
                  aria-describedby="hl-code-help"
                  style={inputStyle}
                />
                <label className="hl-label" htmlFor="hl-code">رمز المكتب (اختياري)</label>
                <span className="hl-ico" aria-hidden>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M4 21V8.5L12 3l8 5.5V21" />
                    <path d="M9.5 21v-6h5v6" />
                  </svg>
                </span>
                <button
                  type="button"
                  className="hl-eye"
                  aria-label="مين محتاج رمز المكتب؟"
                  aria-expanded={codeTip}
                  onClick={() => setCodeTip((v) => !v)}
                  onBlur={() => setCodeTip(false)}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M9.6 9.2a2.5 2.5 0 0 1 4.9.6c0 1.6-2.5 1.9-2.5 3.4" />
                    <path d="M12 16.6h.01" />
                  </svg>
                </button>
              </div>
              <p id="hl-code-help" style={{ color: 'rgba(234,226,210,0.6)', fontSize: 11.5, lineHeight: 1.7, margin: '-6px 2px 0' }}>
                رمز المكتب مطلوب لموظفي المكاتب، اطلبه من مدير مكتبك.
                <br />
                (يُترك فارغًا لحساب مالك المنصة فقط)
              </p>
              {codeTip ? (
                <div
                  role="note"
                  style={{
                    border: `1px solid ${GOLD_LINE}`,
                    background: 'rgba(217,183,102,0.08)',
                    color: '#E7D7AE',
                    borderRadius: 8,
                    padding: '8px 11px',
                    fontSize: 11.5,
                    lineHeight: 1.8,
                  }}
                >
                  مدير المكتب بيدّي الرمز لكل موظف جديد. مالك المنصة (صاحب النظام) بيدخل من غير رمز. لو مش عارف رمزك، اسأل مدير المكتب — الشاشة مش بتقولك إن الرمز غلط ولا كلمة المرور غلط، عشان مايفرقش.
                </div>
              ) : null}
              {caps ? <div className="hl-caps">تحذير: مفتاح الحروف الكبيرة (Caps Lock) شغّال.</div> : null}
              </div>
              <div className="hl-remember">
                <label htmlFor="hl-remember" className="inline-flex min-h-[44px] items-center gap-2">
                  {/* مربع الاختيار نفسه ٢٠×٢٠، وهدف اللمس هو الليبل ٤٤ — عشان الإصبع يلاقيه */}
                  <input
                    id="hl-remember"
                    type="checkbox"
                    className="h-5 w-5 shrink-0"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  تذكرني
                </label>
                <button
                  type="button"
                  onClick={() => {
                    void sendReset();
                  }}
                  disabled={resetBusy}
                  style={{
                    background: 'none',
                    border: 0,
                    padding: '11px 2px',
                    minHeight: 44,
                    color: 'rgba(228,201,131,0.92)',
                    fontSize: 12.5,
                    textDecoration: 'underline',
                    textUnderlineOffset: 3,
                    cursor: resetBusy ? 'progress' : 'pointer',
                  }}
                >
                  {resetBusy ? 'جارٍ الإرسال…' : 'نسيت كلمة المرور؟'}
                </button>
              </div>
              {resetNote ? (
                <div
                  role="status"
                  style={{
                    border: `1px solid ${GOLD_LINE}`,
                    background: 'rgba(217,183,102,0.08)',
                    color: '#E7D7AE',
                    borderRadius: 8,
                    padding: '9px 12px',
                    fontSize: 12.5,
                    lineHeight: 1.7,
                  }}
                >
                  {resetNote}
                </div>
              ) : null}
              {expired && !error ? (
                <div
                  role="alert"
                  style={{ border: `1px solid ${GOLD_LINE}`, background: 'rgba(217,183,102,0.10)', color: '#E7D7AE', borderRadius: 8, padding: '9px 12px', fontSize: 12.5 }}
                >
                  انتهت جلستك — سجّل الدخول تكمّل.
                </div>
              ) : null}
              {/* لو الإشعار بقى «انتهت جلستك»، سطر فشل الدخول المفتوح بيقول نفس الحاجة
                  بصيغة أطول — الاتنين مع بعض = رسالتين متكررتين على شاشة واحدة. */}
              {openAccessError && !expired && !error ? (
                <div style={{ border: `1px solid ${GOLD_LINE}`, background: 'rgba(217,183,102,0.08)', color: '#E7D7AE', borderRadius: 8, padding: '9px 12px', fontSize: 12.5 }}>{openAccessError}</div>
              ) : null}
              {locked ? (
                <div className="hl-lock" role="status">
                  المحاولات كتير على الحساب ده. جرب تاني بعد{' '}
                  <b>
                    {String(Math.floor(lockedMs / 60000)).padStart(2, '0')}:
                    {String(Math.floor((lockedMs % 60000) / 1000)).padStart(2, '0')}
                  </b>
                  .
                </div>
              ) : null}
              {failCount >= 3 && !locked ? (
                <div style={{ color: 'var(--ink-muted)', fontSize: 12.5, lineHeight: 1.7 }}>
                  جربت {failCount} مرات. لو نسيت كلمة المرور، استخدم «نسيت كلمة المرور؟» فوق عشان يوصلك رابط.
                </div>
              ) : null}
              {errBox}
              <button type="submit" className={`hl-submit ${ok ? 'hl-glow hl-ok' : identifier.trim() && password ? 'hl-glow hl-pulse' : 'hl-glow'}`} style={goldButton} disabled={!mounted || busy || ok || locked}>
                {ok ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10250B" strokeWidth="2.4" strokeLinecap="round"><path d="m5 13 4.5 4.5L19 6.5" /></svg>
                ) : busy ? (
                  <span className="hl-spin" role="status" aria-label="جارٍ الدخول" />
                ) : mounted ? 'دخول' : 'جارٍ التجهيز…'}
              </button>
            </form>
          )}
        </div>

        <div className="hl-foot" style={{ marginTop: 26 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <span style={{ display: 'block', width: 70, height: 1, background: 'linear-gradient(90deg, rgba(217,183,102,0) 0%, rgba(217,183,102,0.45) 100%)' }} />
            <span style={{ color: 'rgba(217,183,102,0.62)', letterSpacing: 3.5, fontSize: 11.5, direction: 'ltr' }}>WWW.HAMZZA.COM.EG</span>
            <span style={{ display: 'block', width: 70, height: 1, background: 'linear-gradient(270deg, rgba(217,183,102,0) 0%, rgba(217,183,102,0.45) 100%)' }} />
          </div>
          <div style={{ marginTop: 12 }}>
            <Ornament tone="rgba(217,183,102,0.4)" />
          </div>
        </div>
      </div>
    </main>
  );
}
