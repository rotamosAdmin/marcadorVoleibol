// @vitest-environment jsdom
// «Punto de partida» en los ajustes del partido y los dorsales de un set empezado (D3, 2.4 y 2.5 de
// `empezar-partido-ya-comenzado`).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { closeSet, createLiveMatch, scorePoint, viewLiveMatch, withReadCode, type LiveMatch } from '../domain/live-match';
import { currentLineup, putLineup } from '../domain/live-rotation';
import { LINEUP } from '../domain/match-log.testing';
import type { InitialState, TeamId } from '../domain/project';
import type { LiveCloudClient } from '../services/live-cloud-client';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { DEFAULT_LIVE_OPTIONS } from '../storage/live-options';
import { installDialogs, labelled, named, setChecked, submit, type } from '../util/dom.testing';
import { createLiveView } from './live-view';

const controllers: AbortController[] = [];
Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });
Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true });
installDialogs();

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('No se debe llamar a la red')));
});
afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const from = (over: Partial<InitialState> = {}): InitialState => ({
  setNumber: 1,
  previousSets: { kind: 'results', results: [] },
  score: { A: 0, B: 0 },
  serving: 'A',
  timeouts: { A: 0, B: 0 },
  ...over,
});
const create = (initialState = from(), rotation?: TeamId): LiveMatch =>
  withReadCode(
    createLiveMatch({
      teams: { A: { name: 'Marea', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
      initialState,
      ...(rotation && { rotation: { team: rotation } }),
    }),
    'K7M4QX',
  );

async function open(match: LiveMatch) {
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const controller = new AbortController();
  controllers.push(controller);
  const never = () => new Promise(() => undefined);
  const view = createLiveView(
    live,
    { load: () => 'light', save: () => undefined },
    { load: () => DEFAULT_LIVE_OPTIONS, save: () => undefined },
    match.id,
    match.cloud.editKey,
    controller.signal,
    { create: never, send: never } as unknown as LiveCloudClient,
  );
  document.body.replaceChildren(view);
  await settle();
  const points = () => [...view.querySelectorAll('.live-points')].map((node) => node.textContent);
  return { view, points, saved: async () => (await live.get(match.id))! };
}

const sheet = () => document.querySelector<HTMLDialogElement>('dialog.live-settings');
const fold = () => sheet()!.querySelector<HTMLDetailsElement>('.live-settings__start');
const openSettings = (view: HTMLElement) => view.querySelector<HTMLButtonElement>('.live-settings-button')!.click();
const save = async () => {
  submit(sheet()!.querySelector('form')!);
  await settle();
};
const choose = (name: string, value: string) =>
  sheet()!.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!.click();
const pair = (label: string, a: string, b: string) => {
  type(named(sheet()!, `${label}, Marea`), a);
  type(named(sheet()!, `${label}, Ugao`), b);
};
const TOGGLE = 'El partido ya ha empezado';

it('sin nada anotado, un partido creado a 0-0 por error pasa al set y los puntos que se indican', async () => {
  const match = create();
  const { view, points, saved } = await open(match);
  openSettings(view);
  expect(fold()!.open).toBe(false);
  setChecked(labelled(fold()!, TOGGLE), true);
  choose('live-start-set', '2');
  pair('Puntos', '7', '5');
  pair('Set 1', '25', '23');
  choose('live-start-serve', 'B');
  await save();
  expect(sheet()).toBeNull();
  expect(points()).toEqual(['7', '5']);
  const fixed = await saved();
  expect(fixed.revision).toBe(match.revision + 1);
  expect(viewLiveMatch(fixed).state).toMatchObject({ setsWon: { A: 1, B: 0 }, set: { setNumber: 2, serving: 'B' } });
});

it('apagarlo vuelve al principio y conserva los dorsales puestos', async () => {
  const { view, saved } = await open(putLineup(create(from({ score: { A: 13, B: 10 } }), 'A'), 'A', LINEUP));
  openSettings(view);
  expect(labelled(fold()!, TOGGLE).checked).toBe(true);
  setChecked(labelled(fold()!, TOGGLE), false);
  await save();
  const match = await saved();
  expect(match).not.toHaveProperty('initialState');
  expect(viewLiveMatch(match).state.set!.score).toEqual({ A: 0, B: 0 });
  expect(currentLineup(match, 'A')).toEqual(LINEUP);
});

it('guardar sin tocarlo no cambia el partido', async () => {
  const match = create(from({ score: { A: 13, B: 10 }, serving: 'B' }));
  const { view, saved } = await open(match);
  openSettings(view);
  await save();
  expect(await saved()).toEqual(match);
});

it('el punto de partida y el formato se pueden cambiar a la vez', async () => {
  const { view, saved } = await open(create(from({ score: { A: 13, B: 10 } })));
  openSettings(view);
  choose('live-best-of', '5');
  choose('live-start-set', '5');
  setChecked(labelled(fold()!, 'Solo cuántos ganó cada equipo'), true);
  pair('Sets ganados', '2', '2');
  await save();
  const match = await saved();
  expect(match.rules.bestOf).toBe(5);
  expect(viewLiveMatch(match).state.set).toMatchObject({ setNumber: 5, rules: { targetPoints: 15 } });
});

it('si no se puede dar, no se guarda: abre el grupo, lo explica y enfoca el campo', async () => {
  const match = create();
  const { view, saved } = await open(match);
  openSettings(view);
  setChecked(labelled(fold()!, TOGGLE), true);
  pair('Puntos', '25', '20');
  await save();
  expect(fold()!.open).toBe(true);
  expect(fold()!.querySelector('.error')!.textContent).toContain('25-20 el set ya estaría terminado');
  expect(document.activeElement).toBe(named(sheet()!, 'Puntos, Marea'));
  expect(await saved()).toEqual(match);
});

it('con algo anotado, desde el set 1 no se ofrece', async () => {
  const { view } = await open(scorePoint(create(from({ score: { A: 13, B: 10 } })), 'A'));
  openSettings(view);
  expect(fold()).toBeNull();
});

const unknown = (A: number, B: number) => from({ setNumber: 2, previousSets: { kind: 'won', won: { A, B } } });

it('con algo anotado, solo los sets anteriores, sin cambiar lo anotado', async () => {
  const match = scorePoint(create(unknown(1, 0)), 'A');
  const { view, saved } = await open(match);
  openSettings(view);
  expect([...fold()!.querySelectorAll('label')].some((label) => label.textContent === TOGGLE)).toBe(false);
  expect(fold()!.querySelector('[aria-label="Puntos, Marea"]')).toBeNull();
  setChecked(labelled(fold()!, 'Con sus resultados'), true);
  pair('Set 1', '25', '21');
  await save();
  const fixed = await saved();
  expect(fixed.events).toEqual(match.events);
  expect(viewLiveMatch(fixed).results).toEqual([{ score: { A: 25, B: 21 }, winner: 'A' }]);
});

it('no guarda unos sets anteriores con los que el partido habría terminado antes', async () => {
  let match = create(unknown(0, 1));
  for (let point = 0; point < 25; point++) match = scorePoint(match, 'A');
  match = scorePoint(closeSet(match), 'A');
  const { view, saved } = await open(match);
  openSettings(view);
  pair('Sets ganados', '1', '0');
  await save();
  expect(fold()!.open).toBe(true);
  expect(fold()!.querySelector('.error')!.textContent).toContain('habría terminado en el set 2');
  expect(await saved()).toEqual(match);
});

/** Las ventanas de los dorsales salen con el repaso de las cuentas atrás (250 ms). */
const countdown = () => new Promise((resolve) => setTimeout(resolve, 300));
const lineupWindow = () => document.querySelector<HTMLDialogElement>('.lineup-dialog');

it.each<[TeamId, string]>([
  ['A', 'en la 1, quien saca'],
  ['B', 'saca el rival'],
])('con el set empezado y el saque de %s, pide los dorsales de ese momento', async (serving, note) => {
  await open(create(from({ score: { A: 13, B: 10 }, serving }), 'A'));
  await countdown();
  expect(lineupWindow()!.querySelector('.lineup-note')!.textContent).toContain(note);
  expect(lineupWindow()!.querySelector('[type="submit"]')!.textContent).toBe('Guardar');
});

it('a 0-0 la ventana de los dorsales es la de siempre', async () => {
  await open(create(from({ setNumber: 2, previousSets: { kind: 'results', results: [{ A: 25, B: 18 }] } }), 'A'));
  await countdown();
  expect(lineupWindow()!.querySelector('.lineup-note')).toBeNull();
  expect(lineupWindow()!.querySelector('[type="submit"]')!.textContent).toBe('Empezar set');
});

it('con algo ya anotado a mitad de set no se piden solos', async () => {
  await open(scorePoint(create(from({ score: { A: 13, B: 10 } }), 'A'), 'A'));
  await countdown();
  expect(lineupWindow()).toBeNull();
});
