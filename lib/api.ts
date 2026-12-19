'use client';

import { BASE_PATH } from './base';

// The static site talks to the Cloudflare Worker API from the browser.
// Nothing here runs on a server: there is no server at build or run time.
declare global {
  interface Window {
    __HL_CONFIG__?: { apiUrl?: string };
  }
}

// The API base URL (including the /api prefix) comes from public/config.json,
// fetched with no-store so a deploy can be repointed without a rebuild. The
// value baked in at build time is the fallback.
let configPromise: Promise<string> | null = null;

function clean(raw: string | undefined | null): string {
  return (raw ?? '').trim().replace(/\/$/, '');
}

// عنوان الـAPI لازم يكون مطلق. لو رجع فاضي أو نسبي، أي طلب بيروح على موقع
// الصفحات نفسه (ورد 405 من GitHub Pages) — فبنوقف قبل ما نبعت حاجة غلط.
function assertAbsolute(url: string): string {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('إعدادات الخادم مش متاحة دلوقتي — أعد تحميل الصفحة وجرّب تاني.');
  }
  return url;
}

async function resolveApiUrl(): Promise<string> {
  if (typeof window === 'undefined') return clean(process.env.NEXT_PUBLIC_API_URL);
  if (configPromise) return configPromise;
  configPromise = (async () => {
    try {
      const res = await fetch(`${BASE_PATH}/config.json`, { cache: 'no-store' });
      if (res.ok) {
        const cfg = await res.json();
        const url = clean(cfg?.apiUrl);
        if (url) return url;
      }
    } catch {}
    return clean(process.env.NEXT_PUBLIC_API_URL);
  })();
  return configPromise;
}

const TOKEN_KEY = 'hl_token';

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.message ?? `API ${status}`);
    this.status = status;
    this.body = body;
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export type ApiInit = Omit<RequestInit, 'body'> & { body?: any; form?: FormData };

export async function api<T = any>(path: string, init?: ApiInit): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { ...((init?.headers as Record<string, string>) ?? {}) };
  let body: BodyInit | undefined;

  if (init?.form) {
    body = init.form;
  } else if (init?.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(init.body);
  }
  if (token) headers.authorization = `Bearer ${token}`;

  const base = assertAbsolute(await resolveApiUrl());
  const res = await fetch(`${base}${path}`, {
    method: init?.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: any = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!res.ok) {
    // An expired session is not an error to show on the page: drop the token
    // and let the shell send the visitor back to the login screen.
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event('hl:unauthorized'));
    }
    // The API locks every route except profile, change-password and logout until
    // the temporary password is replaced. The code, not a path list, is the signal.
    if (res.status === 403 && parsed?.code === 'PASSWORD_CHANGE_REQUIRED') {
      window.dispatchEvent(new Event('hl:password-change-required'));
    }
    // A refused list is a permission answer, not a broken screen: say so.
    if (res.status === 403 && !(parsed && parsed.code === 'PASSWORD_CHANGE_REQUIRED')) {
      throw new ApiError(403, { ...(parsed && typeof parsed === 'object' ? parsed : {}), message: parsed?.message ?? 'مالكش صلاحية على الشاشة دي.' });
    }
    throw new ApiError(res.status, parsed);
  }
  return parsed as T;
}

export async function apiSafe<T = any>(path: string, init?: ApiInit): Promise<T | null> {
  try {
    return await api<T>(path, init);
  } catch {
    return null;
  }
}

export async function apiBlob(path: string): Promise<Blob> {
  const token = getToken();
  const base = assertAbsolute(await resolveApiUrl());
  const res = await fetch(`${base}${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) {
    // A refused download says why in the body (too many documents, missing file);
    // dropping it would leave the screen with a bare status code.
    const raw = await res.text().catch(() => '');
    let body: any = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = raw || null; }
    throw new ApiError(res.status, body);
  }
  return res.blob();
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    const b = e.body;
    // رد السيرفر الخام (HTML من بوابة أو صفحة خطأ) مش رسالة للمستخدم.
    if (typeof b === 'string') {
      const looksLikeMarkup = /<[a-z!/]/i.test(b);
      if (!looksLikeMarkup && b.trim().length > 0 && b.trim().length < 300) return b.trim();
      return `تعذّر تنفيذ الطلب (${e.status}). جرّب تاني أو كلّم مدير المكتب.`;
    }
    if (b?.message) return Array.isArray(b.message) ? b.message.join('، ') : String(b.message);
    return `خطأ ${e.status}`;
  }
  if (e instanceof TypeError) return 'تعذّر الاتصال بالخادم';
  return e instanceof Error ? e.message : 'خطأ غير متوقع';
}
