// オフライン対応：アプリ本体のファイルだけをキャッシュする（個人データは localStorage にあり、ここでは扱わない）。
const VERSION = 'belle-0.1.0';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/belle.css', './icons/icon.svg',
  './js/app.js', './js/core/money.js', './js/core/dates.js', './js/core/validate.js',
  './js/data/schema.js', './js/data/demo-seed.js', './js/data/store.js',
  './js/domain/ledger.js', './js/domain/review.js', './js/domain/records.js', './js/domain/cosmetics.js',
  './js/domain/consult.js', './js/domain/events.js', './js/domain/forecast.js', './js/domain/compare.js', './js/domain/entitlements.js',
  './js/services/advisor.js', './js/services/config.js',
  './js/ui/html.js', './js/ui/screens.js', './js/ui/sheets.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// 同一オリジンの GET のみ：ネットワーク優先、失敗時にキャッシュ（更新がすぐ反映されるように）
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
  );
});
