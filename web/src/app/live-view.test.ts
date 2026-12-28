// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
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
import type { LiveThemeStorage } from '../storage/live-theme';
import { createLiveView } from './live-view';

const theme: LiveThemeStorage = { load: () => 'light', save: () => undefined };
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
  const view = createLiveView(live, theme, match.id, null, controller.signal, failingCloud);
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
