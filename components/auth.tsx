'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api, apiSafe, getToken, setToken } from '@/lib/api';
import { deviceInfo } from '@/lib/device';

export type Me = { id: string; name: string; firm: string; roles: string[]; mustChangePassword?: boolean };

type AuthState = {
  me: Me | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<Me | null>;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
};

const Ctx = createContext<AuthState | null>(null);
const ME_KEY = 'hl_me';

// Contract shape: { user: { id, name, firm, roles } }. /auth/me omits firm,
// so the copy cached at login fills it back in.
function normalizeUser(raw: any, prev?: Me | null): Me | null {
  if (!raw) return null;
  const u = raw.user ?? raw;
  return {
    id: String(u.id ?? prev?.id ?? ''),
    name: u.name ?? u.fullNameAr ?? prev?.name ?? '',
    firm: u.firm ?? (raw as any).firmNameAr ?? u.firmNameAr ?? prev?.firm ?? '',
    roles: Array.isArray(u.roles) ? u.roles : prev?.roles ?? [],
    mustChangePassword: typeof u.mustChangePassword === 'boolean' ? u.mustChangePassword : prev?.mustChangePassword ?? false,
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
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const saved = (window.localStorage.getItem('hl_theme') as 'light' | 'dark' | null) ?? 'light';
    setThemeState(saved);
    applyTheme(saved);
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      setLoading(false);
      return null;
    }
    const raw = await apiSafe<any>('/auth/me');
    if (!raw) {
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
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const onExpired = () => {
      setMe(null);
      cacheMe(null);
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
  }, [router]);

  const login = useCallback(async (identifier: string, password: string) => {
    // The device fields are attribution for the sessions screen; an API that does
    // not know them yet ignores them, and nothing about sign-in depends on them.
    const device = deviceInfo();
    const res = await api<any>('/auth/login', { body: { identifier, password, deviceId: device.deviceId, deviceFingerprint: device.deviceFingerprint, deviceLabel: device.deviceLabel, deviceKind: device.kind } });
    if (res?.token) setToken(res.token);
    const next = normalizeUser(res);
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
    const isLogin = pathname === '/login' || pathname === '/login/';
    const isChange = pathname === '/change-password' || pathname === '/change-password/';
    if (!me && !isLogin) router.replace('/login');
    if (me && isLogin) router.replace('/');
    // Forced password change: nothing else opens until the temporary one is replaced.
    if (me && me.mustChangePassword && !isChange) router.replace('/change-password');
  }, [loading, me, pathname, router]);

  const value = useMemo<AuthState>(() => ({ me, loading, login, logout, refresh, theme, setTheme }), [me, loading, login, logout, refresh, theme, setTheme]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
