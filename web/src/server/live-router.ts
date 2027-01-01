// La única tabla de rutas de la API. La usan las funciones de Vercel (`vercel.ts`), `npm run dev`
// (`dev-api.ts`) y las pruebas; los ficheros de `api/` existen solo porque Vercel quiere uno por ruta.
import { preflight, type Client, type LiveApi } from './live-api';

type Handler = (
  api: LiveApi,
  request: Request,
  client: Client,
  ...params: readonly string[]
) => Promise<Response> | Response;

const ROUTES: readonly {
  readonly pattern: RegExp;
  readonly methods: Readonly<Record<string, Handler>>;
}[] = [
  { pattern: /^\/api\/matches\/?$/, methods: { POST: (api, request, client) => api.createMatch(request, client) } },
  {
    pattern: /^\/api\/matches\/([^/]+)\/?$/,
    methods: {
      GET: (api, request, client, id) => api.checkMatch(request, client, id),
      PUT: (api, request, client, id) => api.sendMatch(request, client, id),
      DELETE: (api, request, client, id) => api.deleteMatch(request, client, id),
    },
  },
  {
    pattern: /^\/api\/matches\/([^/]+)\/control\/?$/,
    methods: { POST: (api, request, client, id) => api.takeControl(request, client, id) },
  },
  {
    pattern: /^\/api\/partner\/matches\/?$/,
    methods: { POST: (api, request) => api.createPartnerMatch(request) },
  },
  {
    pattern: /^\/api\/partner\/matches\/([^/]+)\/?$/,
    methods: { GET: (api, request, _client, id) => api.readPartnerMatch(request, id) },
  },
  {
    pattern: /^\/api\/live\/([^/]+)\/?$/,
    methods: { GET: (api, request, client, code) => api.readSummary(request, client, code), OPTIONS: preflight },
  },
  {
    pattern: /^\/api\/log\/([^/]+)\/?$/,
    methods: { GET: (api, request, client, code) => api.readLog(request, client, code), OPTIONS: preflight },
  },
  {
    pattern: /^\/api\/logo\/([^/]+)\/([^/]+)\/?$/,
    methods: {
      GET: (api, request, client, code = '', team = '') => api.readLogo(request, client, code, team),
      OPTIONS: preflight,
    },
  },
];

/** La respuesta de la ruta que corresponda: 404 si no hay ninguna y 405 si no admite el método. */
export async function routeLiveApi(api: LiveApi, request: Request, client: Client): Promise<Response> {
  const path = new URL(request.url).pathname;
  for (const { pattern, methods } of ROUTES) {
    const match = pattern.exec(path);
    if (!match) continue;
    const handle = Object.hasOwn(methods, request.method) ? methods[request.method] : undefined;
    if (!handle) {
      return error(405, 'method_not_allowed', { Allow: Object.keys(methods).join(', ') });
    }
    // Un segmento que no se puede decodificar es un código o id sin forma válida: 404 en las lecturas
    // y 403 en las de edición, como cualquier otro.
    return handle(api, request, client, ...match.slice(1).map((segment) => safeDecode(segment) ?? ''));
  }
  return error(404, 'not_found');
}

/**
 * `routeLiveApi` sin dejar escapar un fallo inesperado (sin base de datos, cuota agotada): responde
 * 503 `unavailable` y lo registra con `log`. `api` se pide dentro, para que también se capture que
 * falten las credenciales.
 */
export async function route(
  api: () => LiveApi,
  request: Request,
  client: Client,
  log: (message: string) => void = console.error,
): Promise<Response> {
  try {
    return await routeLiveApi(api(), request, client);
  } catch (failure) {
    log(`${request.method} ${new URL(request.url).pathname}: ${describeError(failure)}`);
    return error(503, 'unavailable');
  }
}

/** `decodeURIComponent` que devuelve `null` en vez de lanzar con un `%` mal escrito. */
export function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch (failure) {
    if (failure instanceof URIError) return null;
    throw failure;
  }
}

/**
 * Nombre y mensaje del error, sin datos de la petición. `@upstash/redis` añade al mensaje
 * `, command was: […]` con el comando entero: el partido y el registro de edición.
 */
export function describeError(failure: unknown): string {
  if (!(failure instanceof Error)) return 'Error';
  const message = failure.message.split(', command was:')[0];
  return message ? `${failure.name}: ${message}` : failure.name;
}

function error(status: number, code: string, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error: code }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}
