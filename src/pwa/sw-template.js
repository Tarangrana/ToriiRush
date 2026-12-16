// Torii Rush service worker: offline play and updates for the installed app.
//
// This is a template. `npm run build` (the serviceWorker plugin in vite.config.ts) writes the
// real dist/sw.js from it, filling in CACHE and PRECACHE with the build's files and a hash of
// their contents. A new build of the game therefore means a new sw.js, which the browser notices
// and installs in the background; the game then offers "Restart" (src/pwa/pwa.ts).
const CACHE = 'torii-rush-__HASH__';
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  // Fetch every file fresh (not from the HTTP cache), so the new version is complete offline.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))));
  // No skipWaiting() here: a new version waits until the player taps Restart or closes the app,
  // so it never swaps in under a running level.
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Drop the files of older versions.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('torii-rush-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // The game is a single page: every navigation (with ?level=12 or not) gets the cached page.
      const hit = req.mode === 'navigate' ? await cache.match('./index.html') : await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    })(),
  );
});
