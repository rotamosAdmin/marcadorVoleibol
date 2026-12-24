// `service worker` de la web (`web-sin-conexion`, D2): abre la página sin conexión. Escrito a mano y sin
// dependencias. Al compilar, `vite.config.ts` lo publica como `sw.js` con `self.__VOLLEYSCORE_BUILD__`
// delante: la versión de la caché y los ficheros que se guardan (`assets/` y los iconos), relativos a la raíz.

const BUILD = self.__VOLLEYSCORE_BUILD__ ?? { version: 'dev', files: [] };
const CACHE_PREFIX = 'volleyscore-';
const CACHE_NAME = CACHE_PREFIX + BUILD.version;
/** Lo que espera una navegación a la red antes de abrir la copia guardada. */
const NETWORK_TIMEOUT_MS = 3000;

/** La página: `index.html`, en la raíz del alcance. */
const pageUrl = () => new URL('./', self.registration.scope).href;

self.addEventListener('install', (event) => {
  // Sin `skipWaiting`: la versión nueva espera a que la página la active (D3).
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(
        [pageUrl(), ...BUILD.files.map((path) => new URL(path, self.registration.scope).href)].map(
          // Sin la caché HTTP: la copia tiene que ser la de esta compilación.
          (url) => new Request(url, { cache: 'reload' }),
        ),
      ),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'activate-update') void self.skipWaiting();
});

/**
 * Qué hacer con una petición: `page`, red con tiempo límite y, si falla, la página guardada; `asset`
 * (`assets/` y los iconos), de la caché y, si no está, de la red; `null`, no se toca (otra web,
 * `/api/*`, lo que no es `GET`).
 */
function strategyFor(request) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return null;
  const path = url.pathname.slice(scope.pathname.length);
  if (path === 'api' || path.startsWith('api/')) return null;
  if (request.mode === 'navigate') return 'page';
  if (path.startsWith('assets/') || BUILD.files.includes(path)) return 'asset';
  return null;
}

self.addEventListener('fetch', (event) => {
  const strategy = strategyFor(event.request);
  if (strategy === 'page') event.respondWith(page(event.request));
  else if (strategy === 'asset') event.respondWith(asset(event.request));
});

async function page(request) {
  const network = fetch(request);
  // Si la red falla después del tiempo límite, que no quede como error sin atender.
  network.catch(() => undefined);
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), NETWORK_TIMEOUT_MS);
  });
  try {
    const response = await Promise.race([network.catch(() => null), timeout]);
    if (response) return response;
  } finally {
    clearTimeout(timer);
  }
  const saved = await caches.match(pageUrl(), { cacheName: CACHE_NAME, ignoreVary: true });
  // Sin copia (aún no se ha instalado), lo que diga la red, aunque tarde.
  return saved ?? network;
}

async function asset(request) {
  // `ignoreVary`: el `<script crossorigin>` manda `Origin` y la copia se guardó sin él; un servidor con
  // `Vary: Origin` la dejaría sin usar. La huella del nombre ya dice qué fichero es.
  const saved = await caches.match(request, { cacheName: CACHE_NAME, ignoreVary: true });
  return saved ?? fetch(request);
}
