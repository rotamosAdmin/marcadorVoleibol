// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  addTimeout,
  closeSet,
  createLiveMatch,
  markGone,
  scorePoint,
  startNextSet,
  withReadCode,
  type LiveMatch,
} from '../domain/live-match';
import type { LiveCloudClient } from '../services/live-cloud-client';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { DEFAULT_LIVE_OPTIONS, type LiveOptions, type LiveOptionsStorage } from '../storage/live-options';
import type { LiveThemeStorage } from '../storage/live-theme';
import { createLiveView } from './live-view';

const theme: LiveThemeStorage = { load: () => 'light', save: () => undefined };
/** Lo elegido en el dispositivo, en memoria. */
let stored: LiveOptions = DEFAULT_LIVE_OPTIONS;
const options: LiveOptionsStorage = { load: () => stored, save: (next) => (stored = next) };
const controllers: AbortController[] = [];

/** Un cliente de la nube que falla si se le llama: la pantalla no debe usarlo. */
const calls: string[] = [];
const failingCloud = new Proxy({} as LiveCloudClient, {
  get: (_, name) => {
    calls.push(String(name));
    throw new Error(`No se debe llamar a la nube (${String(name)})`);
  },
});

// jsdom no trae `document.fonts`: la pantalla precarga las tipografías de la imagen al abrirse.
Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });

/** jsdom no trae `matchMedia` ni pantalla completa. */
const stubDisplay = (installed: boolean, fullscreenEnabled: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: installed && query === '(display-mode: standalone)',
  }));
  Object.defineProperty(document, 'fullscreenEnabled', { value: fullscreenEnabled, configurable: true });
};

beforeEach(() => {
  calls.length = 0;
  stored = DEFAULT_LIVE_OPTIONS;
  stubDisplay(false, false);
  vi.stubGlobal('fetch', () => Promise.reject(new Error('No se debe llamar a la red')));
});

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
  vi.unstubAllGlobals();
});

const newMatch = (): LiveMatch =>
  withReadCode(
    createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    }),
    'K7M4QX',
  );

const winSet = (match: LiveMatch): LiveMatch => {
  let won = match;
  for (let point = 0; point < 25; point++) won = scorePoint(won, 'A');
  return closeSet(won);
};

async function open(match: LiveMatch): Promise<{ view: HTMLElement; live: MemoryLiveMatchRepository }> {
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const controller = new AbortController();
  controllers.push(controller);
  const view = createLiveView(live, theme, options, match.id, null, controller.signal, failingCloud);
  document.body.replaceChildren(view);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { view, live };
}

const links = (view: HTMLElement) => [...view.querySelectorAll('a')].map((link) => link.textContent);

it('un partido terminado del histórico abre su final sin pedir ni enviar nada a la nube', async () => {
  const finished = markGone(winSet(startNextSet(winSet(newMatch()), 'A')));
  const { view } = await open(finished);
  expect(view.querySelector('.live-summary')?.hasAttribute('hidden')).toBe(false);
  expect(view.querySelector('.live-summary')?.textContent).toContain('Estadísticas');
  expect(view.querySelector<HTMLElement>('.live-share')?.hidden).toBe(true);
  expect(view.querySelector('.live-undo')).toBeNull();
  expect(view.querySelector('.live-status')?.textContent).toBe('');
  expect(calls).toEqual([]);
});

it('un partido del histórico sin terminar muestra su marcador y no deja anotar', async () => {
  const unfinished = markGone(scorePoint(newMatch(), 'B'));
  const { view, live } = await open(unfinished);
  const scores = [...view.querySelectorAll<HTMLButtonElement>('.live-score')];
  expect(scores.map((button) => button.textContent)).toEqual(['0', '1']);
  expect(scores.every((button) => button.disabled)).toBe(true);
  scores[0]!.disabled = false;
  scores[0]!.click();
  expect((await live.get(unfinished.id))!.events).toEqual(unfinished.events);
  expect(view.querySelector<HTMLButtonElement>('.live-settings-button')?.disabled).toBe(true);
  expect(links(view)).toContain('Estadísticas');
  expect(view.querySelector('.live-undo')).toBeNull();
  expect(calls).toEqual([]);
});

it.each([
  { name: 'en el navegador que la permite ofrece la pantalla completa', installed: false, enabled: true, hidden: false },
  { name: 'instalada como aplicación no ofrece la pantalla completa', installed: true, enabled: true, hidden: true },
  { name: 'en el navegador que no la permite no la ofrece', installed: false, enabled: false, hidden: true },
])('$name', async ({ installed, enabled, hidden }) => {
  stubDisplay(installed, enabled);
  const { view } = await open(markGone(newMatch()));
  expect(view.querySelector<HTMLElement>('.live-fullscreen')?.hidden).toBe(hidden);
});

/** Los botones de una clase, en el orden en que se ven: local y visitante. */
const buttons = (view: HTMLElement, selector: string) => [...view.querySelectorAll<HTMLButtonElement>(selector)];
const scores = (view: HTMLElement) => buttons(view, '.live-score').map((button) => button.textContent);
const disabled = (view: HTMLElement) => buttons(view, '.live-fault').map((button) => button.disabled);

/** Los partidos abiertos aquí intentan enviarse a la nube, que no responde. */
async function openScoring(match: LiveMatch) {
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const controller = new AbortController();
  controllers.push(controller);
  const never = () => new Promise(() => undefined);
  const cloud = { create: never, send: never } as unknown as LiveCloudClient;
  const view = createLiveView(live, theme, options, match.id, match.cloud.editKey, controller.signal, cloud);
  document.body.replaceChildren(view);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { view, live };
}

it('«Fallo de saque» solo está habilitado para quien saca', async () => {
  const { view } = await openScoring(newMatch());
  expect(disabled(view)).toEqual([false, true]);
  buttons(view, '.live-score')[1]!.click();
  expect(disabled(view)).toEqual([true, false]);
});

it('con un toque suma el punto al rival y registra el fallo, y «Deshacer» lo quita de una vez', async () => {
  const match = newMatch();
  const { view, live } = await openScoring(match);
  buttons(view, '.live-fault')[0]!.click();
  expect(scores(view)).toEqual(['0', '1']);
  expect(disabled(view)).toEqual([true, false]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect((await live.get(match.id))!.events.at(-1)).toMatchObject({ team: 'B', payload: { serviceError: true } });
  view.querySelector<HTMLButtonElement>('.live-undo')!.click();
  expect(scores(view)).toEqual(['0', '0']);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect((await live.get(match.id))!.events).toEqual(match.events);
});

it('sin juego no se puede pulsar', async () => {
  const { view } = await open(markGone(newMatch()));
  expect(disabled(view)).toEqual([true, true]);
  const between = await openScoring(winSet(newMatch()));
  expect(disabled(between.view)).toEqual([true, true]);
});

it('con la cuenta atrás en marcha el tiempo muerto muestra solo el tiempo y el fallo se puede pulsar', async () => {
  const { view } = await openScoring(addTimeout(newMatch(), 'A'));
  const timeout = view.querySelector('.live-timeout')!;
  expect(timeout.classList.contains('running')).toBe(true);
  expect(timeout.textContent).toMatch(/^Tiempo muerto00:\d\d$/);
  expect(timeout.querySelector('span')!.classList.contains('visually-hidden')).toBe(true);
  expect(disabled(view)).toEqual([false, true]);
  buttons(view, '.live-fault')[0]!.click();
  expect(timeout.classList.contains('running')).toBe(false);
  expect(timeout.textContent).toBe('Tiempo muerto');
});

it('se puede ocultar en los ajustes y el dispositivo lo recuerda', async () => {
  // jsdom no abre diálogos.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  const match = newMatch();
  const { view } = await openScoring(match);
  view.querySelector<HTMLButtonElement>('.live-settings-button')!.click();
  const toggle = [...document.querySelectorAll<HTMLLabelElement>('.live-settings label')].find(
    (label) => label.textContent === 'Fallo de saque',
  )!;
  toggle.querySelector('input')!.click();
  document.querySelector<HTMLButtonElement>('.live-settings [type="submit"]')!.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(stored).toEqual({ ...DEFAULT_LIVE_OPTIONS, serviceError: false });
  expect(buttons(view, '.live-fault').map((button) => button.hidden)).toEqual([true, true]);
  const reopened = await openScoring(match);
  expect(buttons(reopened.view, '.live-fault').map((button) => button.hidden)).toEqual([true, true]);
});

it('en un partido ya comenzado, los ajustes no guardan reglas que no admiten su punto de partida', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  const { teams } = newMatch();
  const match = createLiveMatch({
    teams,
    bestOf: 3,
    firstServe: 'A',
    initialState: {
      setNumber: 2,
      previousSets: { kind: 'won', won: { A: 1, B: 0 } },
      score: { A: 20, B: 10 },
      serving: 'A',
      timeouts: { A: 0, B: 0 },
    },
  });
  const { view } = await openScoring(withReadCode(match, 'K7M4QX'));
  view.querySelector<HTMLButtonElement>('.live-settings-button')!.click();
  const points = (set: number) => document.querySelector<HTMLInputElement>(`[aria-label="Set ${set}: puntos"]`)!;
  // El set 1 ya se jugó, aunque no se sepan sus puntos.
  expect([points(1).disabled, points(2).disabled]).toEqual([true, false]);
  points(2).value = '15';
  document.querySelector<HTMLButtonElement>('.live-settings [type="submit"]')!.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(document.querySelector('.live-settings')?.textContent).toContain('20-10 el set ya estaría terminado');
});
