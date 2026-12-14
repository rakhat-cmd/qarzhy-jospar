/* Нұсқаны әр деплойда көтер — ескі кэш өшеді (Crystal сабағы) */
const CACHE = 'jinaq-v5';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'fonts/inter-latin.woff2', 'fonts/inter-cyrillic.woff2', 'fonts/inter-cyrillic-ext.woff2', 'fonts/inter-tenge.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
/* Желі бірінші (жаңа нұсқа бірден келеді), желі жоқ болса — кэш */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const same = new URL(req.url).origin === self.location.origin;
  e.respondWith(
    // өз файлдарымыз: HTTP-кэшті айналып, серверден тексеріп аламыз
    fetch(same ? new Request(req, { cache: 'no-cache' }) : req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('index.html')))
  );
});
