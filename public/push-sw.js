// Custom Service Worker handler for Web Push notifications (imported by Workbox generateSW)

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'MathRush';
  const body = typeof payload.body === 'string' ? payload.body : '';
  const tag = typeof payload.tag === 'string' && payload.tag ? payload.tag : 'mathrush-general';
  const targetUrl =
    (typeof payload.url === 'string' && payload.url) ||
    (payload.data && typeof payload.data.url === 'string' && payload.data.url) ||
    '/';
  const icon = typeof payload.icon === 'string' && payload.icon ? payload.icon : '/pwa-192x192.png';
  const badge = typeof payload.badge === 'string' && payload.badge ? payload.badge : '/pwa-192x192.png';

  const options = {
    body,
    icon,
    badge,
    tag,
    renotify: Boolean(payload.tag),
    data: {
      ...(payload.data && typeof payload.data === 'object' ? payload.data : {}),
      url: targetUrl,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl =
    (event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/') || '/';
  const resolvedUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const matchingClient = windowClients.find((c) => c.url && c.url.startsWith(self.location.origin));
      if (matchingClient) {
        if (typeof matchingClient.focus === 'function') {
          await matchingClient.focus().catch(() => {});
        }
        matchingClient.postMessage({
          type: 'MATHRUSH_DEEP_LINK',
          url: resolvedUrl,
        });
        return;
      }

      if (typeof self.clients.openWindow === 'function') {
        await self.clients.openWindow(resolvedUrl);
      }
    })()
  );
});
