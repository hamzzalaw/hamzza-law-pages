'use client';

// تشغيل إشعارات الجهاز (Web Push): تسجيل الـservice worker، والاشتراك بمفتاح VAPID
// اللي الخادم بيوزّعه، ورفع الاشتراك للخادم. مفيش إيميل ومفيش تكلفة — القناة دي شغالة
// على طول، وده اللي بيخلي الإشعارات توصل لصاحب المكتب من غير أي مزوّد خارجي.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

function supported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function PushToggle() {
  const [state, setState] = useState<'unknown' | 'off' | 'on' | 'denied' | 'unsupported'>('unknown');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supported()) {
      setState('unsupported');
      return;
    }
    if (Notification.permission === 'denied') {
      setState('denied');
      return;
    }
    const reg = await navigator.serviceWorker.getRegistration(`${BASE}/`);
    const sub = await reg?.pushManager.getSubscription();
    setState(sub ? 'on' : 'off');
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const key = await api<{ key: string; enabled?: boolean }>('/push/key');
      if (!key?.key) throw new Error('مفتاح الإشعارات مش متاح على السيرفر');
      const reg = await navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key.key),
      });
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      await api('/push/subscribe', {
        method: 'POST',
        body: { endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth },
      });
      setState('on');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration(`${BASE}/`);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api('/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      setState('off');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ sent: number; failed: number; removed: number }>('/push/test', { method: 'POST', body: {} });
      if (!res || res.sent < 1) throw new Error(`الإشعار ماتبعتش (sent=${res?.sent ?? 0} · failed=${res?.failed ?? 0})`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (state === 'unsupported') {
    return <p className="muted text-xs">المتصفح ده مش بيدعم إشعارات الجهاز.</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span>
        إشعارات الجهاز:{' '}
        <strong>{state === 'on' ? 'مشغّلة' : state === 'denied' ? 'مرفوضة من المتصفح' : 'مقفولة'}</strong>
      </span>
      {state === 'on' ? (
        <>
          <button type="button" className="btn-ghost" disabled={busy} onClick={sendTest}>
            ابعت إشعار تجريبي
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={disable}>
            إيقاف
          </button>
        </>
      ) : state === 'denied' ? (
        <span className="muted">افتح إعدادات الموقع في المتصفح واسمح بالإشعارات.</span>
      ) : (
        <button type="button" className="btn-ghost" disabled={busy} onClick={enable}>
          {busy ? 'بيتظبط…' : 'شغّل الإشعارات'}
        </button>
      )}
      {error ? <span className="text-danger" role="alert">{error}</span> : null}
    </div>
  );
}
