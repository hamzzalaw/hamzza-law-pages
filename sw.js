// Push notifications for the office.
//
// The server sends a ready-made title and body, and this worker shows them as
// written: no text is invented here, so what the lawyer sees is what the office
// composed. The notification opens the page the payload names.

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'HAMZZA LAW';
  const body = data.body || '';
  const url = data.url || data.path || '';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      dir: 'rtl',
      lang: 'ar',
      badge: data.badge || undefined,
      icon: data.icon || undefined,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '';
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of all) {
        if (client.url.includes(self.registration.scope) && 'focus' in client) {
          if (url && 'navigate' in client) await client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url || self.registration.scope);
    })(),
  );
});
