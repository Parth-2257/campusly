/* global self, URL */
// Custom Web Push & Notification Click handlers imported by the VitePWA service worker

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Campusly Notification',
    body: 'You have a new update.',
    type: 'SYSTEM',
    link: '/notifications',
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Campusly', {
      body: payload.body || '',
      tag: payload.type || 'campusly-notification',
      data: { link: payload.link || '/notifications' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = (event.notification.data && event.notification.data.link) || '/notifications';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.focus) {
          if (client.navigate) {
            void client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
