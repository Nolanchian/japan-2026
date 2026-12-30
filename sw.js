const SHELL = 'shell-v72', ASSET = 'asset-v1', TILE = 'tile-v1';
const FILES = ['./', 'index.html', 'near.html', 'style.css', 'app.js', 'map.js', 'store.js', 'place.js', 'landmarks.js', 'weather.js', 'snow.js', 'rail.js', 'rail.json', 'stops.json', 'kanji.json', 'trip-data.json', 'manifest.json',
  'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/photoswipe.esm.min.js', 'vendor/photoswipe.css', 'vendor/confetti.js', 'vendor/number-flow.js',
  ...['sun', 'partly', 'cloud', 'fog', 'rain', 'storm', 'snow'].map(k => `vendor/weather/${k}.svg`), 'fonts/outfit-latin-wght-normal.woff2', 'fonts/noto-serif-tc-subset.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'images/plane.webp', 'images/shadow.webp', 'images/ride.bin'];
const TILE_HOSTS = ['cyberjapandata.gsi.go.jp', 'gibs.earthdata.nasa.gov', 'tiles.mapterhorn.com', 'wmts.nlsc.gov.tw'];
const IMAGE_HOSTS = ['thumb.wikimedia.org', 'upload.wikimedia.org'];
const TILE_LIMIT = 2500;

self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (![SHELL, ASSET, TILE].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

async function cacheFirst(name, req) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}
// 山區常沒訊號，看過的地圖要留著
async function trimTiles() {
  const cache = await caches.open(TILE), keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - TILE_LIMIT))) await cache.delete(k);
}
async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('./'));
    if (hit) return hit;
    throw err;
  }
}
let tileCount = 0;
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (TILE_HOSTS.includes(url.hostname)) {
    if (++tileCount % 200 === 0) e.waitUntil(trimTiles());
    e.respondWith(cacheFirst(TILE, e.request));
  } else if (IMAGE_HOSTS.includes(url.hostname)) e.respondWith(cacheFirst(ASSET, e.request));
  else if (url.origin === location.origin) e.respondWith(/\/(vendor|fonts|icons)\//.test(url.pathname) ? cacheFirst(SHELL, e.request) : networkFirst(e.request));
});
