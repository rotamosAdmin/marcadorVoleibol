// @vitest-environment jsdom
// Fallos de saque y rotación en «Estadísticas» (`rotaciones-en-directo`, D7): al anotar, al seguir un
// partido terminado y en el estudio.
import { afterEach, describe, expect, it } from 'vitest';
import { matchStatsScreen } from '../components/match-stats-screen';
import { createProject } from '../domain/create-project';
import { closeSet, createLiveMatch, scorePoint, startNextSet, type LiveMatch } from '../domain/live-match';
import { withReadCode } from '../domain/live-match';
import { lineup, serviceError, setEnd, setStart } from '../domain/match-log.testing';
import type { MatchEvent, Project } from '../domain/project';
import { combineStats, projectShare } from '../domain/project-stats';
import type { LiveCloudClient } from '../services/live-cloud-client';
import type { LiveThemeStorage } from '../storage/live-theme';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { createFollowStatsView, createLiveStatsView } from './stats-view';

const theme: LiveThemeStorage = { load: () => 'light', save: () => undefined };
const controllers: AbortController[] = [];
const signal = () => {
  const controller = new AbortController();
  controllers.push(controller);
  return controller.signal;
};

// jsdom no trae `document.fonts`: la pantalla precarga las tipografías de la imagen al abrirse.
Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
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

const finished = (): LiveMatch => {
  let match = newMatch();
  for (let set = 0; set < 2; set++) {
    if (set > 0) match = startNextSet(match, 'A');
    for (let point = 0; point < 25; point++) match = scorePoint(match, 'A');
    match = closeSet(match);
  }
  return match;
};

/** Set 1 con dorsales del local y un fallo de cada equipo; set 2 sin nada de eso. */
const withRotation = (): LiveMatch => ({
  ...newMatch(),
  events: [
    setStart(),
    lineup('A'),
    serviceError('B'),
    serviceError('A'),
    ...Array.from({ length: 24 }, () => serviceError('A')).map((event) => ({ ...event, payload: {} })),
    setEnd(),
    setStart({ setNumber: 2 }),
    serviceError('B'),
  ] as MatchEvent[],
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const texts = (root: ParentNode, selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent);

async function liveStats(match: LiveMatch): Promise<HTMLElement> {
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const view = createLiveStatsView(live, theme, match.id, signal());
  await tick();
  return view;
}

async function followStats(match: LiveMatch): Promise<HTMLElement> {
  const cloud = { readLog: async () => ({ kind: 'record', record: { match } }) } as unknown as LiveCloudClient;
  const view = createFollowStatsView(theme, 'K7M4QX', signal(), cloud);
  await tick();
  return view;
}

describe.each([
  { name: 'al anotar', open: liveStats },
  { name: 'al seguir un partido', open: followStats },
])('estadísticas $name', ({ open }) => {
  it('sin fallos ni rotación se ven como hasta ahora', async () => {
    const view = await open(finished());
    expect(view.querySelectorAll('.stats-set')).toHaveLength(2);
    expect(view.querySelector('.stats-errors, .stats-rotation, .stats-total, .stats-rotation-table')).toBeNull();
  });

  it('cada set dice sus fallos y «Partido» los suma', async () => {
    const view = await open(withRotation());
    const sets = [...view.querySelectorAll('.stats-set')];
    expect(sets.map((set) => texts(set, '.stats-errors .stats-box'))).toEqual([
      ['1', '1'],
      ['1', '0'],
    ]);
    const total = view.querySelector('.stats-total')!;
    expect(texts(total, '.stats-errors .stats-box')).toEqual(['2', '1']);
  });

  it('la tabla solo está en el set con dorsales, plegada, y en «Partido»', async () => {
    const view = await open(withRotation());
    const [first, second] = [...view.querySelectorAll('.stats-set')];
    expect(second!.querySelector('table.stats-rotation-table')).toBeNull();
    const details = first!.querySelector<HTMLDetailsElement>('details.stats-rotation')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('caption')?.textContent).toBe('Peñón');
    const total = view.querySelector('.stats-total')!;
    expect(texts(total, 'tbody th')).toEqual(texts(details, 'tbody th'));
    expect(texts(total, 'tbody th')).toContain('14');
    expect(total.querySelectorAll('tbody tr:first-child td')).toHaveLength(6);
  });

  it('con un solo set la tabla se ve abierta y no se repite', async () => {
    const match = { ...newMatch(), events: [setStart(), lineup('A'), serviceError('B')] };
    const view = await open(match);
    expect(view.querySelector<HTMLDetailsElement>('details.stats-rotation')?.open).toBe(true);
    expect(view.querySelector('.stats-total')).toBeNull();
  });
});

describe('estadísticas en el estudio', () => {
  const player = (number: number, name: string) => ({ number, name, libero: false, captain: false, nameAdjust: 0 });
  const project = (setNumber: number, events: MatchEvent[], players = [player(14, 'Ane')]): Project => {
    const base = createProject({ name: `Set ${setNumber}` });
    return {
      ...base,
      teams: { ...base.teams, A: { ...base.teams.A, players } },
      initialState: { ...base.initialState, setNumber, previousSets: { kind: 'won', won: { A: 0, B: 0 } } },
      events,
    };
  };
  const events = (setNumber: number): MatchEvent[] => [setStart({ setNumber }), lineup('A'), serviceError('B')];
  const screen = (main: Project, picks: (Project | null)[]) =>
    matchStatsScreen(projectShare(main, combineStats(main, picks), true), '#', () => undefined);

  it('pone el nombre junto al dorsal de quien está en «Equipos»', () => {
    const view = screen(project(1, events(1)), []);
    expect(texts(view, 'tbody th.stats-player')).toEqual(['14 Ane']);
  });

  it('sin alineación se ven solo los dorsales', () => {
    const view = screen(project(1, events(1), []), []);
    expect(texts(view, 'tbody th.stats-player')).toEqual(['14']);
  });

  it('suma los sets de varios proyectos', () => {
    const first = project(1, [...events(1), ...Array.from({ length: 25 }, () => serviceError('A')), setEnd()]);
    const view = screen(project(2, events(2)), [first]);
    const total = view.querySelector('.stats-total')!;
    expect(texts(total, '.stats-errors .stats-box')).toEqual(['2', '1']);
  });
});
