'use client';

// The static site talks to the Cloudflare Worker API from the browser.
// Nothing here runs on a server: there is no server at build or run time.
declare global {
  interface Window {
    __HL_CONFIG__?: { apiUrl?: string };
  }
}

// Resolved at call time: public/config.js wins (so a deploy can be repointed
// without a rebuild), then the value baked in at build time.
export function apiUrl(): string {
  const runtime = typeof window !== 'undefined' ? window.__HL_CONFIG__?.apiUrl : '';
  const raw = (runtime || process.env.NEXT_PUBLIC_API_URL || '').trim();
  return raw.replace(/\/$/, '');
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

  const res = await fetch(`${apiUrl()}${path}`, {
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
  if (!res.ok) throw new ApiError(res.status, parsed);
  return parsed as T;
}

export async function apiSafe<T = any>(path: string, init?: ApiInit): Promise<T | null> {
  try {
    return await api<T>(path, init);
  } catch {
    return null;
  }
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    const b = e.body;
    if (typeof b === 'string') return b;
    if (b?.message) return Array.isArray(b.message) ? b.message.join('، ') : String(b.message);
    return `خطأ ${e.status}`;
  }
  if (e instanceof TypeError) return 'تعذّر الاتصال بالخادم';
  return e instanceof Error ? e.message : 'خطأ غير متوقع';
}
