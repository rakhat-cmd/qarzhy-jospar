/* Нұсқаны әр деплойда көтер: браузер sw.js өзгергенін көріп, жаңа файлдарды фонда жүктейді */
const CACHE = 'jinaq-v12';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'fonts/inter-latin.woff2', 'fonts/inter-cyrillic.woff2', 'fonts/inter-cyrillic-ext.woff2', 'fonts/inter-tenge.woff2'];

self.addEventListener('install', e => {
  // cache: 'reload' — GitHub Pages-тің 10 минуттық HTTP-кэшін айналып өтеміз
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // rakhat-cmd.github.io-да басқа жобалар да бар: тек өз кэшімізді тазалаймыз
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('jinaq-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
/* Кэш бірінші: қосымша желіні күтпей ашылады. Жаңа нұсқа CACHE ауысқанда келеді. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(key, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(req);
    // Телефон орын босатып, кэшті тазалап жіберген болса, орнын қайта толтырамыз: келесіде желісіз де ашылады
    if (r.ok) c.put(key, r.clone()).catch(() => {});
    return r;
  }));
});
