/* Service worker: makes Bubbles installable, keeps the app shell available offline,
   and shows push notifications while the app is closed. */
const CACHE = 'bubbles-v2-2';
// Vite fingerprints every asset, so only the entry page needs precaching; the rest is cached as it loads.
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/badge-72.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('bubbles-v2-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Vite gives changed assets new URLs. Reuse those files immediately, but
// revalidate the entry page and never store timestamped version polls.
const assets = new URL('assets/', self.registration.scope).href;
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope) ||
      req.cache === 'no-store' || req.headers.has('range')) return;
  const immutable = req.url.startsWith(assets);
  let save;
  const response = (async () => {
    const cache = await caches.open(CACHE).catch(() => null);
    if (immutable && cache) {
      const hit = await cache.match(req).catch(() => null);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req, immutable ? {} : { cache: 'no-cache' });
      if (cache && res.ok && res.status === 200) {
        save = cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      const fallback = await cache?.match(req, { ignoreSearch: true });
      if (fallback) return fallback;
      if (req.mode === 'navigate') return (await cache?.match('./index.html')) || Response.error();
      throw err;
    }
  })();
  e.respondWith(response);
  e.waitUntil(response.then(() => save, () => {}));
});

// ---------- background push (Firebase Cloud Messaging) ----------
try {
  importScripts('./firebase-config.js');
  if (self.FIREBASE_CONFIG?.apiKey && self.FIREBASE_VAPID_KEY) {
    importScripts(
      'https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js',
      'https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js',
    );
    firebase.initializeApp(self.FIREBASE_CONFIG);
    firebase.messaging().onBackgroundMessage((payload) => {
      const d = payload.data || {};
      return self.registration.showNotification(d.title || 'New message', {
        body: d.body || '',
        icon: d.icon || './icons/icon-192.png',
        badge: './icons/badge-72.png',
        tag: d.chatId,
        renotify: true,
        data: { chatId: d.chatId, messageId: d.messageId },
      });
    });
  }
} catch (err) {
  console.warn('Push disabled in service worker', err);
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const chatId = e.notification.data?.chatId;
  const url = new URL(chatId && chatId !== 'test' ? `./#/chat/${chatId}` : './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(self.registration.scope));
    if (win) {
      await win.focus();
      if (chatId) win.postMessage({ type: 'open-chat', chatId });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
