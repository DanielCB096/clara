const CACHE_NAME = 'clara-shell-v22';
const APP_SHELL = [
  './',
  './index.html',
  './offline.html',
  './styles.css',
  './core.js',
  './storage.js',
  './cloud.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './vuelos/gdl-lax-volaris-2pax.png',
  './vuelos/lax-nrt-zipair-singapore-2pax.png',
];

self.addEventListener('install', (event) => {
  // No se activa solo: espera a que la persona pulse "Actualizar" para que
  // HTML y JS cambien juntos y no queden versiones mezcladas.
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // La configuración de la nube se lee siempre de la red (no se cachea).
  if (url.pathname.endsWith('/cloud-config.json')) return;

  if (request.mode === 'navigate') {
    // La navegaciÃ³n tambiÃ©n sale de la cachÃ©: la app siempre carga un shell
    // consistente. La actualizaciÃ³n se ofrece con un aviso explÃ­cito.
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
            return response;
          })
          .catch(async () => {
            return (
              (await caches.match('./offline.html')) ||
              new Response('Clara no estÃ¡ disponible sin conexiÃ³n.', {
                status: 503,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
              })
            );
          });
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

