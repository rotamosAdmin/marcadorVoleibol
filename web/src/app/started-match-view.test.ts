// @vitest-environment jsdom
// Cómo se ve un partido empezado a anotar ya comenzado: seguir, estadísticas y PDF (D4, D5).
import { afterEach, expect, it } from 'vitest';
import { toCloudMatch } from '../domain/live-cloud';
import { closeSet, createLiveMatch, scorePoint, viewLiveMatch, withReadCode, type LiveMatch } from '../domain/live-match';
import { summarizeLiveMatch } from '../domain/live-summary';
import { matchShare } from '../domain/match-share';
import type { InitialState, TeamId } from '../domain/project';
import { matchPdf } from '../format/match-pdf';
import type { LiveCloudClient } from '../services/live-cloud-client';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import type { LiveThemeStorage } from '../storage/live-theme';
import { createFollowView } from './follow-view';
import { createLiveStatsView } from './stats-view';

const theme: LiveThemeStorage = { load: () => 'light', save: () => undefined };
const controllers: AbortController[] = [];
const signal = () => {
  const controller = new AbortController();
  controllers.push(controller);
  return controller.signal;
};

// jsdom no trae `document.fonts`.
Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const texts = (root: ParentNode, selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent);

const create = (initialState: InitialState) =>
  withReadCode(
    createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
      initialState,
    }),
    'K7M4QX',
  );
const base = { serving: 'A', timeouts: { A: 0, B: 0 } } as const;
const unknown = () => create({ ...base, setNumber: 2, previousSets: { kind: 'won', won: { A: 1, B: 0 } }, score: { A: 0, B: 0 } });
const midSet = () =>
  create({ ...base, setNumber: 2, previousSets: { kind: 'results', results: [{ A: 25, B: 21 }] }, score: { A: 8, B: 5 } });

const win = (match: LiveMatch, team: TeamId) => {
  let current = match;
  while (viewLiveMatch(current).phase !== 'set_won') current = scorePoint(current, team);
  return closeSet(current);
};

async function follow(match: LiveMatch): Promise<HTMLElement> {
  const cloudMatch = toCloudMatch(match);
  const cloud = {
    readSummary: async () => ({ kind: 'summary', summary: summarizeLiveMatch(cloudMatch) }),
    readLog: async () => ({ kind: 'record', record: { match: cloudMatch } }),
  } as unknown as LiveCloudClient;
  const view = createFollowView(theme, 'K7M4QX', signal(), cloud);
  await tick();
  return view;
}

async function stats(match: LiveMatch): Promise<HTMLElement> {
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const view = createLiveStatsView(live, theme, match.id, signal());
  await tick();
  return view;
}

it('al seguir, sin los puntos del primer set, el que termina figura como «Set 2»', async () => {
  const view = await follow(win(unknown(), 'B'));
  expect(texts(view, '.set-results li')).toEqual(['Set 1: Sin datos', 'Set 2: 0 – 25 · Ugao']);
});

it('al seguir, los anteriores sin puntos ya salen antes de terminar ningún set', async () => {
  const view = await follow(unknown());
  expect(texts(view, '.set-results li')).toEqual(['Set 1: Sin datos']);
});

it('la ventana de fin de partido numera los parciales si faltan los primeros', async () => {
  const view = await follow(win(win(unknown(), 'A'), 'A'));
  expect(texts(view, '.match-end__partials span')).toEqual(['Set 1: sin datos', 'Set 2: 25-0', 'Set 3: 25-0']);
});

it('las estadísticas señalan el tanteo de partida y omiten su duración, la total y la hora', async () => {
  const view = await stats(win(win(midSet(), 'A'), 'A'));
  const [first, second, third] = [...view.querySelectorAll('.stats-set')];
  expect(texts(first!, '.stats-missing')).toEqual(['Sin datos']);
  expect(texts(first!, '.stats-box--final')).toEqual(['25', '21']);
  expect(texts(second!, '.stats-start')).toEqual(['Empezado en 8-5']);
  expect(second!.querySelector('.stats-icon-text')).toBeNull();
  expect([...second!.querySelectorAll('.stats-correction')].map((node) => node.getAttribute('aria-label'))).toEqual([
    'Tanteo de partida: 8',
    'Tanteo de partida: 5',
  ]);
  expect(third!.querySelector('.stats-icon-text')).not.toBeNull();
  expect(third!.querySelector('.stats-start')).toBeNull();
  expect(view.querySelector('.stats-head .stats-icon-text')).toBeNull();
});

it('sin los resultados anteriores, las estadísticas muestran el set con su número y sin puntos', async () => {
  const view = await stats(win(unknown(), 'A'));
  const [first] = [...view.querySelectorAll('.stats-set')];
  expect(first!.querySelector('.stats-set-title')?.textContent).toBe('Set 1');
  expect(texts(first!, '.stats-box--final')).toEqual(['', '']);
  expect(texts(first!, '.stats-missing')).toEqual(['Sin datos']);
});

it.each([
  { name: 'con los resultados anteriores', match: midSet, start: true },
  { name: 'sin ellos', match: unknown, start: false },
])('el PDF, $name, dice «Sin datos» y no da la duración total', ({ match, start }) => {
  const pdf = new TextDecoder('latin1').decode(matchPdf(matchShare(win(match(), 'A')), null));
  expect(pdf).toContain('(Sin datos) Tj');
  expect(pdf).not.toContain('(Duraci');
  expect(pdf.includes('Empezado en 8-5')).toBe(start);
});
