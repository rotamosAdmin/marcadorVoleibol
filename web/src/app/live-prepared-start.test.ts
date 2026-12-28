// @vitest-environment jsdom
// El enlace de un partido preparado por un club, contra la API de verdad con la base de datos en memoria.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newEditKey } from '../domain/live-cloud';
import { fromCloudRecord, scorePoint, viewLiveMatch } from '../domain/live-match';
import { liveApi } from '../server/live-api';
import { routeLiveApi } from '../server/live-router';
import { Clock, MemoryLimits, MemoryStore } from '../server/memory-store';
import { LiveCloudClient } from '../services/live-cloud-client';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { DEFAULT_LIVE_OPTIONS } from '../storage/live-options';
import { buttonNamed, groupOf, installDialogs, labelled, named, setChecked, type } from '../util/dom.testing';
import { createLiveView } from './live-view';

const URL = 'https://volleyscore.test';
const TOKEN = 'credencial';
const OTHER_DEVICE = '22222222-2222-4222-8222-222222222222';
const controllers: AbortController[] = [];

Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });

installDialogs();
let online = true;
beforeEach(() => {
  online = true;
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('No se debe llamar a la red')));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  history.replaceState(null, '', '#/');
});

/** Un partido creado por la aplicación de un club, y la nube en la que está. */
async function prepare(match: object = {}) {
  const clock = new Clock();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(TOKEN));
  const tokenHash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const api = liveApi({
    store: new MemoryStore(clock),
    limits: new MemoryLimits(clock),
    partners: [{ name: 'cv-marea', tokenHash }],
  });
  const respond = async (url: string, init: RequestInit) => {
    if (!online) throw new TypeError('Failed to fetch');
    return routeLiveApi(api, new Request(url, init), { origin: '1.2.3.4' });
  };
  const id = crypto.randomUUID();
  const key = newEditKey();
  const teams = { A: { name: 'CV Marea', color: '#16a34a' }, B: { name: 'CV Norte', color: '#facc15' } };
  const created = await respond(`${URL}/api/partner/matches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'X-Edit-Key': key },
    body: JSON.stringify({ id, teams, bestOf: 3, playAllSets: true, ...match }),
  });
  const { code } = (await created.json()) as { code: string };
  return { id, key, code, cloud: new LiveCloudClient(respond, URL) };
}
type Prepared = Awaited<ReturnType<typeof prepare>>;

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

async function open({ id, key, cloud }: Prepared, live = new MemoryLiveMatchRepository()) {
  history.replaceState(null, '', `#/anotar/${id}?k=${key}`);
  const controller = new AbortController();
  controllers.push(controller);
  const view = createLiveView(
    live,
    { load: () => 'light', save: () => undefined },
    { load: () => DEFAULT_LIVE_OPTIONS, save: () => undefined },
    id,
    key,
    controller.signal,
    cloud,
  );
  // Sin quitar la anterior: puede haber dos pestañas.
  document.body.append(view);
  await settle();
  const start = async () => {
    view.querySelector<HTMLFormElement>('form.form')!.requestSubmit();
    await settle();
  };
  return { view, live, start, leave: () => controller.abort() };
}

const choose = (view: HTMLElement, group: string, value: string) =>
  groupOf(view, group).querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click();
const form = (view: HTMLElement) => view.querySelector<HTMLFormElement>('form.form');
const title = (view: HTMLElement) => view.querySelector('h1, h2')?.textContent;
const cloudMatch = async ({ cloud, code }: Prepared) => {
  const log = await cloud.readLog(code);
  if (log.kind !== 'record') throw new Error(log.kind);
  return log.record.match;
};
const prepared = async ({ cloud, id, key }: Prepared) => {
  const check = await cloud.checkMatch(id, key);
  return check.kind === 'exists' && check.prepared !== null;
};
/** Otra persona lo empieza y anota un punto. */
const otherStarts = async ({ cloud, id, key }: Prepared) => {
  const taken = await cloud.startMatch(id, key, OTHER_DEVICE);
  if (taken.kind !== 'taken') throw new Error(taken.kind);
  await cloud.send(scorePoint(fromCloudRecord(id, key, taken.record), 'B'), OTHER_DEVICE);
};

it('sale el formulario con los equipos, los colores y el formato puestos', async () => {
  const { view } = await open(await prepare());
  expect(title(view)).toBe('Anotar un partido en directo');
  expect(labelled(view, 'Nombre del equipo local').value).toBe('CV Marea');
  expect(labelled(view, 'Nombre del equipo visitante').value).toBe('CV Norte');
  expect(view.querySelector<HTMLInputElement>('input[name="color-A"]')!.value).toBe('#16a34a');
  expect(view.querySelector<HTMLInputElement>('input[name="color-B"]')!.value).toBe('#facc15');
  expect(view.querySelector<HTMLInputElement>('input[name="best-of"]:checked')!.value).toBe('3');
  expect(labelled(view, 'Jugar todos los sets').checked).toBe(true);
});

it('un amistoso sale como amistoso', async () => {
  const { view } = await open(await prepare({ bestOf: 'friendly', playAllSets: undefined }));
  expect(view.querySelector<HTMLInputElement>('input[name="best-of"]:checked')!.value).toBe('friendly');
});

it('al empezar se anota aquí con lo elegido, con el mismo id, enlace y código', async () => {
  const match = await prepare();
  const { view, live, start } = await open(match);
  type(labelled(view, 'Nombre del equipo visitante'), 'Norte B');
  choose(view, 'Saca primero', 'B');
  choose(view, 'Rotación', 'B');
  await start();
  expect(form(view)).toBeNull();
  expect(view.classList.contains('live--form')).toBe(false);
  expect(view.querySelectorAll('.live-score')).toHaveLength(2);
  expect(location.hash).toBe(`#/anotar/${match.id}`);
  const saved = (await live.get(match.id))!;
  expect(saved).toMatchObject({
    teams: { B: { name: 'Norte B', color: '#facc15' } },
    firstServe: 'B',
    rotation: { team: 'B' },
    rules: { bestOf: 3, playAllSets: true },
    cloud: { editKey: match.key, code: match.code, lost: null },
  });
  expect(viewLiveMatch(saved).state.set).toMatchObject({ score: { A: 0, B: 0 }, serving: 'B' });
  // Y ya ha llegado a la nube.
  await vi.waitFor(async () =>
    expect(await cloudMatch(match)).toMatchObject({ teams: { B: { name: 'Norte B' } }, firstServe: 'B', revision: 2 }),
  );
  expect(await prepared(match)).toBe(false);
});

it('con el partido ya comenzado se empieza desde el set y los puntos indicados', async () => {
  const match = await prepare();
  const { view, start } = await open(match);
  setChecked(labelled(view, 'El partido ya ha empezado'), true);
  view.querySelector<HTMLInputElement>('input[name="live-set"][value="2"]')!.click();
  type(named(view, 'Puntos, CV Marea'), '8');
  type(named(view, 'Set 1, CV Marea'), '25');
  type(named(view, 'Set 1, CV Norte'), '19');
  await start();
  await vi.waitFor(async () =>
    expect((await cloudMatch(match)).initialState).toMatchObject({ setNumber: 2, score: { A: 8, B: 0 } }),
  );
});

it('volver sin empezar lo deja sin empezar para otra persona', async () => {
  const match = await prepare();
  const { live, leave } = await open(match);
  leave();
  expect(await prepared(match)).toBe(true);
  expect(await live.list()).toEqual([]);
  expect(form((await open(match)).view)).not.toBeNull();
});

it('si otra persona se adelanta, no borra lo anotado y ofrece tomar el control', async () => {
  const match = await prepare();
  const { view, live, start } = await open(match);
  await otherStarts(match);
  await start();
  expect(form(view)).toBeNull();
  expect(view.classList.contains('live--form')).toBe(false);
  expect(view.textContent).toContain('Otra persona ha empezado a anotar este partido.');
  expect(await live.list()).toEqual([]);
  expect((await cloudMatch(match)).events).toHaveLength(2);
  buttonNamed(view, 'Tomar el control').click();
  await settle();
  expect([...view.querySelectorAll('.live-points')].map((node) => node.textContent)).toEqual(['0', '1']);
});

it('un partido ya empezado por otra persona ofrece directamente tomar el control', async () => {
  const match = await prepare();
  await otherStarts(match);
  const { view } = await open(match);
  expect(form(view)).toBeNull();
  expect(buttonNamed(view, 'Tomar el control')).toBeTruthy();
});

it('quien ya lo anota vuelve a entrar en la pantalla de anotar, también sin conexión', async () => {
  const match = await prepare();
  const { live, start, leave } = await open(match);
  await start();
  leave();
  online = false;
  const { view } = await open(match, live);
  expect(view.querySelectorAll('.live-score')).toHaveLength(2);
});

it('empezado en otra pestaña del dispositivo, se sigue desde lo anotado', async () => {
  const match = await prepare();
  const live = new MemoryLiveMatchRepository();
  const first = await open(match, live);
  const second = await open(match, live);
  await first.start();
  first.view.querySelector<HTMLButtonElement>('.live-score')!.click();
  await settle();
  await second.start();
  expect([...second.view.querySelectorAll('.live-points')].map((node) => node.textContent)).toEqual(['1', '0']);
  await vi.waitFor(async () => expect((await cloudMatch(match)).events).toHaveLength(2));
});

it('sin conexión al abrirlo, lo explica y se puede reintentar', async () => {
  const match = await prepare();
  online = false;
  const { view } = await open(match);
  expect(view.querySelector('[role="alert"]')?.textContent).toContain('Hace falta conexión a internet');
  online = true;
  buttonNamed(view, 'Reintentar').click();
  await settle();
  expect(form(view)).not.toBeNull();
});

it('sin conexión al empezar, conserva lo escrito y se puede reintentar', async () => {
  const match = await prepare();
  const { view, live, start } = await open(match);
  type(labelled(view, 'Nombre del equipo local'), 'Marea A');
  online = false;
  await start();
  expect(view.textContent).toContain('No se ha podido conectar.');
  expect(await live.list()).toEqual([]);
  online = true;
  await start();
  expect((await live.get(match.id))!.teams.A.name).toBe('Marea A');
});

it('si no se puede guardar en el dispositivo, lo dice y otro intento sirve', async () => {
  const match = await prepare();
  const { view, live, start } = await open(match);
  const save = vi.spyOn(live, 'save').mockRejectedValueOnce(new Error('Sin espacio'));
  choose(view, 'Saca primero', 'B');
  await start();
  expect(view.textContent).toContain('no se ha podido guardar el partido en este dispositivo');
  save.mockRestore();
  await start();
  expect((await live.get(match.id))!.firstServe).toBe('B');
});

it('un enlace incorrecto se explica y no ofrece anotar', async () => {
  const match = await prepare();
  const { view } = await open({ ...match, key: newEditKey() });
  expect(view.querySelector('[role="alert"]')?.textContent).toContain('Este enlace no sirve');
  expect(form(view)).toBeNull();
  expect(view.querySelector('button')).toBeNull();
});
