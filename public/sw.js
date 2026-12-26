/* Service worker: makes Bubbles installable, keeps the app shell available offline,
   and shows push notifications while the app is closed. */
const CACHE = 'bubbles-v2-3';
// Cache the entry page and its imports even on the first visit, before the worker controls the tab.
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/badge-72.png'];

const assets = new URL('assets/', self.registration.scope).href;
const files = /* build files */ [];

self.addEventListener('install', (e) => {
  // If the new shell can't be cached, leave the working offline version active.
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const entry = files.filter(name => /^(index|firebase|rolldown-runtime)-[\w-]+\.(js|css)$/.test(name));
    await cache.addAll([...SHELL, ...entry.map(name => new Request(assets + name, { cache: 'force-cache' }))]);
    await self.skipWaiting();
  })());
});

async function pruneAssets() {
  if (!files.length) return;
  const cache = await caches.open(CACHE);
  const page = await cache.match('./index.html');
  const html = await page?.text();
  // A CDN can briefly serve mixed versions. Wait for a matching shell.
  if (!html || !files.some(name => /^index-.*\.js$/.test(name) && html.includes('assets/' + name))) return;
  const manifest = './.cached-assets';
  const previous = await cache.match(manifest);
  const current = files.map(name => assets + name);
  const keep = new Set(current);
  // Give tabs finishing a call or upload one release to switch over.
  if (previous) for (const url of await previous.json()) keep.add(url);
  const stale = (await cache.keys()).filter(({ url }) => {
    if (url.startsWith(assets)) return !keep.has(url);
    return url.startsWith(self.registration.scope + '?') || url.startsWith(self.registration.scope + 'index.html?');
  });
  await Promise.all(stale.map(req => cache.delete(req)));
  await cache.put(manifest, new Response(JSON.stringify(current)));
}

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('bubbles-v2-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    await pruneAssets().catch(() => {});
  })());
});

// Vite gives changed assets new URLs. Reuse those files immediately, but
// revalidate the entry page and never store timestamped version polls.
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
        // A launch parameter doesn't need its own copy of the same HTML.
        const key = req.mode === 'navigate' ? new URL(req.url.split('?')[0]) : req;
        save = cache.put(key, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      const fallback = await cache?.match(req, { ignoreSearch: true });
      if (fallback) return fallback;
      if (req.mode === 'navigate') return (await cache?.match('./index.html')) || Response.error();
      throw err;
    }
  })();
  // A flaky connection can take many seconds to fail. On ordinary launches
  // give the network a head start, then open the saved page if the network stalls.
  // Explicit reloads (including an app update) still ask for the latest page.
  if (req.mode === 'navigate' && req.cache === 'default' &&
      [self.registration.scope, self.registration.scope + 'index.html'].includes(req.url.split('?')[0])) {
    e.respondWith((async () => {
      let timer;
      const timeout = new Promise(resolve => { timer = setTimeout(resolve, 1200); });
      const result = await Promise.race([response, timeout]).finally(() => clearTimeout(timer));
      if (result && result.status < 500) return result;
      const cached = await caches.match('./index.html', { cacheName: CACHE }).catch(() => null);
      return cached || response;
    })());
  } else {
    e.respondWith(response);
  }
  e.waitUntil(response.then(() => save, () => {}));
});

// ---------- background push (Firebase Cloud Messaging) ----------
// The Cloud Function sends data-only FCM messages. We read the push ourselves instead of
// loading the Firebase SDK here, because iPhone (Safari) requires a visible notification
// for every push and turns push off for apps that skip one. Chrome forgives a skipped
// push now and then, so there we stay quiet while Bubbles is on screen (the page already
// shows a banner for the new message).
const SAFARI = /Safari/.test(self.navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(self.navigator.userAgent);

self.addEventListener('push', (e) => {
  let payload = {};
  try { payload = e.data ? e.data.json() : {}; } catch { payload = { data: { body: e.data?.text() } }; }
  const d = payload.data || payload.notification || payload;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const onScreen = wins.some((w) => w.visibilityState === 'visible' && w.focused);
    if (onScreen && !SAFARI) return;
    await self.registration.showNotification(d.title || 'New message', {
      body: d.body || '',
      icon: d.icon || './icons/icon-192.png',
      badge: './icons/badge-72.png',
      tag: d.chatId || 'bubbles',
      renotify: true,
      data: { chatId: d.chatId, messageId: d.messageId },
    });
    // The home-screen icon shows a dot until Bubbles opens and sets the real unread count.
    if (!onScreen) self.navigator.setAppBadge?.().catch(() => {});
  })());
});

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
