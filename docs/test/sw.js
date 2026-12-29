const CACHE_NAME = 'pump-20261229-205609-test';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  // Network-first for index.html so updates are picked up immediately
  if (url.pathname.endsWith('/') || url.pathname.endsWith('index.html')) {
    event.respondWith(
      fetch(event.request).then((response) => {
        if (response.ok && !url.search) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
        // Offline, a link such as ?log=meal still opens the saved page.
      }).catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  // Cache-first for all other assets (JS/CSS are content-hashed, safe to cache forever)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
      return cached || fetchPromise;
    })
  );
});

// Food reminders. The push carries no content, so the message is written here.
self.addEventListener('push', (event) => {
  const hour = new Date().getHours();
  const meal = hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'dinner';
  event.waitUntil(self.registration.showNotification('Pump', {
    body: `Time to log your ${meal}?`,
    icon: 'icon-192.png',
    tag: 'food-reminder',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    // Only this app's own page: the test site lives underneath the live one.
    const open = windows.find((w) => [scope, `${scope}index.html`].includes(w.url.split(/[?#]/)[0]));
    if (open) {
      open.postMessage({ type: 'log-meal' });
      return open.focus();
    }
    return self.clients.openWindow('./?log=meal');
  }));
});
