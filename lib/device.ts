'use client';

// Device attribution for the sessions screen. The API can only name a device if
// the client sends something at sign-in, so this module produces two things:
//
//  1. a stable id kept in localStorage, which survives reloads and is the value
//     the server should store on the session row;
//  2. a coarse fingerprint over properties that describe the browser and the
//     machine, so the id can be re-derived (and a changed browser or machine
//     shows up as a change) when the stored id is gone.
//
// Neither is a security control: a client can send anything. It is attribution
// only, and the UI must not present it as proof of identity.

const ID_KEY = 'hl_device_id';

function uuid(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  } catch {}
  const bytes = new Uint8Array(16);
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  } catch {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A random id that survives a reload. Cleared storage means a new device row. */
export function deviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.localStorage.getItem(ID_KEY);
    if (existing) return existing;
    const fresh = uuid();
    window.localStorage.setItem(ID_KEY, fresh);
    return fresh;
  } catch {
    return uuid();
  }
}

function stableFingerprintParts(): string[] {
  const n = typeof navigator !== 'undefined' ? navigator : ({} as Navigator);
  const s = typeof screen !== 'undefined' ? screen : ({} as Screen);
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {}
  const nav = n as any;
  return [
    String(n.userAgent ?? ''),
    String(nav.platform ?? ''),
    String(nav.vendor ?? ''),
    `${s.width ?? 0}x${s.height ?? 0}x${s.colorDepth ?? 0}`,
    String(nav.hardwareConcurrency ?? ''),
    String(nav.deviceMemory ?? ''),
    String(nav.maxTouchPoints ?? ''),
    tz,
    (n.languages ?? []).join(','),
  ];
}

/** FNV-1a over the stable parts: coarse, and only meant to notice a change. */
export function deviceFingerprint(): string {
  const input = stableFingerprintParts().join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export type DeviceInfo = { deviceId: string; deviceFingerprint: string; deviceLabel: string; kind: 'desktop' | 'mobile' | 'tablet' };

/** What the login request carries, and what the sessions screen prints. */
export function deviceInfo(): DeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const mobile = /Android|iPhone|iPod|Windows Phone|Mobile/i.test(ua);
  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const kind: DeviceInfo['kind'] = tablet ? 'tablet' : mobile ? 'mobile' : 'desktop';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'متصفح';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return { deviceId: deviceId(), deviceFingerprint: deviceFingerprint(), deviceLabel: [browser, os].filter(Boolean).join(' · '), kind };
}
