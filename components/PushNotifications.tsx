'use client';

// Turning notifications on for this device.
//
// Nothing here asks for permission on page load: a prompt that appears before a
// person has asked for it gets refused, and a refusal is remembered. The person
// presses «شغّل الإشعارات على الجهاز ده», the browser asks, and the subscription
// is sent to the server. «جرّب الإشعار» asks the server to send one to this user
// so the result is visible instead of assumed.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { BASE_PATH } from '@/lib/base';

type KeyResponse = { publicKey?: string; enabled?: boolean };

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalised = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(normalised);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

type State = 'unsupported' | 'default' | 'granted' | 'denied' | 'subscribed';

export function PushNotifications() {
  const [state, setState] = useState<State>('default');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [serverEnabled, setServerEnabled] = useState<boolean | null>(null);
  const [keyFailed, setKeyFailed] = useState(false);

  const refresh = useCallback(async () => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setState('unsupported');
      return;
    }
    if (Notification.permission === 'denied') {
      setState('denied');
      return;
    }
    const reg = await navigator.serviceWorker.getRegistration(`${BASE_PATH}/`);
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    setState(sub ? 'subscribed' : Notification.permission === 'granted' ? 'granted' : 'default');
  }, []);

  useEffect(() => {
    void refresh();
    // فشل الطلب كان بيسيب الحالة `null`، والشاشة بتتكلم بس لما تكون `false` —
    // يعني «الإشعارات شغالة» و«مش عارف» كانوا بيتشافوا زي بعض. المستخدم بيسيب
    // المكتب مستني تنبيه مش عارف إنه متوقف.
    api<KeyResponse>('/push/key')
      .then((res) => {
        setServerEnabled(typeof res?.enabled === 'boolean' ? res.enabled : null);
        setKeyFailed(false);
      })
      .catch(() => {
        setServerEnabled(null);
        setKeyFailed(true);
      });
  }, [refresh]);

  async function enable() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const key = await api<KeyResponse>('/push/key');
      if (!key?.publicKey) {
        setError('الإشعارات مش متاحة من السيرفر دلوقتي. قول للمكتب يتفعّلها.');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'default');
        setError('المتصفح رفض الإشعارات. تقدر تفتحها من إعدادات المتصفح: الموقع ده → الإشعارات → السماح.');
        return;
      }
      const reg = await navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` });
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key.publicKey),
        }));
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      await api('/push/subscribe', {
        method: 'POST',
        body: { endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } },
      });
      setState('subscribed');
      setNote('الإشعارات شغالة على الجهاز ده.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration(`${BASE_PATH}/`);
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await api('/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      setState('default');
      setNote('الإشعارات اتقفلت على الجهاز ده.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await api('/push/test', { method: 'POST' });
      setNote('بعتناه — المفروض إشعار تجربة يظهر على الجهاز ده دلوقتي.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-pad space-y-3">
      <div>
        <h2 className="h-title">إشعارات الموبايل</h2>
        <p className="muted mt-1 text-sm">
          تنبيه بموعد أو نتيجة جلسة على الجهاز ده، حتى لو الموقع مقفول. لازم تسمح للمتصفح مرة واحدة.
        </p>
      </div>

      {state === 'unsupported' ? (
        <p className="text-sm text-[var(--warning-ink)]">المتصفح ده مش بيدعم الإشعارات. جرّب Chrome أو Safari على الموبايل.</p>
      ) : null}

      {state === 'denied' ? (
        <p className="text-sm text-danger">
          المتصفح رافض الإشعارات للموقع ده. افتح إعدادات المتصفح → إعدادات الموقع → الإشعارات → اسمح، وبعدين ارجع هنا.
        </p>
      ) : null}

      {serverEnabled === false ? <p className="text-sm text-[var(--warning-ink)]">الإشعارات مقفولة من ناحية السيرفر دلوقتي.</p> : null}
      {keyFailed ? (
        <p className="text-sm text-[var(--warning-ink)]">
          تعذّر التحقق من إشعارات السيرفر — الحالة مش معروفة دلوقتي، فمتعتبرهاش شغالة. اقفل وجرّب تاني.
        </p>
      ) : null}

      {error ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">{error}</div> : null}
      {note ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-3 py-2 text-sm text-ok">{note}</div> : null}

      <div className="flex flex-wrap items-center gap-2">
        {state === 'subscribed' ? (
          <>
            <span className="badge bg-[var(--success-bg)] text-ok">شغالة على الجهاز ده</span>
            <button type="button" className="btn-ghost" disabled={busy} onClick={test}>
              جرّب الإشعار
            </button>
            <button type="button" className="btn-err" disabled={busy} onClick={disable}>
              اقفلها على الجهاز ده
            </button>
          </>
        ) : (
          <button type="button" className="btn-gold" disabled={busy || state === 'unsupported'} onClick={enable}>
            {busy ? '…' : 'شغّل الإشعارات على الجهاز ده'}
          </button>
        )}
      </div>
    </section>
  );
}
