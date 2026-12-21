'use client';

// بوابة الموكل — مساحة تانية خالص عن مساحة المكتب.
//
// * توكن البوابة في `sessionStorage` بمفتاح منفصل (`hl_portal_token`). ممنوع
//   نلمس `hl_token` بتاع الموظفين: خلط المفتاحين معناه موظف يبان موكل أو العكس.
//   و`sessionStorage` مش `localStorage`: بيتمسح مع التاب، ومش مشترك بين التابات.
// * كل نداء بيبعت `Authorization: Bearer`. كوكي `hl_portal` اللي الـAPI بيحطها
//   على `Path=/api/portal` بتخص origin الـWorker، والواجهة على أصل تاني،
//   فالكوكي مش هتسافر cross-site — والـAPI نفسه بيرجّع التوكن في الجسم لهذا السبب.
// * 401 معناه الجلسة راحت: بنمسح التوكن، والشاشة بترجّع الموكل لدخول البوابة —
//   **مش** `/login` بتاع الموظفين.

import { resolveApiUrl } from './api';

const TOKEN_KEY = 'hl_portal_token';

export type PortalFeatures = {
  casesEnabled: boolean;
  invoicesEnabled: boolean;
  messagesEnabled: boolean;
  documents?: boolean;
};

export class PortalError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.message ?? `API ${status}`);
    this.status = status;
    this.body = body;
  }
}

export function getPortalToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setPortalToken(token: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
}

export type PortalInit = Omit<RequestInit, 'body'> & { body?: any };

async function baseUrl(): Promise<string> {
  const url = (await resolveApiUrl()).trim().replace(/\/$/, '');
  if (!/^https?:\/\//i.test(url)) {
    throw new PortalError(0, { message: 'إعدادات الخادم مش متاحة دلوقتي — أعد تحميل الصفحة وجرّب تاني.' });
  }
  return url;
}

async function request(path: string, init?: PortalInit): Promise<Response> {
  const token = getPortalToken();
  const headers: Record<string, string> = { ...((init?.headers as Record<string, string>) ?? {}) };
  let body: BodyInit | undefined;
  if (init?.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(init.body);
  }
  if (token) headers.authorization = `Bearer ${token}`;
  const base = await baseUrl();
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: init?.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      cache: 'no-store',
    });
  } catch {
    throw new PortalError(0, { message: 'تعذّر الوصول للخادم. اتأكد من الإنترنت وجرّب تاني.' });
  }
  if (res.status === 401) {
    // الجلسة انتهت أو أُلغيت: التوكن مابقتش تنفع، فمش بنسيبها في التاب.
    setPortalToken(null);
  }
  return res;
}

export async function portalApi<T = any>(path: string, init?: PortalInit): Promise<T> {
  const res = await request(path, init);
  const text = await res.text();
  let parsed: any = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!res.ok) throw new PortalError(res.status, parsed);
  return parsed as T;
}

export async function portalBlob(path: string): Promise<Blob> {
  const res = await request(path);
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    let body: any = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = raw || null;
    }
    throw new PortalError(res.status, body);
  }
  return res.blob();
}

/** رسالة الخطأ اللي الموكل بيقراها. رسائل الخادم عربية ومفهومة، فبنستخدمها
 *  زي ما هي؛ وبنكتب نص بديل بس لما مفيش رسالة (شبكة، 5xx، إعداد ناقص). */
export function portalErrorText(e: unknown): string {
  const err = e as { status?: unknown; message?: unknown; body?: any };
  const status = typeof err?.status === 'number' ? err.status : null;
  const fromBody = typeof err?.body?.message === 'string' ? err.body.message.trim() : '';
  const own = typeof err?.message === 'string' ? err.message.trim() : '';
  const msg = fromBody || own;
  if (status === 401) return msg || 'الجلسة انتهت. اطلب من المكتب رابط جديد.';
  if (status === 403) return msg || 'المكتب لسه ما شاركش الجزء ده معاك.';
  if (status === 404) return msg || 'الحاجة دي مش متاحة لحسابك.';
  if (status === 503) return msg || 'الخدمة مش متاحة دلوقتي. جرّب تاني بعد شوية.';
  if (status !== null && status >= 500) return 'تعذّر تحميل البيانات. جرّب تاني.';
  return msg || 'تعذّر تحميل البيانات. جرّب تاني.';
}

export function portalStatus(e: unknown): number | null {
  const s = (e as { status?: unknown })?.status;
  return typeof s === 'number' ? s : null;
}
