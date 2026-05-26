// Custom service worker for push notifications
// This file is used alongside the auto-generated PWA service worker

self.addEventListener('push', (event) => {
  let data = { title: '정공 시스템', body: '새로운 알림이 있습니다.' };

  try {
    if (event.data) {
      const text = event.data.text();
      // Try parsing as JSON
      try {
        data = JSON.parse(text);
      } catch {
        data.body = text;
      }
    }
  } catch {
    // Use defaults
  }

  const options = {
    body: data.body,
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    vibrate: [200, 100, 200],
    tag: 'factory-alert',
    renotify: true,
    data: data.data || {},
    actions: [
      { action: 'open', title: '대시보드 열기' },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Focus existing window if available
      for (const client of clientList) {
        if (client.url.includes('/') && 'focus' in client) {
          return client.focus();
        }
      }
      // Open new window
      return self.clients.openWindow('/');
    })
  );
});
