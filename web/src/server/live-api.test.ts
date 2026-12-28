import { beforeEach, describe, expect, it } from 'vitest';
import { createEvent, type NewEvent } from '../domain/event-list';
import {
  newEditKey,
  newReadCode,
  normalizeReadCode,
  READ_CODE_ALPHABET,
  type CloudMatchRecord,
} from '../domain/live-cloud';
import {
  changeInitialState,
  changeRules,
  closeSet,
  createLiveMatch,
  endMatch,
  markSent,
  scorePoint,
  startNextSet,
  toggleSwap,
  undoLast,
  viewLiveMatch,
  type LiveMatch,
} from '../domain/live-match';
import type { LiveSummary } from '../domain/live-summary';
import { liveApi, MATCH_TTL_SECONDS, type Client, MAX_BODY_BYTES, SUMMARY_CACHE, type LiveApi } from './live-api';
import { Clock, MemoryLimits, MemoryStore } from './memory-store';
import { LIMITS, networkOf } from './rate-limits';

const BASE = 'https://volleyscore.test';
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

let clock: Clock;
let store: MemoryStore;
let limits: MemoryLimits;
let api: LiveApi;

beforeEach(() => {
  clock = new Clock();
  store = new MemoryStore(clock);
  limits = new MemoryLimits(clock);
  api = liveApi({ store, limits });
});

/** Comandos de la base de datos gastados hasta ahora: almacén y límites. */
const commands = () => store.commands + limits.commands;

const DEVICE = '11111111-1111-4111-8111-111111111111';
const OTHER_DEVICE = '22222222-2222-4222-8222-222222222222';

const newMatch = (): LiveMatch =>
  createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
  });

interface Call {
  readonly key?: string | null;
  /** La red de quien llama, como la da el adaptador de la plataforma. */
  readonly origin?: string;
  readonly body?: unknown;
}

const request = (method: string, path: string, { key = null, body }: Call = {}) => {
  const headers: Record<string, string> = {};
  if (key !== null) headers['X-Edit-Key'] = key;
  return new Request(BASE + path, {
    method,
    headers,
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
};
const client = ({ origin = '1.2.3.4' }: Call = {}): Client => ({ origin });

const create = (match: LiveMatch, key: string, call: Call = {}) => {
  const all = { key, body: { deviceId: DEVICE, match }, ...call };
  return api.createMatch(request('POST', '/api/matches', all), client(all));
};
const send = (match: LiveMatch, key: string, deviceId = DEVICE, id = match.id, call: Call = {}) => {
  const all = { key, body: { deviceId, match }, ...call };
  return api.sendMatch(request('PUT', `/api/matches/${id}`, all), client(all), id);
};
const takeControl = (id: string, key: string, deviceId = OTHER_DEVICE, call: Call = {}) => {
  const all = { key, body: { deviceId }, ...call };
  return api.takeControl(request('POST', `/api/matches/${id}/control`, all), client(all), id);
};
const remove = (id: string, key: string, deviceId = DEVICE, origin?: string) => {
  const all = { key, body: { deviceId }, ...(origin === undefined ? {} : { origin }) };
  return api.deleteMatch(request('DELETE', `/api/matches/${id}`, all), client(all), id);
};
const check = (id: string, key: string | null, origin?: string) => {
  const all = { key, ...(origin === undefined ? {} : { origin }) };
  return api.checkMatch(request('GET', `/api/matches/${id}`, all), client(all), id);
};
const summary = (code: string, origin?: string) =>
  api.readSummary(request('GET', `/api/live/${code}`), client(origin === undefined ? {} : { origin }), code);
const log = (code: string) => api.readLog(request('GET', `/api/log/${code}`), client(), code);

/** Crea el partido en la nube y devuelve su código. */
async function created(match: LiveMatch, key: string): Promise<string> {
  const response = await create(match, key);
  expect(response.status).toBe(201);
  return ((await response.json()) as { code: string }).code;
}

describe('credenciales', () => {
  it('genera códigos de lectura de 6 caracteres sin letras que se confunden', () => {
    for (let i = 0; i < 200; i++) {
      const code = newReadCode();
      expect(code).toMatch(/^[A-Z2-9]{6}$/);
      expect(code).not.toMatch(/[01OIL]/);
    }
    expect(READ_CODE_ALPHABET).toHaveLength(31);
  });

  it('acepta el código escrito en minúsculas o con espacios', () => {
    expect(normalizeReadCode(' abc 23d ')).toBe('ABC23D');
    expect(normalizeReadCode('ABC1OL')).toBeNull();
    expect(normalizeReadCode('ABC')).toBeNull();
  });

  it('genera secretos de 128 bits', () => {
    const key = newEditKey();
    expect(key).toMatch(/^[\w-]{22}$/);
    expect(newEditKey()).not.toBe(key);
  });
});

describe('amistoso', () => {
  it('acepta el formato, el set empatado y el fin del partido, y lo publica en empate', async () => {
    let match = createLiveMatch({ ...newMatch(), bestOf: 'friendly', firstServe: 'A' });
    match = endMatch(closeSet(scorePoint(scorePoint(match, 'A'), 'B')));
    const key = newEditKey();
    const code = await created(match, key);
    const read = (await (await summary(code)).json()) as LiveSummary;
    expect(read).toMatchObject({ bestOf: 'friendly', phase: 'finished', winner: null });
    expect(read.sets).toEqual([{ score: { A: 1, B: 1 }, winner: null }]);
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.events.at(-1)?.type).toBe('match_end');
  });

  it('rechaza un amistoso con más de una regla', async () => {
    const match = createLiveMatch({ ...newMatch(), bestOf: 'friendly', firstServe: 'A' });
    const response = await create({ ...match, rules: { ...match.rules, sets: [...match.rules.sets, ...match.rules.sets] } }, newEditKey());
    expect(response.status).toBe(400);
  });
});

describe('todos los sets', () => {
  it('acepta la opción y publica el ganador sin dar el partido por terminado', async () => {
    let match = createLiveMatch({ ...newMatch(), playAllSets: true, firstServe: 'A' });
    for (let set = 0; set < 2; set++) {
      for (let point = 0; point < 25; point++) match = scorePoint(match, 'A');
      match = closeSet(match);
    }
    const code = await created(match, newEditKey());
    const read = (await (await summary(code)).json()) as LiveSummary;
    expect(read).toMatchObject({ bestOf: 3, playAllSets: true, phase: 'between_sets', winner: 'A' });
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.rules).toEqual(match.rules);
  });

  it('desactivada, la guarda como si faltara', async () => {
    const match = newMatch();
    const code = await created({ ...match, rules: { ...match.rules, playAllSets: false } }, newEditKey());
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.rules).toEqual(match.rules);
  });

  it.each([
    ['en un amistoso', 'friendly', true],
    ['si no es un booleano', 3, 'sí'],
  ] as const)('la rechaza %s', async (_, bestOf, playAllSets) => {
    const match = createLiveMatch({ ...newMatch(), bestOf, firstServe: 'A' });
    const wrong = { ...match, rules: { ...match.rules, playAllSets } } as unknown as LiveMatch;
    expect((await create(wrong, newEditKey())).status).toBe(400);
  });
});

describe('crear', () => {
  it('guarda el partido y da un código de lectura', async () => {
    const match = newMatch();
    const code = await created(match, newEditKey());
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    const summaryResponse = await summary(code);
    expect(summaryResponse.status).toBe(200);
    const read = (await summaryResponse.json()) as LiveSummary;
    expect(read).toMatchObject({ phase: 'playing', score: { A: 0, B: 0 }, serving: 'A' });
  });

  it('guarda solo el resumen del secreto, no el secreto', async () => {
    const key = newEditKey();
    await created(newMatch(), key);
    const saved = [...store.entries.values()].map(({ value }) => value).join('\n');
    expect(saved).not.toContain(key);
    expect(saved).toMatch(/"keyHash":"[\da-f]{64}"/);
  });

  it('al repetir la creación con el mismo secreto devuelve el mismo código', async () => {
    const match = newMatch();
    const key = newEditKey();
    const code = await created(match, key);
    const again = await create(match, key);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ code, revision: match.revision });
  });

  it('rechaza crear con el id de otro partido y otro secreto', async () => {
    const match = newMatch();
    await created(match, newEditKey());
    expect((await create(match, newEditKey())).status).toBe(403);
  });

  it('rechaza peticiones sin secreto o con datos que no son un partido', async () => {
    const match = newMatch();
    expect((await create(match, '')).status).toBe(403);
    expect((await create(match, 'corto')).status).toBe(403);
    const key = newEditKey();
    const invalid = async (body: unknown) =>
      (await api.createMatch(request('POST', '/api/matches', { key, body }), client())).status;
    expect(await invalid('no es JSON')).toBe(400);
    expect(await invalid({ deviceId: 'yo', match })).toBe(400);
    expect(await invalid({ deviceId: DEVICE, match: { ...match, id: '../x' } })).toBe(400);
    expect(await invalid({ deviceId: DEVICE, match: { ...match, events: [] } })).toBe(400);
    const timed = { ...match, events: [{ ...match.events[0]!, videoTimeMs: 0 }] };
    expect(await invalid({ deviceId: DEVICE, match: timed })).toBe(400);
    const named = { ...match, teams: { ...match.teams, A: { name: 'x'.repeat(101), color: '#000000' } } };
    expect(await invalid({ deviceId: DEVICE, match: named })).toBe(400);
    const huge = { deviceId: DEVICE, match: { ...match, padding: 'x'.repeat(300_000) } };
    expect(await invalid(huge)).toBe(413);
    expect(store.entries.size).toBe(0);
  });

  it('elige otro código si el primero ya existe', async () => {
    const codes = ['AAAAAA', 'AAAAAA', 'BBBBBB'];
    api = liveApi({ store, limits: new MemoryLimits(clock), newCode: () => codes.shift()! });
    expect(await created(newMatch(), newEditKey())).toBe('AAAAAA');
    expect(await created(newMatch(), newEditKey())).toBe('BBBBBB');
  });
});

describe('datos publicados', () => {
  it('guarda solo equipos, reglas y cronología, sin el id ni lo que no es del partido', async () => {
    const match = scorePoint(newMatch(), 'B');
    const key = newEditKey();
    const extra = {
      ...markSent(match, match),
      players: ['Ane'],
      logo: 'data:image/png;base64,AAAA',
      teams: { A: { ...match.teams.A, players: ['Ane'] }, B: match.teams.B },
    };
    const response = await api.createMatch(
      request('POST', '/api/matches', { key, body: { deviceId: DEVICE, match: extra } }),
      client(),
    );
    const { code } = (await response.json()) as { code: string };
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(Object.keys(record.match).sort()).toEqual(
      ['bestOf', 'createdAt', 'events', 'firstServe', 'revision', 'rules', 'teams', 'updatedAt'].sort(),
    );
    expect(record.match.teams.A).toEqual({ name: 'Peñón', color: '#1d4ed8' });
    expect(record.match.events).toEqual(match.events);
    const saved = [...store.entries.values()].map(({ value }) => value).join('\n');
    expect(saved).not.toContain('Ane');
    expect(saved).not.toContain('data:image');
    expect(saved).not.toContain(match.id);
  });
});

describe('reglas', () => {
  const withRules = () => {
    const match = newMatch();
    const sets = match.rules.sets.map(() => ({ targetPoints: 21, minLead: 2, maxTimeouts: 3 }));
    return changeRules(match, { bestOf: 3, sets });
  };

  it('guarda las reglas cambiadas, sin lo que se puede rehacer ni el intercambio', async () => {
    const match = toggleSwap(undoLast(scorePoint(withRules(), 'A')));
    const code = await created(match, newEditKey());
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.rules).toEqual(match.rules);
    expect(record.match).not.toHaveProperty('redo');
    expect(record.match).not.toHaveProperty('swapped');
  });

  it('acepta un partido guardado antes de poder cambiarlas, con las de su formato', async () => {
    const older: Record<string, unknown> = { ...newMatch() };
    delete older.rules;
    const key = newEditKey();
    const response = await api.createMatch(
      request('POST', '/api/matches', { key, body: { deviceId: DEVICE, match: older } }),
      client(),
    );
    expect(response.status).toBe(201);
    const { code } = (await response.json()) as { code: string };
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.rules).toEqual(newMatch().rules);
  });

  it('rechaza reglas que no encajan con el formato o no son válidas', async () => {
    const match = withRules();
    const key = newEditKey();
    const invalid = async (rules: unknown) =>
      (
        await api.createMatch(
          request('POST', '/api/matches', { key, body: { deviceId: DEVICE, match: { ...match, rules } } }),
          client(),
        )
      ).status;
    const set = match.rules.sets[0]!;
    expect(await invalid({ bestOf: 5, sets: match.rules.sets })).toBe(400);
    expect(await invalid({ bestOf: 3, sets: [set, set] })).toBe(400);
    expect(await invalid({ bestOf: 3, sets: [set, set, { ...set, minLead: 0 }] })).toBe(400);
    expect(await invalid({ bestOf: 3, sets: [set, set, { ...set, targetPoints: 1.5 }] })).toBe(400);
    expect(await invalid('21')).toBe(400);
    expect(store.entries.size).toBe(0);
  });
});

describe('pausas', () => {
  const withPauses = (timeoutMs: number, setBreakMs: number): LiveMatch => ({
    ...newMatch(),
    pauses: { timeoutMs, setBreakMs },
  });

  it('guarda las pausas cambiadas y las devuelve al tomar el control', async () => {
    const match = withPauses(60_000, 300_000);
    const code = await created(match, newEditKey());
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.pauses).toEqual({ timeoutMs: 60_000, setBreakMs: 300_000 });
  });

  it('un partido sin pausas se guarda y se lee igual que antes', async () => {
    const code = await created(newMatch(), newEditKey());
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match).not.toHaveProperty('pauses');
  });

  it('rechaza pausas fuera de rango o que no son números enteros', async () => {
    const key = newEditKey();
    const status = async (pauses: unknown) =>
      (
        await api.createMatch(
          request('POST', '/api/matches', { key, body: { deviceId: DEVICE, match: { ...newMatch(), pauses } } }),
          client(),
        )
      ).status;
    expect(await status({ timeoutMs: 9_999, setBreakMs: 180_000 })).toBe(400);
    expect(await status({ timeoutMs: 300_001, setBreakMs: 180_000 })).toBe(400);
    expect(await status({ timeoutMs: 30_000, setBreakMs: 59_999 })).toBe(400);
    expect(await status({ timeoutMs: 30_000, setBreakMs: 900_001 })).toBe(400);
    expect(await status({ timeoutMs: 30_000.5, setBreakMs: 180_000 })).toBe(400);
    expect(await status({ timeoutMs: 30_000 })).toBe(400);
    expect(await status('30')).toBe(400);
    expect(store.entries.size).toBe(0);
  });
});

describe('partido ya comenzado', () => {
  const started = () =>
    createLiveMatch({
      ...newMatch(),
      firstServe: 'B',
      initialState: {
        setNumber: 2,
        previousSets: { kind: 'won', won: { A: 1, B: 0 } },
        score: { A: 8, B: 5 },
        serving: 'B',
        timeouts: { A: 1, B: 0 },
      },
    });

  it('guarda el punto de partida, lo cuenta en el resumen y lo devuelve en el relevo', async () => {
    const match = scorePoint(started(), 'A');
    const key = newEditKey();
    const code = await created(match, key);
    const read = (await (await summary(code)).json()) as LiveSummary;
    expect(read).toMatchObject({ setNumber: 2, score: { A: 9, B: 5 }, setsWon: { A: 1, B: 0 }, timeouts: { A: 1, B: 0 } });
    const taken = (await (await takeControl(match.id, key)).json()) as CloudMatchRecord;
    expect(taken.match.initialState).toEqual(match.initialState);
    expect(viewLiveMatch(taken.match)).toMatchObject({ state: viewLiveMatch(match).state });
  });

  it('rechaza un envío que lo pierde, como el de una web anterior, y conserva lo que tenía', async () => {
    const match = started();
    const key = newEditKey();
    const code = await created(match, key);
    const before = await (await log(code)).text();
    const older = { ...scorePoint(match, 'A') };
    delete (older as { initialState?: unknown }).initialState;
    const spent = store.commands;
    expect((await send(older, key)).status).toBe(400);
    // Solo la lectura que ya se hacía para comprobar el secreto.
    expect(store.commands - spent).toBe(1);
    expect(await (await log(code)).text()).toBe(before);
    expect((await send(scorePoint(match, 'A'), key)).status).toBe(200);
  });

  it('acepta corregirlo, también para volver al principio', async () => {
    const match = started();
    const key = newEditKey();
    const code = await created(match, key);
    const start = {
      setNumber: 1,
      previousSets: { kind: 'results', results: [] },
      score: { A: 0, B: 0 },
      serving: 'A',
      timeouts: { A: 0, B: 0 },
    } as const;
    expect((await send(changeInitialState(match, start), key)).status).toBe(200);
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match).not.toHaveProperty('initialState');
    expect(viewLiveMatch(record.match).state.setsWon).toEqual({ A: 0, B: 0 });
  });

  it('rechaza uno que no se puede dar con sus reglas', async () => {
    const match = started();
    const impossible = { ...match, initialState: { ...match.initialState!, previousSets: { kind: 'won', won: { A: 2, B: 0 } } } };
    const response = await create(impossible as LiveMatch, newEditKey());
    expect(response.status).toBe(400);
    expect(store.entries.size).toBe(0);
  });
});

describe('enviar', () => {
  it('guarda el registro y renueva la caducidad de 30 días en cada envío', async () => {
    let match = newMatch();
    const key = newEditKey();
    const code = await created(match, key);
    clock.advance(20 * DAY);
    match = scorePoint(match, 'B');
    expect((await send(match, key)).status).toBe(200);
    clock.advance(20 * DAY);
    const read = (await (await summary(code)).json()) as LiveSummary;
    expect(read.score).toEqual({ A: 0, B: 1 });
    expect(read.serving).toBe('B');
    clock.advance(MATCH_TTL_SECONDS * SECOND - 20 * DAY);
    expect((await summary(code)).status).toBe(404);
    expect((await log(code)).status).toBe(404);
    expect((await send(scorePoint(match, 'A'), key)).status).toBe(403);
  });

  it('caduca a los 30 días sin cambios', async () => {
    const code = await created(newMatch(), newEditKey());
    clock.advance(30 * DAY - MINUTE);
    expect((await summary(code)).status).toBe(200);
    clock.advance(DAY + MINUTE);
    expect((await summary(code)).status).toBe(404);
  });

  it('acepta deshacer, que también sube la revisión', async () => {
    const key = newEditKey();
    const first = scorePoint(newMatch(), 'A');
    const code = await created(first, key);
    const undone = undoLast(first);
    expect((await send(undone, key)).status).toBe(200);
    const record = (await (await log(code)).json()) as CloudMatchRecord;
    expect(record.match.events).toHaveLength(1);
  });

  it('un reenvío de la misma revisión no cambia nada', async () => {
    const key = newEditKey();
    const base = newMatch();
    const match = scorePoint(base, 'A');
    const code = await created(base, key);
    expect((await send(match, key)).status).toBe(200);
    const before = await (await log(code)).text();
    const again = await send(match, key);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ code, revision: match.revision });
    expect(await (await log(code)).text()).toBe(before);
  });

  it('rechaza una revisión anterior a la guardada', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(scorePoint(scorePoint(match, 'A'), 'A'), key);
    const response = await send(scorePoint(match, 'B'), key);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ reason: 'revision', revision: 3 });
  });

  it('rechaza los envíos de un dispositivo que no tiene el control', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    const response = await send(scorePoint(match, 'A'), key, OTHER_DEVICE);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ reason: 'device', revision: 1 });
  });

  it('un secreto falso no revela si el partido existe', async () => {
    const match = scorePoint(newMatch(), 'A');
    await created(newMatch(), newEditKey());
    const missing = scorePoint(newMatch(), 'A');
    const wrong = await send(match, newEditKey());
    const absent = await send(missing, newEditKey());
    expect([wrong.status, absent.status]).toEqual([403, 403]);
    expect(await wrong.text()).toBe(await absent.text());
    expect([...wrong.headers]).toEqual([...absent.headers]);
    const control = await takeControl(match.id, newEditKey());
    const controlAbsent = await takeControl(missing.id, newEditKey());
    expect([control.status, controlAbsent.status]).toEqual([403, 403]);
    expect(await control.text()).toBe(await controlAbsent.text());
  });
});

describe('tomar el control', () => {
  it('pasa el control al dispositivo nuevo, que recibe lo que tiene la nube', async () => {
    const key = newEditKey();
    const match = scorePoint(newMatch(), 'A');
    const code = await created(match, key);
    const response = await takeControl(match.id, key);
    expect(response.status).toBe(200);
    const record = (await response.json()) as CloudMatchRecord;
    expect(record.code).toBe(code);
    expect(record.match.events).toEqual(match.events);
    expect(record.match.revision).toBe(match.revision);

    // El nuevo anota; el anterior ya no puede.
    const next = scorePoint({ ...match, ...record.match }, 'B');
    expect((await send(next, key, OTHER_DEVICE)).status).toBe(200);
    const old = await send(scorePoint(scorePoint(match, 'A'), 'A'), key, DEVICE);
    expect(old.status).toBe(409);
    expect(await old.json()).toEqual({ reason: 'device', revision: next.revision });
  });

  it('renueva la caducidad', async () => {
    const key = newEditKey();
    const match = newMatch();
    const code = await created(match, key);
    clock.advance(29 * DAY);
    expect((await takeControl(match.id, key)).status).toBe(200);
    clock.advance(29 * DAY);
    expect((await summary(code)).status).toBe(200);
  });

  it('un envío que se cruza con un relevo no recupera el control', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    // El relevo se guarda entre la lectura y la escritura del envío.
    const get = store.get.bind(store);
    let interleaved = false;
    store.get = async (storeKey) => {
      const value = await get(storeKey);
      if (!interleaved && storeKey.startsWith('live:edit:')) {
        interleaved = true;
        expect((await takeControl(match.id, key)).status).toBe(200);
      }
      return value;
    };
    const response = await send(scorePoint(match, 'A'), key);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ reason: 'device', revision: 1 });
  });
});

describe('eliminar', () => {
  it('borra el partido, su resumen y su registro: el código deja de servir', async () => {
    const key = newEditKey();
    const match = scorePoint(newMatch(), 'A');
    const code = await created(match, key);
    const response = await remove(match.id, key);
    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(store.entries.size).toBe(0);
    expect((await summary(code)).status).toBe(404);
    expect((await log(code)).status).toBe(404);
    // Ni se puede seguir enviando ni recuperar con un relevo.
    expect((await send(scorePoint(match, 'A'), key)).status).toBe(403);
    expect((await takeControl(match.id, key)).status).toBe(403);
  });

  it('un secreto falso o un dispositivo sin el control reciben lo mismo que un partido inexistente', async () => {
    const key = newEditKey();
    const match = newMatch();
    const code = await created(match, key);
    const wrongKey = await remove(match.id, newEditKey());
    const otherDevice = await remove(match.id, key, OTHER_DEVICE);
    const absent = await remove(newMatch().id, newEditKey());
    expect([wrongKey.status, otherDevice.status, absent.status]).toEqual([403, 403, 403]);
    const bodies = await Promise.all([wrongKey, otherDevice, absent].map((response) => response.text()));
    expect(new Set(bodies).size).toBe(1);
    expect([...wrongKey.headers]).toEqual([...absent.headers]);
    expect([...otherDevice.headers]).toEqual([...absent.headers]);
    expect((await summary(code)).status).toBe(200);
  });

  it('tras un relevo, solo puede borrarlo el dispositivo nuevo', async () => {
    const key = newEditKey();
    const match = newMatch();
    const code = await created(match, key);
    expect((await takeControl(match.id, key, OTHER_DEVICE)).status).toBe(200);
    expect((await remove(match.id, key, DEVICE)).status).toBe(403);
    expect((await summary(code)).status).toBe(200);
    expect((await remove(match.id, key, OTHER_DEVICE)).status).toBe(204);
    expect((await summary(code)).status).toBe(404);
  });

  it('rechaza peticiones sin secreto o sin dispositivo', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    const path = `/api/matches/${match.id}`;
    const noKey = await api.deleteMatch(request('DELETE', path, { body: { deviceId: DEVICE } }), client(), match.id);
    expect(noKey.status).toBe(403);
    const noDevice = await api.deleteMatch(request('DELETE', path, { key, body: {} }), client(), match.id);
    expect(noDevice.status).toBe(400);
    expect(store.entries.size).toBeGreaterThan(0);
  });

  it('un envío que se cruza con el borrado no lo deshace', async () => {
    const key = newEditKey();
    const match = newMatch();
    const code = await created(match, key);
    // El borrado se guarda entre la lectura y la escritura del envío.
    const get = store.get.bind(store);
    let interleaved = false;
    store.get = async (storeKey) => {
      const value = await get(storeKey);
      if (!interleaved && storeKey.startsWith('live:edit:')) {
        interleaved = true;
        expect((await remove(match.id, key)).status).toBe(204);
      }
      return value;
    };
    expect((await send(scorePoint(match, 'A'), key)).status).toBe(403);
    expect((await summary(code)).status).toBe(404);
  });
});

describe('comprobar un partido guardado (D6)', () => {
  it('200 con su secreto; 403 con un secreto falso o si el partido no existe', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    const found = await check(match.id, key);
    expect(found.status).toBe(200);
    expect(await found.json()).toEqual({ started: true });
    expect(found.headers.get('Cache-Control')).toBe('no-store');
    expect((await check(match.id, newEditKey())).status).toBe(403);
    expect((await check(newMatch().id, key)).status).toBe(403);
    expect((await check(match.id, null)).status).toBe(403);
    expect((await check('no-es-un-id', key)).status).toBe(403);
  });

  it('deja de existir al caducar o al eliminarlo', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    expect((await remove(match.id, key)).status).toBe(204);
    expect((await check(match.id, key)).status).toBe(403);
    const other = newMatch();
    await created(other, key);
    clock.advance(MATCH_TTL_SECONDS * SECOND + SECOND);
    expect((await check(other.id, key)).status).toBe(403);
  });

  it('gasta dos comandos, cuenta en el límite de envíos y no en el de códigos que no existen', async () => {
    const key = newEditKey();
    const code = await created(newMatch(), key);
    const before = commands();
    expect((await check(newMatch().id, key, '7.7.7.7')).status).toBe(403);
    expect(commands() - before).toBe(2);
    // Muchos más que los códigos inexistentes permitidos, y las lecturas siguen.
    for (let i = 0; i < 30; i++) await check(newMatch().id, key, '7.7.7.7');
    expect((await summary(code, '7.7.7.7')).status).toBe(200);
    for (let i = 0; i < LIMITS.write.requests; i++) await check(newMatch().id, key, '8.8.4.4');
    expect((await check(newMatch().id, key, '8.8.4.4')).status).toBe(429);
  });
});

describe('leer por código', () => {
  it('el resumen se guarda unos segundos en la CDN y lo pueden leer otros orígenes', async () => {
    const code = await created(newMatch(), newEditKey());
    const response = await summary(code.toLowerCase());
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(SUMMARY_CACHE);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('el registro completo no se guarda en caché y lo puede leer el ejecutable', async () => {
    const code = await created(newMatch(), newEditKey());
    const response = await log(code);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('un código inexistente da 404 sin guardarse en caché', async () => {
    const response = await summary('ABCDEF');
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await summary('no vale')).status).toBe(404);
  });
});

describe('límites', () => {
  it('quien prueba cientos de códigos queda bloqueado un tiempo, también para los que existen', async () => {
    const code = await created(newMatch(), newEditKey());
    const statuses: number[] = [];
    for (let i = 0; i < 300; i++) {
      clock.advance(200);
      statuses.push((await summary(newReadCode(), '6.6.6.6')).status);
    }
    expect(statuses.filter((status) => status === 404)).toHaveLength(10);
    expect(statuses.slice(10).every((status) => status === 429)).toBe(true);
    expect((await summary(code, '6.6.6.6')).status).toBe(429);
    // Los demás no se ven afectados.
    expect((await summary(code)).status).toBe(200);
    clock.advance(10 * MINUTE);
    expect((await summary(code, '6.6.6.6')).status).toBe(200);
  });

  it('limita los partidos que se crean por hora', async () => {
    for (let i = 0; i < 10; i++) await created(newMatch(), newEditKey());
    expect((await create(newMatch(), newEditKey())).status).toBe(429);
    clock.advance(60 * MINUTE);
    expect((await create(newMatch(), newEditKey())).status).toBe(201);
  });

  it('limita los borrados por hora, existan o no los partidos', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) statuses.push((await remove(newMatch().id, newEditKey(), DEVICE, '6.6.6.6')).status);
    expect(statuses.every((status) => status === 403)).toBe(true);
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    expect((await remove(match.id, key, DEVICE, '6.6.6.6')).status).toBe(429);
    // Los demás no se ven afectados.
    expect((await remove(match.id, key)).status).toBe(204);
    clock.advance(60 * MINUTE);
    expect((await remove(newMatch().id, newEditKey(), DEVICE, '6.6.6.6')).status).toBe(403);
  });

  /** CDN mínima: guarda las respuestas el tiempo de `s-maxage`, como la de Vercel. */
  const cdn = () => {
    const cache = new Map<string, { response: Response; until: number }>();
    let misses = 0;
    return {
      get misses() {
        return misses;
      },
      async get(code: string, origin: string): Promise<number> {
        const hit = cache.get(code);
        if (hit && hit.until > clock.ms) return hit.response.status;
        misses++;
        const response = await summary(code, origin);
        const maxAge = /s-maxage=(\d+)/.exec(response.headers.get('Cache-Control') ?? '')?.[1];
        if (maxAge) cache.set(code, { response, until: clock.ms + Number(maxAge) * SECOND });
        return response.status;
      },
    };
  };

  it('cincuenta familias en la misma wifi siguen el partido dos horas sin llegar al límite', async () => {
    const code = await created(newMatch(), newEditKey());
    const front = cdn();
    const statuses = new Set<number>();
    // Cada familia consulta cada 4 s, repartidas a lo largo de esos 4 s.
    for (let tick = 0; tick < (2 * 60 * 60) / 4; tick++) {
      for (let family = 0; family < 50; family++) {
        clock.advance((4 * SECOND) / 50);
        statuses.add(await front.get(code, '80.80.80.80'));
      }
    }
    expect([...statuses]).toEqual([200]);
    // A la base de datos le llega como mucho una lectura cada 2 s.
    expect(front.misses).toBeLessThanOrEqual((2 * 60 * 60) / 2 + 1);
  });

  it('cincuenta familias con datos móviles tampoco llegan al límite, aunque no haya caché', async () => {
    const code = await created(newMatch(), newEditKey());
    const statuses = new Set<number>();
    for (let tick = 0; tick < (10 * 60) / 4; tick++) {
      for (let family = 0; family < 50; family++) {
        clock.advance((4 * SECOND) / 50);
        statuses.add((await summary(code, `10.0.0.${family}`)).status);
      }
    }
    expect([...statuses]).toEqual([200]);
  });

  it('limita los envíos y relevos desde una red, y los rechazos siguientes no gastan comandos', async () => {
    const key = newEditKey();
    let match = newMatch();
    await created(match, key);
    const origin = '6.6.6.6';
    for (let i = 0; i < LIMITS.write.requests; i++) {
      // Envíos falsos: los cuenta el límite aunque se rechacen.
      expect((await send(scorePoint(newMatch(), 'A'), newEditKey(), DEVICE, undefined, { origin })).status).toBe(403);
    }
    match = scorePoint(match, 'A');
    expect((await send(match, key, DEVICE, match.id, { origin })).status).toBe(429);
    expect((await takeControl(match.id, key, OTHER_DEVICE, { origin })).status).toBe(429);
    const before = commands();
    for (let i = 0; i < 1000; i++) await send(scorePoint(newMatch(), 'A'), newEditKey(), DEVICE, undefined, { origin });
    expect(commands()).toBe(before);
    // Los demás no se ven afectados.
    expect((await send(match, key)).status).toBe(200);
    clock.advance(60 * MINUTE);
    match = scorePoint(match, 'B');
    expect((await send(match, key, DEVICE, match.id, { origin })).status).toBe(200);
  });

  it('un envío falso gasta dos comandos y no se valida su contenido', async () => {
    await created(newMatch(), newEditKey());
    const before = commands();
    const id = newMatch().id;
    const fake = await api.sendMatch(request('PUT', `/api/matches/${id}`, { key: newEditKey(), body: 'no es JSON' }), client(), id);
    expect(fake.status).toBe(403);
    expect(commands() - before).toBe(2);
    const control = await takeControl(id, newEditKey(), 'yo');
    expect(control.status).toBe(403);
  });

  it('un partido largo de cinco sets cabe de sobra; uno que pasa del tamaño máximo, no', async () => {
    const key = newEditKey();
    let match = createLiveMatch({
      teams: { A: { name: 'x'.repeat(100), color: '#1d4ed8' }, B: { name: 'y'.repeat(100), color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
    });
    await created(match, key);
    // Cuatro sets que acaban 35-33 y un quinto 20-18: unos 280 puntos.
    for (const [set, last] of [[0, 35], [1, 35], [2, 35], [3, 35], [4, 20]] as const) {
      const winner = set % 2 === 0 ? 'A' : 'B';
      const loser = winner === 'A' ? 'B' : 'A';
      for (let point = 0; point < last - 2; point++) {
        match = scorePoint(scorePoint(match, winner), loser);
      }
      match = scorePoint(scorePoint(match, winner), winner);
      if (set < 4) match = closeSet(match);
    }
    const bytes = new TextEncoder().encode(JSON.stringify({ deviceId: DEVICE, match })).length;
    expect(bytes).toBeLessThan(MAX_BODY_BYTES / 2);
    expect((await send(match, key)).status).toBe(200);
    const padded = { ...match, padding: 'x'.repeat(MAX_BODY_BYTES) };
    const tooLarge = await send(padded as LiveMatch, key);
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toEqual({ error: 'too-large' });
    // Con varios bytes por carácter también se mide bien.
    const accents = { ...match, padding: 'ñ'.repeat(MAX_BODY_BYTES / 2) };
    expect((await send(accents as LiveMatch, key)).status).toBe(413);
    // Al crear, igual.
    const big = { ...newMatch(), padding: 'x'.repeat(MAX_BODY_BYTES) };
    expect((await create(big as LiveMatch, newEditKey())).status).toBe(413);
    // Con un secreto falso no se dice nada del tamaño: no revela si el partido existe.
    expect((await send(padded as LiveMatch, newEditKey())).status).toBe(403);
  });

  it('un partido largo de cinco sets con rotación y cambios de los dos equipos cabe', async () => {
    const key = newEditKey();
    let match = createLiveMatch({
      teams: { A: { name: 'x'.repeat(100), color: '#1d4ed8' }, B: { name: 'y'.repeat(100), color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
    });
    await created(match, key);
    const add = (event: NewEvent) => {
      match = { ...match, events: [...match.events, createEvent(event)], revision: match.revision + 1 };
    };
    const videoTimeMs = null;
    for (const [set, last] of [[0, 35], [1, 35], [2, 35], [3, 35], [4, 20]] as const) {
      const winner = set % 2 === 0 ? 'A' : 'B';
      const loser = winner === 'A' ? 'B' : 'A';
      if (set > 0) match = startNextSet(match, winner);
      for (const team of ['A', 'B'] as const) {
        add({ type: 'lineup', team, videoTimeMs, payload: { positions: [10, 11, 12, 13, 14, 15], libero: 99, liberoFor: [10, 13] } });
        // Seis cambios por equipo y set.
        for (let i = 0; i < 6; i++) add({ type: 'substitution', team, videoTimeMs, payload: { out: 10 + i, in: 20 + i } });
      }
      // Todos los puntos menos el último, por fallo de saque: lo que más ocupa.
      for (let i = 0; i < last - 2; i++) {
        for (const team of [winner, loser] as const) add({ type: 'point', team, videoTimeMs, payload: { serviceError: true } });
      }
      match = scorePoint(scorePoint(match, winner), winner);
      match = closeSet(match);
    }
    expect(viewLiveMatch(match).phase).toBe('finished');
    const bytes = new TextEncoder().encode(JSON.stringify({ deviceId: DEVICE, match })).length;
    expect(bytes).toBeLessThan(MAX_BODY_BYTES * 0.8);
    expect((await send(match, key)).status).toBe(200);
  });

  it('rechaza sin leerlo un cuerpo que anuncia ser mayor que el máximo', async () => {
    const key = newEditKey();
    const match = newMatch();
    await created(match, key);
    const id = match.id;
    const big = new Request(`${BASE}/api/matches/${id}`, {
      method: 'PUT',
      headers: { 'X-Edit-Key': key, 'Content-Length': String(MAX_BODY_BYTES + 1) },
      body: JSON.stringify({ deviceId: DEVICE, match: scorePoint(match, 'A') }),
    });
    expect((await api.sendMatch(big, client(), id)).status).toBe(413);
  });

  it('limita los partidos nuevos de toda la web al día, aunque lleguen desde muchas redes', async () => {
    const first = newMatch();
    const key = newEditKey();
    await created(first, key);
    for (let i = 1; i < LIMITS.createAll.requests; i++) {
      expect((await create(newMatch(), newEditKey(), { origin: `10.0.${i}.1` })).status).toBe(201);
    }
    expect((await create(newMatch(), newEditKey(), { origin: '10.9.9.9' })).status).toBe(429);
    // Repetir una creación que ya se hizo sigue dando su código.
    expect((await create(first, key, { origin: '10.9.9.8' })).status).toBe(200);
    clock.advance(24 * 60 * MINUTE);
    expect((await create(newMatch(), newEditKey(), { origin: '10.9.9.9' })).status).toBe(201);
  });

  it('cuenta las direcciones IPv6 de la misma red /64 como un solo origen', async () => {
    for (let i = 0; i < LIMITS.create.requests; i++) {
      const origin = networkOf(`2001:db8:1:2:${(i + 1).toString(16)}::${i}`);
      expect((await create(newMatch(), newEditKey(), { origin })).status).toBe(201);
    }
    expect((await create(newMatch(), newEditKey(), { origin: networkOf('2001:db8:1:2:ffff:1:2:3') })).status).toBe(429);
    expect((await create(newMatch(), newEditKey(), { origin: networkOf('2001:db8:1:3::1') })).status).toBe(201);
  });

  it('agrupa las IPv6 por /64 y deja las IPv4 como están', () => {
    expect(networkOf('2001:DB8:0:1:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:0:1::/64');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(networkOf('::1')).toBe('0:0:0:0::/64');
    expect(networkOf('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(networkOf('2001:0db8:0000:0001::')).toBe('2001:db8:0:1::/64');
    expect(networkOf('::ffff:192.0.2.7')).toBe('192.0.2.7');
    expect(networkOf('192.0.2.7')).toBe('192.0.2.7');
    expect(networkOf('unknown')).toBe('unknown');
    expect(networkOf('1::2::3')).toBe('1::2::3');
  });

  it('una lectura gasta dos comandos, y ninguno desde un origen ya bloqueado', async () => {
    const code = await created(newMatch(), newEditKey());
    let before = commands();
    expect((await summary(code)).status).toBe(200);
    expect(commands() - before).toBe(2);
    for (let i = 0; i < LIMITS.read.requests; i++) await summary(code, '6.6.6.6');
    expect((await summary(code, '6.6.6.6')).status).toBe(429);
    before = commands();
    for (let i = 0; i < 1000; i++) expect((await summary(code, '6.6.6.6')).status).toBe(429);
    expect(commands()).toBe(before);
  });
});
