/* Munchoq sxema: lets the installed app open without internet.
   The app files are served from the cache at once and refreshed in the background,
   so a new version shows up the next time the app is opened.
   When the files change, raise VERSION so phones fetch them all again. */
const VERSION = 'munchoq-v1';
const FONTS = 'munchoq-fonts';
const ROOT = new URL('./', self.location).href;
const ASSETS = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { e.respondWith(font(e)); return; }
  if (url.origin !== self.location.origin) return;
  e.respondWith(shell(e));
});

async function shell(e) {
  const req = e.request, nav = req.mode === 'navigate';
  const cache = await caches.open(VERSION);
  const key = nav ? ROOT : req.url;
  const hit = await cache.match(key, { ignoreSearch: true });
  const refresh = fetch(key, { cache: 'no-cache' }).then(async res => {
    if (res.ok && !res.redirected) await cache.put(key, res.clone());
    return res;
  });
  if (hit) { e.waitUntil(refresh.catch(() => {})); return hit; }
  if (nav) { refresh.catch(() => {}); return fetch(req).catch(() => cache.match(ROOT)); }
  return refresh;
}

async function font(e) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(e.request);
  if (hit) return hit;
  try {
    const res = await fetch(e.request);
    if (res.ok || res.type === 'opaque') e.waitUntil(cache.put(e.request, res.clone()));
    return res;
  } catch (er) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}
