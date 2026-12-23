import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newEditKey, type CloudMatchRecord } from '../domain/live-cloud';
import {
  createLiveMatch,
  fromCloudRecord,
  hasUnsentChanges,
  scorePoint,
  undoLast,
  unsentChanges,
  type LiveMatch,
} from '../domain/live-match';
import { liveApi, MAX_BODY_BYTES, type LiveApi } from '../server/live-api';
import { routeLiveApi } from '../server/live-router';
import { Clock, MemoryLimits, MemoryStore } from '../server/memory-store';
import { IndexedDbLiveMatchRepository } from '../storage/live-match-repository';
import { LiveCloudClient, type Fetch } from './live-cloud-client';
import { LiveMatchKeeper } from './live-match-keeper';
import { LiveSync, type LiveSyncOptions } from './live-sync';

const BASE = 'https://volleyscore.test';
const DEVICE = '11111111-1111-4111-8111-111111111111';
const OTHER_DEVICE = '22222222-2222-4222-8222-222222222222';

let store: MemoryStore;
let api: LiveApi;
/** Qué hace la red con la próxima petición. */
let network: 'up' | 'down' | 'cut';
let requests: string[];

/** La red entre el móvil y las funciones: puede caer, o cortarse tras llegar la petición. */
const fetchThroughNetwork: Fetch = async (input, init) => {
  const request = new Request(BASE + input, init);
  requests.push(`${request.method} ${new URL(request.url).pathname}`);
  if (network === 'down') throw new TypeError('Failed to fetch');
  const response = await routeLiveApi(api, request, { origin: '1.2.3.4' });
  if (network === 'cut') throw new TypeError('Network connection lost');
  return response;
};

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  const clock = new Clock();
  store = new MemoryStore(clock);
  api = liveApi({ store, limits: new MemoryLimits(clock) });
  network = 'up';
  requests = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const client = new LiveCloudClient(fetchThroughNetwork);
const repository = () => new IndexedDbLiveMatchRepository();

async function started(options: LiveSyncOptions = {}) {
  const match = createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
  });
  const keeper = new LiveMatchKeeper(repository(), match);
  const sync = new LiveSync(keeper, client, DEVICE, { online: () => network !== 'down', ...options });
  return { keeper, sync };
}

/** Lo que guarda la nube del partido con ese código. */
async function cloud(code: string | null): Promise<CloudMatchRecord> {
  const response = await api.readLog(new Request(`${BASE}/api/log/${code}`), { origin: '1.2.3.4' }, code ?? '');
  expect(response.status).toBe(200);
  return (await response.json()) as CloudMatchRecord;
}

const point = (keeper: LiveMatchKeeper, team: 'A' | 'B' = 'A') =>
  keeper.apply((match) => scorePoint(match, team));

describe('una red colgada', () => {
  it('se ve como «Sin conexión», se sigue guardando en el dispositivo y al responder la red se envía todo', async () => {
    let hanging = true;
    // Ni responde ni falla: solo termina si se cancela la petición por el tiempo límite.
    const wifi: Fetch = (input, init) =>
      hanging
        ? new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))
        : fetchThroughNetwork(input, init);
    const match = createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    });
    const keeper = new LiveMatchKeeper(repository(), match);
    const sync = new LiveSync(keeper, new LiveCloudClient(wifi, '', 20), DEVICE);

    point(keeper);
    await sync.flush();
    expect(sync.status).toBe('offline');
    expect(keeper.match.cloud.code).toBeNull();
    expect(unsentChanges(keeper.match)).toBe(2);

    hanging = false;
    await sync.flush();
    expect(sync.status).toBe('sent');
    expect((await cloud(keeper.match.cloud.code)).match.events).toHaveLength(2);
  });
});

describe('crear en la nube', () => {
  it('crea el partido al haber red y guarda el código', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    expect(sync.status).toBe('sent');
    expect(keeper.match.cloud.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(unsentChanges(keeper.match)).toBe(0);
    const { match } = await cloud(keeper.match.cloud.code);
    expect(match.events).toEqual(keeper.match.events);
  });

  it('sin red se anota igual y el código llega al volver la red', async () => {
    network = 'down';
    const { keeper, sync } = await started();
    point(keeper);
    await sync.flush();
    expect(sync.status).toBe('offline');
    expect(keeper.match.cloud.code).toBeNull();
    // Inicio del set 1 y un punto.
    expect(unsentChanges(keeper.match)).toBe(2);

    network = 'up';
    await sync.flush();
    expect(sync.status).toBe('sent');
    expect(keeper.match.cloud.code).not.toBeNull();
    expect((await cloud(keeper.match.cloud.code)).match.events).toHaveLength(2);
  });

  it('si se corta la respuesta al crear, reintentar da el mismo código y luego envía lo nuevo', async () => {
    const { keeper, sync } = await started();
    network = 'cut';
    await sync.flush();
    expect(sync.status).toBe('offline');
    // La nube lo ha creado, pero el móvil no lo sabe.
    expect(store.entries.size).toBe(3);

    point(keeper);
    network = 'up';
    await sync.flush();
    expect(sync.status).toBe('sent');
    expect(requests).toEqual(['POST /api/matches', 'POST /api/matches', 'PUT /api/matches/' + keeper.match.id]);
    const { match } = await cloud(keeper.match.cloud.code);
    expect(match.events).toEqual(keeper.match.events);
    expect(match.revision).toBe(keeper.match.revision);
  });
});

describe('enviar (L3)', () => {
  it('sin conexión, tres puntos quedan pendientes; al volver se envían una sola vez con su hora', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    const code = keeper.match.cloud.code;

    network = 'down';
    for (const team of ['A', 'B', 'A'] as const) {
      point(keeper, team);
      void sync.flush();
    }
    await sync.flush();
    expect(sync.status).toBe('offline');
    expect(unsentChanges(keeper.match)).toBe(3);
    expect((await cloud(code)).match.events).toHaveLength(1);

    network = 'up';
    await sync.flush();
    expect(sync.status).toBe('sent');
    expect(unsentChanges(keeper.match)).toBe(0);
    const { match } = await cloud(code);
    expect(match.events.map((event) => [event.id, event.recordedAt])).toEqual(
      keeper.match.events.map((event) => [event.id, event.recordedAt]),
    );
    expect(new Set(match.events.map((event) => event.id)).size).toBe(4);
  });

  it('un corte a mitad de envío no duplica nada al reintentar', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    point(keeper);
    point(keeper, 'B');

    network = 'cut';
    await sync.flush();
    expect(sync.status).toBe('offline');
    // La nube lo tiene, pero el móvil sigue viéndolo pendiente.
    expect(hasUnsentChanges(keeper.match)).toBe(true);

    network = 'up';
    await sync.flush();
    expect(sync.status).toBe('sent');
    const { match } = await cloud(keeper.match.cloud.code);
    expect(match.events).toEqual(keeper.match.events);
    expect(match.events).toHaveLength(3);
  });

  it('los envíos van de uno en uno y con la última versión, aunque se pidan muchos seguidos', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    requests = [];
    const flushes = [];
    for (let i = 0; i < 5; i++) {
      point(keeper);
      flushes.push(sync.flush());
    }
    await Promise.all(flushes);
    expect(sync.status).toBe('sent');
    // El primero sale con un punto; los otros cuatro se juntan en un solo envío.
    expect(requests).toHaveLength(2);
    expect((await cloud(keeper.match.cloud.code)).match.revision).toBe(keeper.match.revision);
  });

  it('deshacer se envía como el registro entero, sin el evento deshecho', async () => {
    const { keeper, sync } = await started();
    point(keeper);
    await sync.flush();
    keeper.apply((match) => undoLast(match));
    expect(unsentChanges(keeper.match)).toBe(1);
    await sync.flush();
    const { match } = await cloud(keeper.match.cloud.code);
    expect(match.events.map((event) => event.type)).toEqual(['set_start']);
  });

  it('sin cambios no envía nada', async () => {
    const { sync } = await started();
    await sync.flush();
    requests = [];
    await sync.flush();
    expect(requests).toEqual([]);
  });

  it('reintenta solo pasado un rato tras un fallo', async () => {
    vi.useFakeTimers();
    const { keeper, sync } = await started({ retryDelaysMs: [1_000] });
    network = 'cut';
    await sync.flush();
    network = 'up';
    await vi.advanceTimersByTimeAsync(999);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(2);
    await vi.waitFor(() => expect(sync.status).toBe('sent'));
    expect(keeper.match.cloud.code).not.toBeNull();
  });

  it('tras recargar, el código y lo pendiente siguen ahí y se envían', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    network = 'down';
    point(keeper);
    point(keeper);
    await sync.flush();
    await keeper.saved;

    const reloaded = (await repository().get(keeper.match.id))!;
    expect(reloaded.cloud).toEqual(keeper.match.cloud);
    expect(unsentChanges(reloaded)).toBe(2);

    network = 'up';
    const again = new LiveSync(new LiveMatchKeeper(repository(), reloaded), client, DEVICE);
    await again.flush();
    expect(again.status).toBe('sent');
    expect((await cloud(reloaded.cloud.code)).match.events).toEqual(reloaded.events);
  });

  it('un enlace que no vale no se reintenta', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    point(keeper);
    keeper.apply((match) => ({ ...match, cloud: { ...match.cloud, editKey: newEditKey() } }));
    await sync.flush();
    expect(sync.status).toBe('rejected');
    requests = [];
    await sync.flush();
    expect(requests).toEqual([]);
  });
});

describe('partido demasiado grande (D7)', () => {
  it('avisa, no reintenta y se sigue anotando en el dispositivo', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    // La red lleva el envío con relleno hasta pasar del máximo, para no tener que anotar cientos de puntos.
    const padded: Fetch = (input, init) => {
      const body = JSON.parse(String(init.body)) as { match: Record<string, unknown> };
      body.match.padding = 'x'.repeat(MAX_BODY_BYTES);
      return fetchThroughNetwork(input, { ...init, body: JSON.stringify(body) });
    };
    const big = new LiveSync(keeper, new LiveCloudClient(padded), DEVICE, { online: () => true });
    point(keeper);
    await big.flush();
    expect(big.status).toBe('too-large');
    expect(requests.at(-1)).toBe(`PUT /api/matches/${keeper.match.id}`);
    requests = [];
    point(keeper);
    await big.flush();
    expect(requests).toEqual([]);
    expect(unsentChanges(keeper.match)).toBe(2);
    await keeper.saved;
    expect((await repository().get(keeper.match.id))?.events).toEqual(keeper.match.events);
  });
});

describe('relevo (L4)', () => {
  /** Otro dispositivo toma el control con el enlace de edición. */
  async function takenByOther(match: LiveMatch): Promise<LiveMatch> {
    const result = await client.takeControl(match.id, match.cloud.editKey, OTHER_DEVICE);
    if (result.kind !== 'taken') throw new Error(result.kind);
    return fromCloudRecord(match.id, match.cloud.editKey, result.record);
  }

  it('quien toma el control sigue desde la nube y sus envíos valen', async () => {
    const { keeper, sync } = await started();
    point(keeper);
    await sync.flush();

    const other = await takenByOther(keeper.match);
    expect(other.events).toEqual(keeper.match.events);
    expect(other.cloud).toEqual({ ...keeper.match.cloud, lost: null });
    expect(unsentChanges(other)).toBe(0);

    const otherKeeper = new LiveMatchKeeper(repository(), other);
    const otherSync = new LiveSync(otherKeeper, client, OTHER_DEVICE);
    point(otherKeeper, 'B');
    await otherSync.flush();
    expect(otherSync.status).toBe('sent');
    expect((await cloud(other.cloud.code)).match.events).toHaveLength(3);
  });

  it('el móvil anterior pasa a solo lectura y descarta lo que no había enviado', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    const other = await takenByOther(keeper.match);

    point(keeper);
    point(keeper);
    await sync.flush();
    expect(sync.status).toBe('lost');
    expect(keeper.match.cloud.lost).toEqual({ discarded: 2 });
    // Aquí quedan solo los eventos que llegaron a la nube.
    expect(keeper.match.events).toEqual(other.events);
    // La nube no ha cambiado.
    expect((await cloud(other.cloud.code)).match.revision).toBe(other.revision);
    requests = [];
    await sync.flush();
    expect(requests).toEqual([]);
  });

  it('sin cambios pendientes, la comprobación periódica descubre el relevo', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    await takenByOther(keeper.match);
    await sync.check();
    expect(sync.status).toBe('lost');
    expect(keeper.match.cloud.lost).toEqual({ discarded: 0 });
  });

  it('la comprobación sin cambios no escribe en la nube', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    const before = (await cloud(keeper.match.cloud.code)).match.revision;
    await sync.check();
    expect(sync.status).toBe('sent');
    expect((await cloud(keeper.match.cloud.code)).match.revision).toBe(before);
  });

  it('con un enlace que no vale no se toma el control', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    const result = await client.takeControl(keeper.match.id, newEditKey(), OTHER_DEVICE);
    expect(result).toEqual({ kind: 'rejected', reason: 'forbidden' });
  });

  it('sin red no se toma el control', async () => {
    const { keeper, sync } = await started();
    await sync.flush();
    network = 'down';
    expect(await client.takeControl(keeper.match.id, keeper.match.cloud.editKey, OTHER_DEVICE)).toEqual({
      kind: 'failed',
    });
  });
});
