'use client';

import { BASE_PATH } from './base';
import { serverMessage } from './server-message';
import { ar, fill } from '../src/i18n/ar.ts';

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

export async function resolveApiUrl(): Promise<string> {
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

// ⚠️ ثغرة معروفة مقصودة مؤقتًا — مش اختيار تصميم.
// توكن الجلسة متخزّن في localStorage، فأي XSS يقدر يقراه وياخده.
// النقل لكوكي HttpOnly مستحيل دلوقتي: الواجهة على `hamzzalaw.github.io` والـAPI على
// `workers.dev` — موقعين مختلفين، وكوكي SameSite=None مرفوضة افتراضيًا في Chrome وSafari.
// الهجرة بتحصل لما الواجهة والـAPI يبقوا على نفس الدومين (app.hamzza.com.eg + api.hamzza.com.eg).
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
    // **لينك تحميل منتهي مش جلسة منتهية.** `/download/:ticket` بيرجّع ٤٠١ (أو ٤١٠ بعد ما
    // الـAPI يتحوّل) لما التوكن يخلص — وده معناه «اطلب رابط جديد»، مش «اطلع بره».
    // من غير الاستثناء ده، واحد داس على لينك تحميل قديم بيتطرد من البوابة كلها.
    if ((res.status === 401 || res.status === 410) && /\/download\//.test(path)) {
      throw new ApiError(res.status, {
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
        message: 'الرابط انتهى — اطلب رابط جديد من المكتب.',
      });
    }
    // An expired session is not an error to show on the page: drop the token
    // and let the shell send the visitor back to the login screen.
    if (res.status === 401 && token) {
      setToken(null);
      // علم بسيط بيقراه زر الدخول: «جلسة انتهت» — عشان شاشة الدخول تقول السبب
      // بدل ما المستخدم يلاقي نفسه رجع للدخول من غير تفسير.
      try {
        sessionStorage.setItem('hl_session_expired', '1');
        // نرجّع المستخدم لنفس الصفحة بعد الدخول بدل ما يبدأ من الرئيسية.
        const here = window.location.pathname + window.location.search;
        if (!/\/login\/?$/.test(window.location.pathname)) sessionStorage.setItem('hl_return_to', here);
      } catch {}
      window.dispatchEvent(new Event('hl:unauthorized'));
    }
    // The API locks every route except profile, change-password and logout until
    // the temporary password is replaced. The code, not a path list, is the signal.
    if (res.status === 403 && parsed?.code === 'PASSWORD_CHANGE_REQUIRED') {
      window.dispatchEvent(new Event('hl:password-change-required'));
    }
    // A refused list is a permission answer, not a broken screen: say so.
    if (res.status === 403 && !(parsed && parsed.code === 'PASSWORD_CHANGE_REQUIRED')) {
      throw new ApiError(403, {
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
        message: parsed?.message ?? 'مالكش صلاحية على الشاشة دي.',
      });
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

/** زي api، بس الفشل بيرجع كقيمة (ok:false) بدل ما يتحوّل لفراغ.
 *  الشاشة اللي بتقرا مسار ثانوي لازم تسجّل الفشل وتعرضه: `null`/`[]` معناها
 *  «مفيش بيانات»، والفشل حاجة تانية خالص. */
export async function tryApi<T = any>(path: string, init?: ApiInit): Promise<{ ok: true; value: T } | { ok: false; value: null }> {
  try {
    return { ok: true, value: await api<T>(path, init) };
  } catch {
    return { ok: false, value: null };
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
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = raw || null;
    }
    throw new ApiError(res.status, body);
  }
  return res.blob();
}

/** الرد الخام للسيرفر بيتسجل في الـconsole بس — مايظهرش لمستخدم أبدًا. */
function logRaw(e: unknown) {
  try {
    console.warn('[api]', e instanceof ApiError ? { status: e.status, body: e.body } : e);
  } catch {}
}

/**
 * نص الخطأ اللي المستخدم بيقراه. الترتيب: كود معروف (byCode) → صلاحية (byPermission)
 * → حالة HTTP (byStatus) → رسالة عامة. الرقم والكود الخام مايوصلوش للشاشة.
 */
export function errorText(e: unknown): string {
  const E = ar.errors as any;
  if (e instanceof ApiError) {
    logRaw(e);
    const b: any = e.body;
    const code: string | null =
      (typeof b?.code === 'string' && b.code) ||
      (typeof b?.error?.code === 'string' && b.error.code) ||
      (typeof b?.errorCode === 'string' && b.errorCode) ||
      null;
    const params: Record<string, string | number> = { status: e.status };
    if (b && typeof b === 'object' && !Array.isArray(b)) {
      for (const [k, v] of Object.entries(b)) {
        if (typeof v === 'string' || typeof v === 'number') params[k] = v as string | number;
      }
      if (b.retryAfterMinutes != null) params.minutes = b.retryAfterMinutes;
      if (b.retryAfterSeconds != null && b.retryAfterMinutes == null) {
        params.minutes = Math.max(1, Math.ceil(Number(b.retryAfterSeconds) / 60));
      }
    }
    const byCode = (E.byCode ?? {}) as Record<string, string>;
    if (code && byCode[code]) return fill(byCode[code], params);
    const byPermission = (E.byPermission ?? {}) as Record<string, string>;
    if (e.status === 403) return fill(byPermission[code ?? 'default'] ?? byPermission.default ?? E.genericCode, params);
    // رسالة الخادم بتغلب رسالة الحالة العامة: «الميعاد مالوش تاريخ انتهاء معتمد —
    // اعتمد التاريخ الأول» كانت بتتحول لـ«بيانات الطلب غير مكتملة…»، فالمحامي
    // يدوّر في الحقول والمشكلة مش فيها.
    const serverMsg = serverMessage(b);
    if (serverMsg) return serverMsg;
    const byStatus = (E.byStatus ?? {}) as Record<string, string>;
    const statusText = byStatus[String(e.status)];
    if (statusText) return fill(statusText, params);
    return fill(E.genericCode ?? E.unexpected, params);
  }
  if (e instanceof TypeError) return ar.errors.network;
  if (e instanceof Error) {
    try {
      console.warn('[api]', e);
    } catch {}
    return ar.errors.unexpected;
  }
  return ar.errors.unexpected;
}
