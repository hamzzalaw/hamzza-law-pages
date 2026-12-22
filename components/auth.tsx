'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api, apiSafe, getToken, setToken } from '@/lib/api';
import { deviceInfo } from '@/lib/device';

export type Me = {
  id: string;
  name: string;
  firm: string;
  roles: string[];
  // الصلاحيات المحسوبة من الخادم (الدور + التعديلات الشخصية). أي إجراء في
  // الواجهة بيتقرر بيها، مش بالدور: «ADMIN» مش نفس حاجة «عنده financial:approve».
  permissions: string[];
  mustChangePassword?: boolean;
  // The office's policy for this account, when the API sends it on the user.
  twoFactorSetupRequired?: boolean;
  // جلسة المستخدم زي ما /auth/me بيرجّعها: الثقة والوقت الباقي قبل القفل.
  session?: {
    trusted?: boolean;
    idleMinutesRemaining?: number;
    idleWarningAtMinutes?: number;
    // الباب المفتوح: الحالة والدور اللي بيدخل بيه أي حد معاه اللينك.
    openAccess?: { enabled?: boolean; role?: string } | null;
  } | null;
};

type AuthState = {
  me: Me | null;
  loading: boolean;
  // ليه الدخول التلقائي ماشتغلش — بتتعرض على شاشة الدخول بدل شاشة بيضا.
  openAccessError: string | null;
  login: (identifier: string, password: string, officeCode?: string) => Promise<{ twoFactorRequired: boolean; webauthnRequired?: boolean; challenge?: string; webauthnOptions?: any; webauthnChallengeId?: string }>;
  completeTwoFactor: (challenge: string, code: string) => Promise<void>;
  completeWebAuthn: (challengeId: string, options: any) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<Me | null>;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
};

// مفتاح واحد للدخول المفتوح. لما الخادم ينشر /auth/open ويتفتح، يتظبط true
// ويتعمل بناء ونشر. الرجوع: نفس المتغير false وبناء ونشر — مفيش كود يتغيّر.
const OPEN_ACCESS = process.env.NEXT_PUBLIC_OPEN_ACCESS === 'true';

const Ctx = createContext<AuthState | null>(null);
const ME_KEY = 'hl_me';

// Contract shape: { user: { id, name, firm, roles } }. /auth/me omits firm,
// so the copy cached at login fills it back in.
function normalizeUser(raw: any, prev?: Me | null): Me | null {
  if (!raw) return null;
  const u = raw.user ?? raw;
  // الهوية لازم تيجي من الرد نفسه: جسم من غير id مش مستخدم، ومش بنكمّله من الكاش.
  if (!u || !u.id) return null;
  return {
    id: String(u.id),
    // The real name wins: `name` can carry a login or a short label.
    name: u.fullNameAr ?? u.name ?? prev?.name ?? '',
    firm: u.firm ?? (raw as any).firmNameAr ?? u.firmNameAr ?? prev?.firm ?? '',
    // Roles decide the admin nav, so they come from this response only: a demoted
    // user must not keep a menu that a cached answer says they still have.
    roles: Array.isArray(u.roles) ? u.roles : [],
    permissions: Array.isArray(u.permissions) ? u.permissions : (prev?.permissions ?? []),
    mustChangePassword: typeof u.mustChangePassword === 'boolean' ? u.mustChangePassword : prev?.mustChangePassword ?? false,
    twoFactorSetupRequired:
      typeof u.twoFactorSetupRequired === 'boolean'
        ? u.twoFactorSetupRequired
        : typeof raw.twoFactorSetupRequired === 'boolean'
          ? raw.twoFactorSetupRequired
          : prev?.twoFactorSetupRequired ?? false,
    // معلومات الجلسة بتيجي من /auth/me: الثقة والوقت الباقي قبل القفل.
    session: (raw as any).session ?? u.session ?? prev?.session ?? null,
  };
}

function cacheMe(me: Me | null) {
  try {
    if (me) window.localStorage.setItem(ME_KEY, JSON.stringify(me));
    else window.localStorage.removeItem(ME_KEY);
  } catch {}
}

function readCachedMe(): Me | null {
  try {
    const raw = window.localStorage.getItem(ME_KEY);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem('hl_theme', theme);
  } catch {}
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [openAccessError, setOpenAccessError] = useState<string | null>(null);
  // الثيم الافتراضي غامق (DARK LUXE). الاختيار المحفوظ للمستخدم هو اللي يغيّره.
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      const stored = window.localStorage.getItem('hl_theme');
      if (stored === 'light' || stored === 'dark') return stored;
    } catch {}
    const attr = document.documentElement.dataset.theme;
    return attr === 'light' ? 'light' : 'dark';
  });
  const router = useRouter();
  const pathname = usePathname();
  // البوابة مساحة الموكل، مش مساحة الموظف. الحارس هنا بيحمي شاشات المكتب
  // بس: من غير السطر ده، أي موكل بيفتح بوابته بيترمي على /login بتاع المكتب
  // — وده تسريب شكل النظام للي مش موظف.
  const isPortal = pathname === '/portal' || pathname.startsWith('/portal/');

  // الاختيار المحفوظ وحده بيغيّر الافتراضي؛ إعداد النظام مابيتدخلش.
  // الافتراضي غامق دايمًا، حتى لو نظام التشغيل فاتح.
  useEffect(() => {
    const stored = window.localStorage.getItem('hl_theme');
    const saved: 'light' | 'dark' = stored === 'light' ? 'light' : 'dark';
    setThemeState(saved);
    applyTheme(saved);
  }, []);

  // جلسة بلا شاشة دخول: نفس شكل /auth/login بالظبط ({ token, user }).
  // ٤٠٣ معناها إن الدخول المفتوح مقفول من الخادم → نرجع لشاشة الدخول العادية.
  const openSession = useCallback(async () => {
    const res = await api<any>('/auth/open', { method: 'POST', body: {} });
    const token = typeof res?.token === 'string' ? res.token : '';
    const next = token ? normalizeUser(res) : null;
    if (!token || !next) throw new Error('الخادم فتح الجلسة من غير توكن — مفيش دخول.');
    setToken(token);
    setMe(next);
    cacheMe(next);
    setOpenAccessError(null);
    return next;
  }, []);

  const refresh = useCallback(async () => {
    // في البوابة مفيش جلسة مكتب تُقرأ أصلًا: مبنبعتش /auth/me خالص.
    if (isPortal) {
      setMe(null);
      setLoading(false);
      return null;
    }
    if (!getToken()) {
      // شاشة الدخول مش مكانها فتح جلسة تلقائيًا: الباب المفتوح بيخلي الوصول
      // لشاشة الدخول مستحيل (الحارس بيرجّع أي حد داخل)، وده بيمنع حد إنه يدخل
      // بحسابه الشخصي وهو مسموح.
      const onLoginRoute = typeof window !== 'undefined' && window.location.pathname.replace(/\/$/, '').endsWith('/login');
      if (OPEN_ACCESS && !onLoginRoute) {
        try {
          const opened = await openSession();
          // /auth/open بيرجّع المستخدم من غير session. البانر وتحذير القفل
          // بيقروا session من /auth/me، فبنقراها هنا قبل ما نسلّم الشل.
          try {
            const meRaw = await api<any>('/auth/me');
            const withSession = normalizeUser(meRaw, opened);
            if (withSession) {
              setMe(withSession);
              cacheMe(withSession);
              setLoading(false);
              return withSession;
            }
          } catch {}
          setLoading(false);
          return opened;
        } catch (e: any) {
          // ٤٠٤ (أو ٤٠٣) = الدخول المفتوح مقفول من الخادم، مش عطل. الشاشة العادية
          // بتظهر ومعاها رسالة الخادم نفسه. أي فشل تاني برضه بيرجع للشاشة العادية.
          const closed = e?.status === 404 || e?.status === 403;
          const serverMsg = typeof e?.body?.message === 'string' ? e.body.message.trim() : '';
          // الدخول المفتوح مقفول = زائر أول مرة بيشوف شاشة الدخول العادية.
          // مفيش رسالة خطأ هنا: الرسالة دي بتخص جلسة كانت موجودة وفشل تجديدها.
          setOpenAccessError(
            closed ? null : `${serverMsg || 'تعذّر فتح الجلسة تلقائيًا'} — سجّل دخولك عادي.`
          );
          setMe(null);
          setLoading(false);
          return null;
        }
      }
      setMe(null);
      setLoading(false);
      return null;
    }
    const raw = await apiSafe<any>('/auth/me');
    if (!raw) {
      // توكن قديم/باطل على أول تحميل: مع الدخول المفتوح بنجيب جلسة جديدة بدل
      // ما نرميه على شاشة الدخول. من غير المفتاح، السلوك زي ما هو.
      if (OPEN_ACCESS) {
        try {
          const opened = await openSession();
          setLoading(false);
          return opened;
        } catch (e: any) {
          const closed = e?.status === 404 || e?.status === 403;
          const serverMsg = typeof e?.body?.message === 'string' ? e.body.message.trim() : '';
          setOpenAccessError(
            closed ? `${serverMsg || 'الدخول المفتوح مقفول'} — سجّل دخولك عادي.` : `${serverMsg || 'تعذّر فتح الجلسة تلقائيًا'} — سجّل دخولك عادي.`
          );
        }
      }
      // Expired or rejected token: keep the cached identity out of the way and
      // let the guard send the visitor to the login screen.
      setToken(null);
      setMe(null);
      setLoading(false);
      return null;
    }
    const next = normalizeUser(raw, readCachedMe());
    setMe(next);
    cacheMe(next);
    setLoading(false);
    return next;
  }, [openSession, isPortal]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const onExpired = () => {
      setMe(null);
      cacheMe(null);
      // جلسة قديمة منتهية مع الدخول المفتوح: بنجيب جلسة جديدة بدل ما نرميه على
      // شاشة الدخول. لو فشلت، بيرجع لشاشة الدخول بالرسالة — مش هيعلق بين الاتنين.
      if (OPEN_ACCESS) {
        openSession()
          .then(() => setLoading(false))
          .catch(() => {
            setOpenAccessError('انتهت الجلسة وتعذّر فتح واحدة جديدة — سجّل دخولك عادي.');
            setLoading(false);
          });
        return;
      }
      setLoading(false);
    };
    const onMustChange = () => {
      setMe((prev) => (prev ? { ...prev, mustChangePassword: true } : prev));
      if (!/^\/change-password\/?$/.test(window.location.pathname.replace(/^.*?\/hamzza-law-pages/, ''))) router.replace('/change-password');
    };
    window.addEventListener('hl:unauthorized', onExpired);
    window.addEventListener('hl:password-change-required', onMustChange);
    return () => {
      window.removeEventListener('hl:unauthorized', onExpired);
      window.removeEventListener('hl:password-change-required', onMustChange);
    };
  }, [openSession]);

  const login = useCallback(async (identifier: string, password: string, officeCode?: string) => {
    // The device fields are attribution for the sessions screen; an API that does
    // not know them yet ignores them, and nothing about sign-in depends on them.
    const device = deviceInfo();
    // الخادم بيرفض أي حقل مش من دول: identifier, password, deviceFingerprint, deviceLabel, deviceKind.
    // `deviceId` كان بيتبعت هنا والخادم بيرد «حقل غير معروف: deviceId» — شيلناه.
    // رمز المكتب اختياري: بيتحط في الجسم بس لو المستخدم كتبه. الحساب اللي من غير
    // رمز لسه بيدخل، والخادم بيرجّع نفس رسالة 401 لرمز غلط أو باسورد غلط — فالواجهة
    // مابتفرّقش بينهم في الرسالة.
    const body: Record<string, unknown> = {
      identifier,
      password,
      deviceFingerprint: device.deviceFingerprint,
      deviceLabel: device.deviceLabel,
      deviceKind: device.kind,
    };
    const code = (officeCode ?? '').trim();
    if (code) body.officeCode = code;
    const res = await api<any>('/auth/login', { body });
    // With two-step verification on, the API answers a challenge and no token.
    // Treating that as a signed-in user would send the visitor into a dead end.
    // الترتيب اللي الخادم بيطلبه: البصمة الأول، ولو المستخدم لغاها بندخل على
    // كود التحقق بنفس الـchallenge.
    // شكل رد الخادم: {webauthnRequired, webauthn:{challengeId, options}, twoFactorRequired?, challenge?, expiresIn}.
    // الإعدادات بتتبعت زي ما هي لـnavigator.credentials.get من غير أي تعديل.
    if (res?.webauthnRequired && res?.webauthn?.options) {
      setToken(null);
      setMe(null);
      cacheMe(null);
      return {
        twoFactorRequired: Boolean(res?.twoFactorRequired),
        webauthnRequired: true,
        // challenge الـ2FA موجود بس لو الحساب عليه 2FA كمان — بيتستخدم لو البصمة اتلغت.
        challenge: res?.challenge ? String(res.challenge) : undefined,
        webauthnOptions: res.webauthn.options,
        webauthnChallengeId: String(res.webauthn.challengeId ?? ''),
      };
    }
    if (res?.webauthnRequired) {
      // واخد webauthnRequired من غير إعدادات: مفيش حاجة نعملها في المتصفح، وبنقولها صريح.
      setToken(null);
      setMe(null);
      cacheMe(null);
      return { twoFactorRequired: Boolean(res?.twoFactorRequired), webauthnRequired: false, challenge: res?.challenge ? String(res.challenge) : undefined };
    }
    if (res?.twoFactorRequired) {
      setToken(null);
      setMe(null);
      cacheMe(null);
      return { twoFactorRequired: true, challenge: String(res.challenge ?? '') };
    }
    // التوكن شرط الدخول. رد ٢٠٠ من غير توكن = دخول فاشل، مهما كان فيه من بيانات:
    // من غير توكن مفيش جلسة، والشل مش المفروض يتفتح.
    const token = typeof res?.token === 'string' ? res.token : '';
    const next = token ? normalizeUser(res) : null;
    if (!token || !next) {
      setToken(null);
      setMe(null);
      cacheMe(null);
      throw new Error('الخادم مردّشش بجلسة صالحة — الدخول ما تمّش. جرّب تاني.');
    }
    setToken(token);
    setMe(next);
    cacheMe(next);
    return { twoFactorRequired: false };
  }, []);

  const completeTwoFactor = useCallback(async (challenge: string, code: string) => {
    const res = await api<any>('/auth/2fa/verify', { body: { challenge, code } });
    const token = typeof res?.token === 'string' ? res.token : '';
    const next = token ? normalizeUser(res) : null;
    if (!token || !next) {
      setToken(null);
      setMe(null);
      cacheMe(null);
      throw new Error('الكود اتحقق بس الخادم مردّشش بجلسة — الدخول ما تمّش. جرّب تاني.');
    }
    setToken(token);
    setMe(next);
    cacheMe(next);
  }, []);

  // الدخول بالمفتاح: المتصفح بيرجّع credential، والخادم بيدّي توكن أو بيرفض.
  const completeWebAuthn = useCallback(async (challengeId: string, options: any) => {
    const pk = options ?? {};
    const b64 = (v: string) => {
      const str = v.replace(/-/g, '+').replace(/_/g, '/');
      const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
      const bin = atob(str + pad);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    };
    const out = (buf: ArrayBuffer) => {
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: b64(String(pk.challenge ?? '')),
        rpId: pk.rpId,
        timeout: pk.timeout,
        userVerification: pk.userVerification,
        allowCredentials: (pk.allowCredentials ?? []).map((c: any) => ({ ...c, id: b64(String(c.id)), type: 'public-key' as const })),
      },
    })) as PublicKeyCredential | null;
    if (!cred) throw new Error('المتصفح مرجّعش مفتاح.');
    const r = cred.response as AuthenticatorAssertionResponse;
    const res = await api<any>('/auth/login/webauthn/verify', {
      body: {
        challengeId,
        trustedDevice: false,
        credential: {
          id: cred.id,
          rawId: out(cred.rawId),
          type: cred.type,
          response: {
            clientDataJSON: out(r.clientDataJSON),
            authenticatorData: out(r.authenticatorData),
            signature: out(r.signature),
            userHandle: r.userHandle ? out(r.userHandle) : undefined,
          },
          clientExtensionResults: cred.getClientExtensionResults(),
        },
      },
    });
    const token = typeof res?.token === 'string' ? res.token : '';
    const next = token ? normalizeUser(res) : null;
    if (!token || !next) throw new Error('المفتاح اتحقق بس الخادم مردّشش بجلسة — جرّب تاني.');
    setToken(token);
    setMe(next);
    cacheMe(next);
  }, []);

  const logout = useCallback(async () => {
    await apiSafe('/auth/logout', { method: 'POST' });
    setToken(null);
    cacheMe(null);
    setMe(null);
    router.replace('/login');
  }, [router]);

  const setTheme = useCallback((t: 'light' | 'dark') => {
    setThemeState(t);
    applyTheme(t);
  }, []);

  useEffect(() => {
    if (loading) return;
    // منطقة الدخول كلها (بما فيها /login/2fa) مش محتاجة جلسة — الحارس كان
    // بيعتبر /login/2fa صفحة محمية ويرمي المستخدم على /login.
    const isLogin = pathname === '/login' || pathname.startsWith('/login/');
    const isChange = pathname === '/change-password' || pathname === '/change-password/';
    // /reset مفتوحة للزائر: اللي بيفتح رابط إعادة التعيين مش داخل أصلًا، والحارس
    // كان بيرميه على /login قبل ما الصفحة تترسم — فالتوكن مكانه فين؟ ده كان
    // بيقفل الشاشة تمامًا وصلاح ما كانش يقدر يدخل نظامه.
    const isReset = pathname === '/reset' || pathname === '/reset/';
    // /register مفتوحة للزائر: اللي بيسجّل مكتب جديد مش داخل أصلًا، والحارس كان
    // هيرميه على /login قبل ما يشوف الشاشة.
    const isRegister = pathname === '/register' || pathname === '/register/';
    // التوقيع الخارجي عام بالتصميم: الـAPI بيتنفّذ قبل بوابة الجلسة، والموكل
    // بيدخل بالتوكن من غير حساب. الحارس هنا كان بيرميه على /login — يعني الميزة
    // كلها (يوقّع من غير حساب) واقفة على حارس في الواجهة.
    const isPublicSign =
      pathname === '/sign' ||
      pathname.startsWith('/sign/') ||
      pathname === '/documents/sign' ||
      pathname.startsWith('/documents/sign/');
    if (!me && !isLogin && !isReset && !isRegister && !isPortal && !isPublicSign) router.replace('/login');
    if (me && isLogin) router.replace('/');
    // Forced password change: nothing else opens until the temporary one is replaced.
    if (me && me.mustChangePassword && !isChange) router.replace('/change-password');
  }, [loading, me, pathname, isPortal, router]);

  const value = useMemo<AuthState>(() => ({ me, loading, openAccessError, login, completeTwoFactor, completeWebAuthn, logout, refresh, theme, setTheme }), [me, loading, openAccessError, login, completeTwoFactor, completeWebAuthn, logout, refresh, theme, setTheme]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
