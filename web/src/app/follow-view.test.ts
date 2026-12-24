// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import type { LiveCloudClient, SummaryResult } from '../services/live-cloud-client';
import type { LiveThemeStorage } from '../storage/live-theme';
import { createFollowView } from './follow-view';

const theme: LiveThemeStorage = { load: () => 'light', save: () => undefined };
const controllers: AbortController[] = [];

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
});

/** La pantalla de seguir con un cliente que responde siempre `result`. */
async function open(code: string, result: SummaryResult): Promise<HTMLElement> {
  const controller = new AbortController();
  controllers.push(controller);
  const cloud = { readSummary: async () => result } as unknown as LiveCloudClient;
  const view = createFollowView(theme, code, controller.signal, cloud);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return view;
}

const headings = (view: HTMLElement) => [...view.querySelectorAll('h1')].map((h) => h.textContent);

it('un código no válido tiene un encabezado de primer nivel', async () => {
  expect(headings(await open('!', { kind: 'unavailable' }))).toEqual(['Código no válido']);
});

it('un partido que no existe anuncia que no se ha encontrado', async () => {
  expect(headings(await open('K7M4QX', { kind: 'missing' }))).toEqual(['Partido no encontrado']);
});

it('un partido que no se puede cargar tiene su encabezado', async () => {
  expect(headings(await open('K7M4QX', { kind: 'unavailable' }))).toEqual(['Partido sin cargar']);
});
