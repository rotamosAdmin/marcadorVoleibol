import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CODE = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf-8');
const SCOPE = 'https://marcador.rotamos.es/';
const BUILD = { version: 'v2', files: ['assets/main-abc.js', 'assets/main-abc.css', 'favicon.png'] };

type Listener = (event: FakeEvent) => void;

interface FakeEvent {
  readonly request?: Request;
  readonly data?: unknown;
  respondWith?: (response: Promise<Response>) => void;
  waitUntil?: (work: Promise<unknown>) => void;
}

/** Ejecuta `service-worker.js` con un `self`, `caches` y `fetch` de mentira. */
function loadWorker(options: { readonly fetch: (request: Request) => Promise<Response> }) {
  const listeners = new Map<string, Listener>();
  const stores = new Map<string, Map<string, Response>>();
  const skipWaiting = vi.fn(async () => undefined);
  const claim = vi.fn(async () => undefined);
  const self = {
    __VOLLEYSCORE_BUILD__: BUILD,
    registration: { scope: SCOPE },
    clients: { claim },
    skipWaiting,
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
  };
  const open = (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return store;
  };
  const caches = {
    open: async (name: string) => {
      const store = open(name);
      return {
        addAll: async (requests: Request[]) => {
          for (const request of requests) store.set(request.url, await options.fetch(request));
        },
      };
    },
    // Sin `ignoreVary` no encontraría las copias: la página pide `assets/` con `Origin` y se guardaron sin él.
    match: async (request: Request | string, { cacheName, ignoreVary }: { cacheName: string; ignoreVary?: boolean }) =>
      ignoreVary ? stores.get(cacheName)?.get(typeof request === 'string' ? request : request.url)?.clone() : undefined,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  new Function('self', 'caches', 'fetch', CODE)(self, caches, options.fetch);

  const dispatch = async (type: string, event: FakeEvent) => {
    let work: Promise<unknown> | undefined;
    let response: Promise<Response> | undefined;
    listeners.get(type)!({
      ...event,
      waitUntil: (promise) => (work = promise),
      respondWith: (promise) => (response = promise),
    });
    await work;
    return response;
  };
  return {
    stores,
    skipWaiting,
    claim,
    install: () => dispatch('install', {}),
    activate: () => dispatch('activate', {}),
    message: (data: unknown) => dispatch('message', { data }),
      /** `undefined` si el `service worker` deja la petición al navegador. */
    fetch: (request: Request) => dispatch('fetch', { request }),
  };
}

function navigation(url: string): Request {
  // `Request` no deja crear navegaciones: se imita lo que mira el `service worker`.
  return { url, method: 'GET', mode: 'navigate' } as Request;
}

const text = (response: Response | undefined) => response?.text();

describe('service-worker.js', () => {
  let network: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;

  beforeEach(() => {
    network = vi.fn(async (request: Request) => new Response(`red ${new URL(request.url).pathname}`));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('al instalar guarda la página y los ficheros de la compilación, sin la caché HTTP', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.install();

    expect([...worker.stores.get('volleyscore-v2')!.keys()]).toEqual([
      SCOPE,
      `${SCOPE}assets/main-abc.js`,
      `${SCOPE}assets/main-abc.css`,
      `${SCOPE}favicon.png`,
    ]);
    expect(network.mock.calls.every(([request]) => request.cache === 'reload')).toBe(true);
    // La versión nueva espera a que la página la active.
    expect(worker.skipWaiting).not.toHaveBeenCalled();
  });

  it('pasa a la versión nueva solo cuando la página lo pide', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.message({ type: 'otra-cosa' });
    expect(worker.skipWaiting).not.toHaveBeenCalled();
    await worker.message({ type: 'activate-update' });
    expect(worker.skipWaiting).toHaveBeenCalledOnce();
  });

  it('al activarse borra las cachés de versiones anteriores y no las de otros', async () => {
    const worker = loadWorker({ fetch: network });
    worker.stores.set('volleyscore-v1', new Map());
    worker.stores.set('otra-cosa', new Map());
    await worker.install();
    await worker.activate();

    expect([...worker.stores.keys()].sort()).toEqual(['otra-cosa', 'volleyscore-v2']);
    expect(worker.claim).toHaveBeenCalledOnce();
  });

  it('una navegación va a la red si responde', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.install();
    network.mockResolvedValue(new Response('versión publicada'));
    expect(await text(await worker.fetch(navigation(`${SCOPE}#/anotar`)))).toBe('versión publicada');
  });

  it('sin red, una navegación abre la página guardada', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.install();
    network.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await text(await worker.fetch(navigation(SCOPE)))).toBe('red /');
    expect(network).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'navigate' }));
  });

  it('si la red tarda más de 3 s, abre la página guardada', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.install();
    vi.useFakeTimers();
    network.mockImplementation(() => new Promise(() => undefined));
    const response = worker.fetch(navigation(SCOPE));
    await vi.advanceTimersByTimeAsync(2999);
    let done = false;
    void response.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await text(await response)).toBe('red /');
  });

  it('sin copia guardada, una navegación espera a la red', async () => {
    const worker = loadWorker({ fetch: network });
    vi.useFakeTimers();
    let answer!: (response: Response) => void;
    network.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const response = worker.fetch(navigation(SCOPE));
    await vi.advanceTimersByTimeAsync(5000);
    answer(new Response('tarde'));
    expect(await text(await response)).toBe('tarde');
  });

  it('los ficheros de assets/ y los iconos salen de la caché', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.install();
    network.mockClear();
    network.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await text(await worker.fetch(new Request(`${SCOPE}assets/main-abc.js`)))).toBe('red /assets/main-abc.js');
    expect(await text(await worker.fetch(new Request(`${SCOPE}favicon.png`)))).toBe('red /favicon.png');
    expect(network).not.toHaveBeenCalled();
  });

  it('un fichero de assets/ que no está guardado se pide a la red', async () => {
    const worker = loadWorker({ fetch: network });
    await worker.install();
    expect(await text(await worker.fetch(new Request(`${SCOPE}assets/main-nuevo.js`)))).toBe('red /assets/main-nuevo.js');
  });

  it.each([
    ['la API', new Request(`${SCOPE}api/live/abc`)],
    ['la API, al navegar', navigation(`${SCOPE}api/live/abc`)],
    ['lo que no es GET', new Request(`${SCOPE}assets/main-abc.js`, { method: 'POST' })],
    ['otra web', new Request('https://example.com/assets/main-abc.js')],
    ['otros ficheros', new Request(`${SCOPE}404.css`)],
  ])('no toca %s', async (_, request) => {
    const worker = loadWorker({ fetch: network });
    await worker.install();
    expect(await worker.fetch(request)).toBeUndefined();
  });
});
