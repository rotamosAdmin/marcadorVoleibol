// API para las aplicaciones de los clubes (`integrar-con-rotamos`, grupo 1), por sus rutas.
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newEditKey, type CloudMatchRecord, type MatchCheck } from '../domain/live-cloud';
import { closeSet, createLiveMatch, fromCloudRecord, scorePoint, type LiveMatch } from '../domain/live-match';
import type { PartnerMatchLinks, PartnerMatchState } from '../domain/partner-match';
import { liveApi, MATCH_TTL_SECONDS, MAX_BODY_BYTES, type LiveApi } from './live-api';
import { routeLiveApi } from './live-router';
import { Clock, MemoryLimits, MemoryStore } from './memory-store';
import { parsePartners } from './partners';
import { LIMITS } from './rate-limits';
import { webUrlOf } from './vercel';

const BASE = 'https://volleyscore.test';
const DAY = 24 * 60 * 60 * 1000;
const DEVICE = '11111111-1111-4111-8111-111111111111';
const OTHER_DEVICE = '22222222-2222-4222-8222-222222222222';
const MAREA = 'credencial-de-marea';
const NORTE = 'credencial-de-norte';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const TOKENS = `cv-marea:${hash(MAREA)},cv-norte:${hash(NORTE)}`;

let clock: Clock;
let store: MemoryStore;
let limits: MemoryLimits;
let api: LiveApi;

const apiWith = (tokens: string | undefined) =>
  liveApi({ store, limits, partners: parsePartners(tokens), webUrl: BASE });

beforeEach(() => {
  clock = new Clock();
  store = new MemoryStore(clock);
  limits = new MemoryLimits(clock);
  api = apiWith(TOKENS);
});

interface Call {
  readonly token?: string | null;
  readonly key?: string | null;
  readonly body?: unknown;
  readonly origin?: string;
}

const call = (method: string, path: string, { token = null, key = null, body, origin = '1.2.3.4' }: Call = {}) => {
  const headers: Record<string, string> = {};
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  if (key !== null) headers['X-Edit-Key'] = key;
  const request = new Request(BASE + path, {
    method,
    headers,
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  return routeLiveApi(api, request, { origin });
};

const wanted = (over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID() as string,
  teams: { A: { name: 'CV Marea', color: '#0f766e' }, B: { name: 'CV Norte' } },
  bestOf: 5,
  ...over,
});
const create = (body: unknown, key: string, over: Call = {}) =>
  call('POST', '/api/partner/matches', { token: MAREA, key, body, ...over });
const read = (id: string, key: string, over: Call = {}) =>
  call('GET', `/api/partner/matches/${id}`, { token: MAREA, key, ...over });
const check = (id: string, key: string) => call('GET', `/api/matches/${id}`, { key });
const control = (id: string, key: string, deviceId: string, onlyIfUnstarted?: boolean) =>
  call('POST', `/api/matches/${id}/control`, { key, body: { deviceId, onlyIfUnstarted } });
const send = (match: LiveMatch, key: string, deviceId = DEVICE) =>
  call('PUT', `/api/matches/${match.id}`, { key, body: { deviceId, match } });

/** Crea un partido desde el club y devuelve sus datos. */
async function prepared(over: Record<string, unknown> = {}) {
  const body = wanted(over);
  const key = newEditKey();
  const response = await create(body, key);
  expect(response.status).toBe(201);
  return { id: body.id, key, links: (await response.json()) as PartnerMatchLinks };
}
/** `DEVICE` empieza a anotarlo. */
async function started(id: string, key: string): Promise<LiveMatch> {
  const response = await control(id, key, DEVICE, true);
  expect(response.status).toBe(200);
  return fromCloudRecord(id, key, (await response.json()) as CloudMatchRecord);
}
const publicMatch = () =>
  createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
  });
const createPublic = (origin: string) =>
  call('POST', '/api/matches', { key: newEditKey(), body: { deviceId: DEVICE, match: publicMatch() }, origin });

describe('credenciales de los clubes', () => {
  it('sin la variable, las rutas responden 401 y lo demás funciona', async () => {
    api = apiWith(undefined);
    expect((await create(wanted(), newEditKey())).status).toBe(401);
    expect((await read(crypto.randomUUID(), newEditKey())).status).toBe(401);
    expect((await createPublic('5.5.5.5')).status).toBe(201);
  });

  it('sin credencial o con una falsa, 401 sin crear nada, sin gastar comandos y sin decir si existe', async () => {
    const { id, key } = await prepared();
    const entries = store.entries.size;
    const before = store.commands + limits.commands;
    const answers = await Promise.all([
      create(wanted(), newEditKey(), { token: null }),
      create(wanted(), newEditKey(), { token: 'falsa' }),
      // El resumen, que es lo que hay en la variable, no sirve de credencial.
      read(id, key, { token: hash(MAREA) }),
      read(id, key, { token: 'falsa' }),
      read(crypto.randomUUID(), key, { token: 'falsa' }),
      read('no-es-un-id', key, { token: 'falsa' }),
    ]);
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 401));
    expect(new Set(await Promise.all(answers.map((answer) => answer.text())))).toEqual(
      new Set(['{"error":"unauthorized"}']),
    );
    expect(answers[0]!.headers.get('WWW-Authenticate')).toBe('Bearer');
    expect(store.entries.size).toBe(entries);
    expect(store.commands + limits.commands).toBe(before);
  });

  it('retirar un club no afecta a los demás ni a los partidos que ya creó', async () => {
    const { id, key, links } = await prepared();
    api = apiWith(`cv-norte:${hash(NORTE)}`);
    expect((await read(id, key)).status).toBe(401);
    expect((await create(wanted(), newEditKey(), { token: NORTE })).status).toBe(201);
    const match = await started(id, key);
    expect((await send(scorePoint(match, 'A'), key)).status).toBe(200);
    expect((await call('GET', `/api/live/${links.code}`)).status).toBe(200);
  });

  it('una entrada mal escrita se descarta con un aviso, sin su contenido', () => {
    const warn = vi.fn();
    const good = { name: 'cv-marea', tokenHash: hash(MAREA) };
    expect(parsePartners(` cv-marea:${hash(MAREA).toUpperCase()} , secreto-en-claro,x:123,`, warn)).toEqual([good]);
    expect(warn.mock.calls.flat()).toEqual([
      expect.stringContaining('la entrada 2'),
      expect.stringContaining('la entrada 3'),
    ]);
    expect(warn.mock.calls.flat().join()).not.toContain('secreto-en-claro');
    expect(parsePartners(undefined, warn)).toEqual([]);
    expect(parsePartners('', warn)).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('un club puede tener dos credenciales mientras la cambia', async () => {
    api = apiWith(`cv-marea:${hash('vieja')},cv-marea:${hash('nueva')}`);
    const body = wanted();
    const key = newEditKey();
    expect((await create(body, key, { token: 'vieja' })).status).toBe(201);
    expect((await create(body, key, { token: 'nueva' })).status).toBe(200);
  });
});

describe('crear un partido preparado', () => {
  it('da los enlaces para anotar y para seguirlo, y queda sin empezar', async () => {
    const { id, key, links } = await prepared();
    expect(links).toEqual({
      code: expect.stringMatching(/^[A-Z2-9]{6}$/),
      editUrl: `${BASE}/#/anotar/${id}?k=${key}`,
      followUrl: `${BASE}/v/${links.code}`,
    });
    expect(await (await read(id, key)).json()).toMatchObject({ code: links.code, status: 'pending', timeline: [] });
    expect([...store.entries.values()].map(({ value }) => value).join()).not.toContain(key);
  });

  it('repetir la petición da los mismos enlaces; con otro secreto, 403', async () => {
    const body = wanted();
    const key = newEditKey();
    const first = await create(body, key);
    const again = await create(body, key);
    expect([first.status, again.status]).toEqual([201, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect((await create(body, newEditKey())).status).toBe(403);
  });

  it('dos peticiones a la vez crean un solo partido', async () => {
    const body = wanted();
    const key = newEditKey();
    const answers = await Promise.all([create(body, key), create(body, key)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 201]);
    const [one, other] = await Promise.all(answers.map((answer) => answer.json()));
    expect(one).toEqual(other);
    // Las tres claves de un partido.
    expect(store.entries.size).toBe(3);
  });

  it('repetirla con el partido empezado no lo cambia', async () => {
    const body = wanted();
    const key = newEditKey();
    await create(body, key);
    await send(scorePoint(await started(body.id, key), 'A'), key);
    expect((await create(body, key)).status).toBe(200);
    const state = (await (await read(body.id, key)).json()) as PartnerMatchState;
    expect(state.status).toBe('playing');
    expect(state.timeline).toHaveLength(2);
  });

  it('sin color usa el de por defecto', async () => {
    const { id, key } = await prepared();
    const { match } = (await (await check(id, key)).json()) as MatchCheck;
    expect(match?.teams).toEqual({
      A: { name: 'CV Marea', color: '#0f766e' },
      B: { name: 'CV Norte', color: '#b91c1c' },
    });
  });

  const teams = (A: unknown, B: unknown = { name: 'CV Norte' }) => ({ teams: { A, B } });
  it.each<[string, unknown]>([
    ['no es JSON', '{'],
    ['falta el nombre', wanted(teams({}))],
    ['nombre vacío', wanted(teams({ name: '  ' }))],
    ['nombre demasiado largo', wanted(teams({ name: 'x'.repeat(101) }))],
    ['falta un equipo', wanted({ teams: { A: { name: 'CV Marea' } } })],
    ['color que no lo es', wanted(teams({ name: 'CV Marea', color: 'rojo' }))],
    ['formato que no existe', wanted({ bestOf: 4 })],
    ['falta el formato', wanted({ bestOf: undefined })],
    ['todos los sets de un amistoso', wanted({ bestOf: 'friendly', playAllSets: true })],
    ['todos los sets, sin ser booleano', wanted({ playAllSets: 'sí' })],
    ['id que no es un UUID', wanted({ id: '../x' })],
  ])('rechaza datos no válidos: %s', async (_, body) => {
    expect((await create(body, newEditKey())).status).toBe(400);
    expect(store.entries.size).toBe(0);
  });

  it('rechaza un secreto sin la forma debida y un cuerpo demasiado grande', async () => {
    expect((await create(wanted(), 'corto')).status).toBe(403);
    expect((await create(wanted(), newEditKey(), { key: null })).status).toBe(403);
    expect((await create(wanted({ extra: 'x'.repeat(MAX_BODY_BYTES) }), newEditKey())).status).toBe(413);
  });
});

describe('consultar', () => {
  it('en juego y terminado', async () => {
    const { id, key } = await prepared({ bestOf: 3 });
    let match = await started(id, key);
    const playSet = () => {
      for (let i = 0; i < 21; i++) match = scorePoint(match, 'B');
      for (let i = 0; i < 25; i++) match = scorePoint(match, 'A');
      match = closeSet(match);
    };
    playSet();
    expect((await send(match, key)).status).toBe(200);
    expect(await (await read(id, key)).json()).toMatchObject({
      status: 'playing',
      sets: [{ set: 1, score: { A: 25, B: 21 }, winner: 'A' }],
    });
    playSet();
    expect((await send(match, key)).status).toBe(200);
    const response = await read(id, key);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ status: 'finished', setsWon: { A: 2, B: 0 }, winner: 'A' });
  });

  it('no renueva la caducidad, no cambia nada y gasta tres comandos', async () => {
    const { id, key } = await prepared();
    const saved = JSON.stringify([...store.entries]);
    clock.advance(29 * DAY);
    const before = store.commands + limits.commands;
    expect((await read(id, key)).status).toBe(200);
    expect(store.commands + limits.commands - before).toBe(3);
    expect(JSON.stringify([...store.entries])).toBe(saved);
    clock.advance(MATCH_TTL_SECONDS * 1000 - 29 * DAY);
    expect((await read(id, key)).status).toBe(403);
  });

  it('un partido borrado responde igual que un secreto incorrecto', async () => {
    const { id, key } = await prepared();
    const other = await prepared();
    await started(id, key);
    expect((await call('DELETE', `/api/matches/${id}`, { key, body: { deviceId: DEVICE } })).status).toBe(204);
    const answers = [await read(id, key), await read(other.id, newEditKey()), await read('no-es-un-id', key)];
    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403]);
    expect(new Set(await Promise.all(answers.map((answer) => answer.text()))).size).toBe(1);
  });
});

describe('empezar un partido preparado', () => {
  it('se sabe que no ha empezado, con los datos para hacerlo', async () => {
    const { id, key } = await prepared({ bestOf: 3, playAllSets: true });
    expect(await (await check(id, key)).json()).toEqual({
      started: false,
      match: {
        teams: { A: { name: 'CV Marea', color: '#0f766e' }, B: { name: 'CV Norte', color: '#b91c1c' } },
        bestOf: 3,
        playAllSets: true,
      },
    });
    await started(id, key);
    // A 0-0, pero alguien ya lo anota.
    expect(await (await check(id, key)).json()).toEqual({ started: true });
  });

  it('si alguien se adelanta, 409, y se puede tomar el control', async () => {
    const { id, key } = await prepared();
    await started(id, key);
    const late = await control(id, key, OTHER_DEVICE, true);
    expect(late.status).toBe(409);
    expect(await late.json()).toEqual({ reason: 'device', revision: 1 });
    // Sigue anotando el primero, que puede repetir la petición si perdió la respuesta.
    expect((await control(id, key, DEVICE, true)).status).toBe(200);
    expect((await control(id, key, OTHER_DEVICE)).status).toBe(200);
  });

  it('dos personas a la vez: solo empieza una', async () => {
    const { id, key } = await prepared();
    const answers = await Promise.all([control(id, key, DEVICE, true), control(id, key, OTHER_DEVICE, true)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it('un partido creado desde la web ya está empezado', async () => {
    const match = publicMatch();
    const key = newEditKey();
    await call('POST', '/api/matches', { key, body: { deviceId: DEVICE, match } });
    expect(await (await check(match.id, key)).json()).toEqual({ started: true });
    expect((await control(match.id, key, OTHER_DEVICE, true)).status).toBe(409);
  });

  it('sin empezar, nadie puede enviar ni borrar sin tomar antes el control', async () => {
    const { id, key } = await prepared();
    const match = { ...publicMatch(), id };
    expect((await send(scorePoint(match, 'A'), key)).status).toBe(409);
    expect((await call('DELETE', `/api/matches/${id}`, { key, body: { deviceId: DEVICE } })).status).toBe(403);
  });
});

describe('límites', () => {
  it('por minuto y por club, aunque compartan dirección', async () => {
    const { id, key } = await prepared();
    for (let i = 1; i < LIMITS.partner.requests; i++) expect((await read(id, key)).status).toBe(200);
    const limited = await read(id, key);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('60');
    expect((await create(wanted(), newEditKey())).status).toBe(429);
    expect((await create(wanted(), newEditKey(), { token: NORTE })).status).toBe(201);
    clock.advance(60_000);
    expect((await read(id, key)).status).toBe(200);
  });

  it('el tope diario de los clubes es de todos juntos y no agota el del público', async () => {
    const first = wanted();
    const key = newEditKey();
    expect((await create(first, key)).status).toBe(201);
    for (let i = 1; i < LIMITS.partnerCreateAll.requests; i++) {
      expect((await create(wanted(), newEditKey(), { token: i % 2 ? MAREA : NORTE })).status).toBe(201);
    }
    expect((await create(wanted(), newEditKey())).status).toBe(429);
    expect((await create(wanted(), newEditKey(), { token: NORTE })).status).toBe(429);
    // Repetir una creación no cuenta como partido nuevo.
    expect((await create(first, key)).status).toBe(200);
    expect((await createPublic('5.5.5.5')).status).toBe(201);
  });

  it('el tope del público no agota el de los clubes', async () => {
    for (let i = 0; i < LIMITS.createAll.requests; i++) expect((await createPublic(`10.0.${i}.1`)).status).toBe(201);
    expect((await createPublic('10.9.9.9')).status).toBe(429);
    expect((await create(wanted(), newEditKey())).status).toBe(201);
  });

  it('con los dos topes llenos, los partidos de 30 días caben en los 250 MB', () => {
    const perDay = LIMITS.createAll.requests + LIMITS.partnerCreateAll.requests;
    expect(perDay * (MATCH_TTL_SECONDS / 86_400) * MAX_BODY_BYTES).toBeLessThan(250 * 1000 * 1000);
  });
});

it('los enlaces llevan la dirección publicada o, en una versión de prueba, la suya', () => {
  const preview = { VERCEL_ENV: 'preview', VERCEL_URL: 'volleyscore-abc.vercel.app' };
  expect(webUrlOf(preview)).toBe('https://volleyscore-abc.vercel.app');
  expect(webUrlOf({ ...preview, VERCEL_ENV: 'production' })).toBe('https://marcador.rotamos.es');
  expect(webUrlOf({})).toBe('https://marcador.rotamos.es');
});
