import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeSet, createLiveMatch, scorePoint, startNextSet, type LiveMatch } from '../domain/live-match';
import type { TeamId } from '../domain/project';
import { liveApi, type LiveApi } from '../server/live-api';
import { routeLiveApi } from '../server/live-router';
import { Clock, MemoryLimits, MemoryStore } from '../server/memory-store';
import { LiveCloudClient, type Fetch } from './live-cloud-client';
import { LiveFollower, type FollowState } from './live-follower';

const BASE = 'https://volleyscore.test';
const DEVICE = '11111111-1111-4111-8111-111111111111';

let api: LiveApi;
let network: 'up' | 'down' | 'broken';
let requests: number;
let page: EventTarget & { visibilityState: string };
let browser: EventTarget;
let leave: AbortController;

const fetchThroughNetwork: Fetch = async (input, init) => {
  requests += 1;
  if (network === 'down') throw new TypeError('Failed to fetch');
  if (network === 'broken') return new Response('Internal error', { status: 500 });
  return routeLiveApi(api, new Request(BASE + input, init), { origin: '1.2.3.4' });
};
const cloud = new LiveCloudClient(fetchThroughNetwork);

beforeEach(() => {
  vi.useFakeTimers();
  const clock = new Clock();
  api = liveApi({ store: new MemoryStore(clock), limits: new MemoryLimits(clock) });
  network = 'up';
  requests = 0;
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  browser = new EventTarget();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', browser);
  leave = new AbortController();
});

afterEach(() => {
  leave.abort();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const newMatch = (): LiveMatch =>
  createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
  });

const publish = async (match: LiveMatch): Promise<string> => {
  const sent = await cloud.create(match, DEVICE);
  if (sent.kind !== 'saved') throw new Error('No se ha podido crear el partido');
  return sent.code;
};

const send = async (match: LiveMatch) => {
  const sent = await cloud.send(match, DEVICE);
  if (sent.kind !== 'saved') throw new Error('No se ha podido enviar');
};

const follow = (code: string, online = () => network !== 'down') => {
  const follower = new LiveFollower(cloud, code, { online });
  follower.start(leave.signal);
  return follower;
};

const live = (state: FollowState) => {
  if (state.kind !== 'live') throw new Error(`Se esperaba un resumen y hay ${state.kind}`);
  return state;
};

const score = (match: LiveMatch, points: string) =>
  [...points].reduce((current, team) => scorePoint(current, team as TeamId), match);

describe('seguir un partido', () => {
  it('lee el marcador al abrir y ve un punto nuevo en menos de 10 s sin recargar', async () => {
    const match = newMatch();
    const code = await publish(match);
    const follower = follow(code);
    await vi.advanceTimersByTimeAsync(0);
    expect(live(follower.state).summary.score).toEqual({ A: 0, B: 0 });

    await send(score(match, 'A'));
    await vi.advanceTimersByTimeAsync(9_000);
    expect(live(follower.state)).toMatchObject({ connection: 'ok', summary: { score: { A: 1, B: 0 } } });
  });

  it('avisa a quien escucha en cada cambio', async () => {
    const code = await publish(newMatch());
    const follower = follow(code);
    let changes = 0;
    follower.onChange(() => (changes += 1));
    await vi.advanceTimersByTimeAsync(0);
    expect(changes).toBe(1);
  });

  it('un código que no existe se indica y no se vuelve a preguntar', async () => {
    const follower = follow('ABCDEF');
    await vi.advanceTimersByTimeAsync(0);
    expect(follower.state).toEqual({ kind: 'missing' });
    const asked = requests;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests).toBe(asked);
  });

  it('consulta cada 4 s', async () => {
    const code = await publish(newMatch());
    follow(code);
    await vi.advanceTimersByTimeAsync(0);
    const first = requests;
    await vi.advanceTimersByTimeAsync(12_000);
    expect(requests - first).toBe(3);
  });

  describe('sin conexión de quien mira', () => {
    it('conserva el último marcador, lo indica y se recupera al volver', async () => {
      const match = newMatch();
      const code = await publish(match);
      const follower = follow(code);
      await vi.advanceTimersByTimeAsync(0);

      network = 'down';
      await vi.advanceTimersByTimeAsync(4_000);
      expect(live(follower.state)).toMatchObject({ connection: 'offline', summary: { score: { A: 0, B: 0 } } });

      network = 'up';
      await send(score(match, 'B'));
      await vi.advanceTimersByTimeAsync(4_000);
      expect(live(follower.state)).toMatchObject({ connection: 'ok', summary: { score: { A: 0, B: 1 } } });
    });

    it('un corte sin respuesta del servidor también cuenta como falta de conexión', async () => {
      const code = await publish(newMatch());
      const follower = follow(code, () => true);
      await vi.advanceTimersByTimeAsync(0);
      network = 'down';
      await vi.advanceTimersByTimeAsync(4_000);
      expect(live(follower.state).connection).toBe('offline');
    });

    it('al abrir sin red espera, sin marcador, y no consulta hasta que vuelve', async () => {
      const code = await publish(newMatch());
      network = 'down';
      requests = 0;
      const follower = follow(code);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(follower.state).toEqual({ kind: 'waiting', connection: 'offline' });
      expect(requests).toBe(0);

      network = 'up';
      browser.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(0);
      expect(live(follower.state).connection).toBe('ok');
    });

    it('el aviso del navegador de que se ha ido la red se muestra al momento', async () => {
      const code = await publish(newMatch());
      const follower = follow(code);
      await vi.advanceTimersByTimeAsync(0);
      browser.dispatchEvent(new Event('offline'));
      expect(live(follower.state).connection).toBe('offline');
    });
  });

  it('al volver a la pestaña consulta enseguida', async () => {
    const match = newMatch();
    const code = await publish(match);
    const follower = follow(code);
    await vi.advanceTimersByTimeAsync(0);
    await send(score(match, 'A'));

    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(live(follower.state).summary.score.A).toBe(0);

    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(live(follower.state).summary.score.A).toBe(1);
  });

  it('con la pestaña oculta no consulta la nube y al volver lo hace enseguida', async () => {
    const code = await publish(newMatch());
    follow(code);
    await vi.advanceTimersByTimeAsync(0);
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    const asked = requests;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests).toBe(asked);

    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toBe(asked + 1);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(requests).toBe(asked + 2);
  });

  it('una consulta en vuelo al ocultarse la pestaña no programa otra', async () => {
    const code = await publish(newMatch());
    follow(code);
    page.visibilityState = 'hidden';
    await vi.advanceTimersByTimeAsync(0);
    const asked = requests;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests).toBe(asked);
  });

  it('no solapa consultas', async () => {
    const code = await publish(newMatch());
    const follower = follow(code);
    const asked = requests;
    await Promise.all([follower.refresh(), follower.refresh()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(requests - asked).toBeLessThanOrEqual(1);
  });

  it('si el servidor falla conserva el marcador y reintenta más despacio', async () => {
    const code = await publish(newMatch());
    const follower = follow(code);
    await vi.advanceTimersByTimeAsync(0);
    network = 'broken';
    await vi.advanceTimersByTimeAsync(4_000);
    expect(live(follower.state).connection).toBe('unavailable');
    const asked = requests;
    await vi.advanceTimersByTimeAsync(14_000);
    expect(requests).toBe(asked);
    network = 'up';
    await vi.advanceTimersByTimeAsync(1_000);
    expect(live(follower.state).connection).toBe('ok');
  });

  it('con el partido terminado consulta mucho menos', async () => {
    let match = closeSet(score(newMatch(), 'A'.repeat(25)));
    match = closeSet(score(startNextSet(match, 'A'), 'A'.repeat(25)));
    const code = await publish(match);
    const follower = follow(code);
    await vi.advanceTimersByTimeAsync(0);
    expect(live(follower.state).summary).toMatchObject({ phase: 'finished', winner: 'A' });
    const asked = requests;
    await vi.advanceTimersByTimeAsync(29_000);
    expect(requests).toBe(asked);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(requests - asked).toBe(1);
  });

  it('con un set ganado sin cerrar sigue consultando cada 4 s', async () => {
    const code = await publish(score(newMatch(), 'A'.repeat(25)));
    const follower = follow(code);
    await vi.advanceTimersByTimeAsync(0);
    expect(live(follower.state).summary.phase).toBe('set_won');
    const asked = requests;
    await vi.advanceTimersByTimeAsync(8_000);
    expect(requests - asked).toBe(2);
  });

  it('deja de consultar al salir de la pantalla', async () => {
    const code = await publish(newMatch());
    follow(code);
    await vi.advanceTimersByTimeAsync(0);
    leave.abort();
    const asked = requests;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests).toBe(asked);
  });
});
