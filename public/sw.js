// Vite completa el manifiesto con los nombres de archivo de esta compilación.
const CACHE_NAME = 'laparada-cache-v3-__VERSION__-r2';
const STATIC_PRECACHE = [
  // Cloudflare devuelve 308 en /index.html. El navegador exige una respuesta final al recargar sin red.
  '/', '/manifest.webmanifest', '/favicon-32.png', '/logo-96.jpg', '/logo-192.jpg',
  /* BUNDLE */
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Si la descarga falla se conserva el worker anterior.
    await cache.addAll(STATIC_PRECACHE.map(path => new Request(path, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('laparada-cache-') && n !== CACHE_NAME)
      .map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cached = await (await caches.open(CACHE_NAME)).match('/', { ignoreVary: true });
      return cached || new Response('Sin conexión. Vuelve a abrir La Parada cuando recuperes Internet.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }));
  } else if (url.pathname.startsWith('/assets/') || STATIC_PRECACHE.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreVary: true });
      return cached || fetch(request);
    })());
  }
});
