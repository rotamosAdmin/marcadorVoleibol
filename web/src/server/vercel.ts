// Adaptador de Vercel: lo único que depende de la plataforma. Da las credenciales de Upstash (las pone
// la integración del Marketplace), el origen de cada petición y el registro de errores. Se empaqueta
// en `api/_lib/server.mjs` (`npm run build:api`) y cada fichero de `api/` reexporta `handle` con los
// métodos de su ruta.
import { Redis } from '@upstash/redis';
import { liveApi, type Client, type LiveApi } from './live-api';
import { route } from './live-router';
import { networkOf } from './rate-limits';
import { redisStore } from './redis-store';
import { upstashLimits } from './upstash-limits';

let api: LiveApi | undefined;

function liveApiFromEnv(): LiveApi {
  if (api) return api;
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('Faltan KV_REST_API_URL y KV_REST_API_TOKEN.');
  api = liveApi({
    // El almacén compara los valores guardados tal cual; los límites esperan la conversión por defecto.
    store: redisStore(new Redis({ url, token, automaticDeserialization: false })),
    limits: upstashLimits(new Redis({ url, token })),
  });
  return api;
}

/**
 * La red de quien llama. Vercel pone en `x-real-ip` la IP desde la que llega la conexión y sustituye
 * lo que traiga la petición, así que no se puede inventar. En otra plataforma esta cabecera la puede
 * poner quien llama: hay que usar la que garantice esa plataforma.
 */
export function clientOf(request: Request): Client {
  return { origin: networkOf(request.headers.get('x-real-ip') ?? 'unknown') };
}

export const handle = (request: Request): Promise<Response> =>
  route(liveApiFromEnv, request, clientOf(request));
