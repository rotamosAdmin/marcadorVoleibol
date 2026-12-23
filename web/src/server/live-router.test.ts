import { errors } from '@upstash/redis';
import { beforeEach, describe, expect, it } from 'vitest';
import { clientOfSocket } from './dev-api';
import { liveApi, type LiveApi } from './live-api';
import { describeError, route, routeLiveApi, safeDecode } from './live-router';
import { Clock, MemoryLimits, MemoryStore } from './memory-store';
import { clientOf } from './vercel';

const BASE = 'https://volleyscore.test';
const CLIENT = { origin: '1.2.3.4' };

let api: LiveApi;
let logged: string[];

beforeEach(() => {
  const clock = new Clock();
  api = liveApi({ store: new MemoryStore(clock), limits: new MemoryLimits(clock) });
  logged = [];
});

const call = (method: string, path: string, failing?: unknown) =>
  route(
    () => {
      if (failing) throw failing;
      return api;
    },
    new Request(BASE + path, { method }),
    CLIENT,
    (message) => logged.push(message),
  );

describe('rutas', () => {
  it('un método no permitido da 405 con los que sí lo están', async () => {
    const response = await call('PATCH', '/api/matches/abc');
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, PUT, DELETE');
    expect((await call('GET', '/api/matches')).status).toBe(405);
  });

  it('una ruta que no existe da 404', async () => {
    expect((await call('GET', '/api/otra')).status).toBe(404);
  });

  it('las lecturas por código admiten la consulta previa de CORS', async () => {
    const response = await call('OPTIONS', '/api/live/ABCDEF');
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET');
  });

  it('un % mal escrito responde como un código o id que no existe, sin registrar un error', async () => {
    expect((await call('GET', '/api/live/%E0')).status).toBe(404);
    expect((await call('GET', '/api/log/%E0')).status).toBe(404);
    expect((await call('PUT', '/api/matches/%E0')).status).toBe(403);
    expect((await call('POST', '/api/matches/%E0/control')).status).toBe(403);
    expect(logged).toEqual([]);
  });

  it('decodifica los segmentos sin lanzar', () => {
    expect(safeDecode('ABC%20DEF')).toBe('ABC DEF');
    expect(safeDecode('%E0')).toBeNull();
  });

  it('routeLiveApi también da 405 sin envoltorio', async () => {
    const response = await routeLiveApi(api, new Request(`${BASE}/api/live/ABCDEF`, { method: 'DELETE' }), CLIENT);
    expect(response.status).toBe(405);
  });
});

describe('fallos inesperados', () => {
  it('responden 503 y se registran sin el comando de Upstash', async () => {
    const failure = new errors.UpstashError(
      'ERR max requests limit exceeded, command was: ["evalsha","abc",3,"live:edit:x","{\\"keyHash\\":\\"secreto\\"}"]',
    );
    const response = await call('GET', '/api/live/ABCDEF', failure);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'unavailable' });
    expect(logged).toEqual(['GET /api/live/ABCDEF: UpstashError: ERR max requests limit exceeded']);
  });

  it('describen el error por su nombre y su mensaje', () => {
    expect(describeError(new Error('Faltan KV_REST_API_URL y KV_REST_API_TOKEN.'))).toBe(
      'Error: Faltan KV_REST_API_URL y KV_REST_API_TOKEN.',
    );
    expect(describeError(new TypeError(''))).toBe('TypeError');
    expect(describeError('texto')).toBe('Error');
  });
});

describe('origen de quien llama', () => {
  it('en Vercel sale de x-real-ip, sin hacer caso de otras cabeceras', () => {
    const request = new Request(BASE, { headers: { 'x-real-ip': '2001:db8:1:2::5', 'x-forwarded-for': '9.9.9.9' } });
    expect(clientOf(request)).toEqual({ origin: '2001:db8:1:2::/64' });
    expect(clientOf(new Request(BASE, { headers: { 'x-forwarded-for': '9.9.9.9' } }))).toEqual({ origin: 'unknown' });
  });

  it('en npm run dev sale de la conexión', () => {
    expect(clientOfSocket('::ffff:127.0.0.1')).toEqual({ origin: '127.0.0.1' });
    expect(clientOfSocket(undefined)).toEqual({ origin: 'unknown' });
  });

  it('una cabecera inventada no salta los límites', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) {
      const request = new Request(`${BASE}/api/live/ABCDEF`, {
        headers: { 'x-real-ip': '5.5.5.5', 'x-forwarded-for': `10.0.0.${i}` },
      });
      statuses.push((await routeLiveApi(api, request, clientOf(request))).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });
});
