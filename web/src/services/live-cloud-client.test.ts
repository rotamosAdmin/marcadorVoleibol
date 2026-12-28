import { describe, expect, it, vi } from 'vitest';
import { newEditKey, toCloudMatch } from '../domain/live-cloud';
import { createLiveMatch } from '../domain/live-match';
import { fromCloudRecord, scorePoint } from '../domain/live-match';
import { liveApi } from '../server/live-api';
import { routeLiveApi } from '../server/live-router';
import { Clock, MemoryLimits, MemoryStore } from '../server/memory-store';
import { LiveCloudClient } from './live-cloud-client';

const DEVICE = '11111111-1111-4111-8111-111111111111';

const client = (respond: () => Response | Promise<Response>) =>
  new LiveCloudClient(async () => respond(), 'https://volleyscore.test');

describe('leer el resumen público', () => {
  it('un código que no existe o ha caducado', async () => {
    const result = await client(() => new Response('{"error":"not_found"}', { status: 404 })).readSummary('ABCDEF');
    expect(result).toEqual({ kind: 'missing' });
  });

  it('sin red', async () => {
    const result = await client(() => Promise.reject(new TypeError('Failed to fetch'))).readSummary('ABCDEF');
    expect(result).toEqual({ kind: 'offline' });
  });

  it.each([429, 500, 503])('el servidor responde %i: se reintenta', async (status) => {
    const result = await client(() => new Response('{}', { status })).readSummary('ABCDEF');
    expect(result).toEqual({ kind: 'unavailable' });
  });

  it('una respuesta que no es un resumen no se dibuja', async () => {
    expect(await client(() => new Response('<html>')).readSummary('ABCDEF')).toEqual({ kind: 'unavailable' });
    expect(await client(() => new Response('{"hola":1}')).readSummary('ABCDEF')).toEqual({ kind: 'unavailable' });
  });

  it('no envía credenciales ni cabeceras que obliguen a un preflight', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    await new LiveCloudClient(async (url, init) => {
      seen = { url, init };
      return new Response('{}', { status: 404 });
    }, 'https://volleyscore.test').readSummary('ABCDEF');
    expect(seen?.url).toBe('https://volleyscore.test/api/live/ABCDEF');
    expect(seen?.init.headers).toBeUndefined();
  });
});

describe('leer el registro para importarlo', () => {
  const match = toCloudMatch(
    createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
    }),
  );

  it('devuelve el registro validado, sin credenciales', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const result = await new LiveCloudClient(async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ code: 'ABC234', match: { ...match, extra: 1 } }));
    }, 'https://volleyscore.test').readLog('ABC234');
    expect(result).toEqual({ kind: 'record', record: { code: 'ABC234', match } });
    expect(seen?.url).toBe('https://volleyscore.test/api/log/ABC234');
    expect(seen?.init.headers).toBeUndefined();
  });

  it('un código que no existe o ha caducado', async () => {
    expect(await client(() => new Response('{}', { status: 404 })).readLog('ABCDEF')).toEqual({ kind: 'missing' });
  });

  it('sin red', async () => {
    const result = await client(() => Promise.reject(new TypeError('Failed to fetch'))).readLog('ABCDEF');
    expect(result).toEqual({ kind: 'offline' });
  });

  it.each([
    ['límite de consultas', new Response('{}', { status: 429 })],
    ['no es JSON', new Response('<html>')],
    ['no es un registro', new Response('{"code":"ABCDEF"}')],
    ['el registro no es válido', new Response(JSON.stringify({ code: 'ABCDEF', match: { ...match, events: [] } }))],
  ])('%s', async (_, response) => {
    expect(await client(() => response).readLog('ABCDEF')).toEqual({ kind: 'unavailable' });
  });
});

describe('borrar de la nube', () => {
  it('envía el secreto y el dispositivo', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const result = await new LiveCloudClient(async (url, init) => {
      seen = { url, init };
      return new Response(null, { status: 204 });
    }, 'https://volleyscore.test').deleteMatch('id-1', 'secreto', 'dispositivo');
    expect(result).toEqual({ kind: 'deleted' });
    expect(seen?.url).toBe('https://volleyscore.test/api/matches/id-1');
    expect(seen?.init.method).toBe('DELETE');
    expect(seen?.init.headers).toMatchObject({ 'X-Edit-Key': 'secreto' });
    expect(JSON.parse(String(seen?.init.body))).toEqual({ deviceId: 'dispositivo' });
  });

  it('sin el control o sin el partido', async () => {
    expect(await client(() => new Response('{}', { status: 403 })).deleteMatch('id', 'k', 'd')).toEqual({
      kind: 'forbidden',
    });
  });

  it('sin red', async () => {
    const result = await client(() => Promise.reject(new TypeError('Failed to fetch'))).deleteMatch('id', 'k', 'd');
    expect(result).toEqual({ kind: 'offline' });
  });

  it.each([429, 500, 503])('el servidor responde %i', async (status) => {
    expect(await client(() => new Response('{}', { status })).deleteMatch('id', 'k', 'd')).toEqual({
      kind: 'unavailable',
    });
  });
});

describe('comprobar un partido guardado (D6)', () => {
  it('pide la ruta de edición con el secreto, sin cuerpo', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const result = await new LiveCloudClient(async (url, init) => {
      seen = { url, init };
      return new Response('{"started":true}');
    }, 'https://volleyscore.test').checkMatch('id-1', 'secreto');
    expect(result).toEqual({ kind: 'exists', prepared: null });
    expect(seen?.url).toBe('https://volleyscore.test/api/matches/id-1');
    expect(seen?.init.method).toBe('GET');
    expect(seen?.init.headers).toEqual({ 'X-Edit-Key': 'secreto' });
    expect(seen?.init.body).toBeUndefined();
  });

  it('403: ya no está o el secreto no vale', async () => {
    expect(await client(() => new Response('{}', { status: 403 })).checkMatch('id', 'k')).toEqual({ kind: 'gone' });
  });

  it('una respuesta cortada no se sabe', async () => {
    expect(await client(() => new Response('{"star')).checkMatch('id', 'k')).toEqual({ kind: 'unknown' });
  });

  it.each([429, 500, 503])('%i no se sabe', async (status) => {
    expect(await client(() => new Response('{}', { status })).checkMatch('id', 'k')).toEqual({ kind: 'unknown' });
  });

  it('sin red no se sabe', async () => {
    const result = await client(() => Promise.reject(new TypeError('Failed to fetch'))).checkMatch('id', 'k');
    expect(result).toEqual({ kind: 'unknown' });
  });
});

describe('partido creado por la aplicación de un club', () => {
  it('un cliente que no lo distingue lo encuentra, toma el control y anota', async () => {
    const clock = new Clock();
    const token = 'credencial';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const tokenHash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const api = liveApi({
      store: new MemoryStore(clock),
      limits: new MemoryLimits(clock),
      partners: [{ name: 'cv-marea', tokenHash }],
    });
    const respond = (url: string, init: RequestInit) =>
      routeLiveApi(api, new Request(url, init), { origin: '1.2.3.4' });
    const id = crypto.randomUUID();
    const key = newEditKey();
    const created = await respond('https://volleyscore.test/api/partner/matches', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Edit-Key': key },
      body: JSON.stringify({ id, teams: { A: { name: 'CV Marea' }, B: { name: 'CV Norte' } }, bestOf: 5 }),
    });
    expect(created.status).toBe(201);

    const cloud = new LiveCloudClient(respond, 'https://volleyscore.test');
    expect(await cloud.checkMatch(id, key)).toMatchObject({ kind: 'exists' });
    const taken = await cloud.takeControl(id, key, DEVICE);
    if (taken.kind !== 'taken') throw new Error(taken.kind);
    const match = scorePoint(fromCloudRecord(id, key, taken.record), 'B');
    expect(await cloud.send(match, DEVICE)).toMatchObject({ kind: 'saved', revision: 2 });
    expect(await cloud.checkMatch(id, key)).toEqual({ kind: 'exists', prepared: null });
  });
});

describe('partido demasiado grande (D7)', () => {
  it('413 es un rechazo que no se reintenta', async () => {
    const match = createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    });
    const tooLarge = client(() => new Response('{"error":"too-large"}', { status: 413 }));
    expect(await tooLarge.send(match, DEVICE)).toEqual({ kind: 'rejected', reason: 'too-large' });
    expect(await tooLarge.create(match, DEVICE)).toEqual({ kind: 'rejected', reason: 'too-large' });
  });
});

describe('una red que no responde', () => {
  // Un `fetch` que ni responde ni falla, como una wifi colgada: solo termina si se cancela la petición.
  const hung = (_url: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    });
  const slow = () => new LiveCloudClient(hung, 'https://volleyscore.test', 20);

  it('al leer se da por sin conexión', async () => {
    expect(await slow().readSummary('ABCDEF')).toEqual({ kind: 'offline' });
    expect(await slow().readLog('ABCDEF')).toEqual({ kind: 'offline' });
  });

  it('al enviar es un fallo que se reintenta', async () => {
    const match = createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    });
    expect(await slow().send(match, DEVICE)).toEqual({ kind: 'failed' });
    expect(await slow().create(match, DEVICE)).toEqual({ kind: 'failed' });
    expect(await slow().takeControl(match.id, match.cloud.editKey, DEVICE)).toEqual({ kind: 'failed' });
    expect(await slow().deleteMatch(match.id, match.cloud.editKey, DEVICE)).toEqual({ kind: 'offline' });
  });

  it('cada petición lleva un tiempo límite de 10 segundos', async () => {
    const signals: AbortSignal[] = [];
    const watching = new LiveCloudClient(async (_url, init) => {
      if (init.signal) signals.push(init.signal);
      return new Response('{}', { status: 404 });
    });
    await watching.readSummary('ABCDEF');
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(false);
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await watching.readSummary('ABCDEF');
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });
});
