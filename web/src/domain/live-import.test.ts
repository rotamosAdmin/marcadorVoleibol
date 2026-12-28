import { describe, expect, it } from 'vitest';
import { toCloudMatch, type CloudMatchRecord } from './live-cloud';
import {
  conflictMessage,
  isStillLive,
  liveMatchName,
  overviewLiveMatch,
  projectFromSavedMatch,
  projectsFromLiveMatch,
  sameLiveSource,
  setLabel,
} from './live-import';
import {
  changeRules,
  closeSet,
  createLiveMatch,
  scorePoint,
  startNextSet,
  type LiveMatch,
} from './live-match';
import { LINEUP, lineup, serviceError, substitution } from './match-log.testing';
import { currentState, replay } from './match-state';
import type { InitialState, MatchEvent, PreviousSets, Project, TeamId } from './project';
import { validateInitialState } from './volleyball-rules';

const at = (time: string) => new Date(`2026-12-09T${time}Z`);

const start = () =>
  createLiveMatch(
    {
      teams: { A: { name: 'Peñón', color: '#facc15' }, B: { name: 'Ugao Miraballes', color: '#1d4ed8' } },
      bestOf: 3,
      firstServe: 'B',
    },
    at('18:00:00.000'),
  );

const play = (match: LiveMatch, teams: string) =>
  [...teams].reduce((current, team) => scorePoint(current, team as TeamId), match);

/** Set ganado por `team` con ese marcador; el último punto es suyo. */
const winSet = (match: LiveMatch, team: TeamId, mine: number, theirs: number) => {
  const other: TeamId = team === 'A' ? 'B' : 'A';
  return closeSet(play(match, other.repeat(theirs) + team.repeat(mine)));
};

const record = (match: LiveMatch): CloudMatchRecord => ({ code: 'ABC234', match: toCloudMatch(match) });

/** 25-21 para el local; el set 2 lo empieza sacando el visitante y va 3-1. */
const inSecondSet = () => play(startNextSet(winSet(start(), 'A', 25, 21), 'B'), 'BAAB');

/** 25-21, 18-25 y 15-10. */
const finished = () => {
  let match = winSet(start(), 'A', 25, 21);
  match = winSet(startNextSet(match, 'A'), 'B', 25, 18);
  return winSet(startNextSet(match, 'B'), 'A', 15, 10);
};

describe('por sets', () => {
  it('el set 2 tras un 25-21 empieza en el set 2 con 1-0 en sets y solo sus eventos', () => {
    const [project] = projectsFromLiveMatch(record(inSecondSet()), { kind: 'sets', setNumbers: [2] });
    expect(project!.initialState).toEqual({
      setNumber: 2,
      previousSets: { kind: 'results', results: [{ A: 25, B: 21 }] },
      score: { A: 0, B: 0 },
      serving: 'B',
      timeouts: { A: 0, B: 0 },
    });
    expect(project!.events.map((event) => event.type)).toEqual([
      'set_start',
      'point',
      'point',
      'point',
      'point',
    ]);
    expect(project!.events[0]).toMatchObject({ type: 'set_start', payload: { setNumber: 2 } });
    expect(validateInitialState(project!.rules, project!.initialState)).toEqual([]);

    const state = currentState(project!);
    expect(state.setsWonBefore).toEqual({ A: 1, B: 0 });
    expect(state.set!.score).toEqual({ A: 2, B: 2 });
    expect(replay(project!).flatMap((step) => step.issues)).toEqual([]);
  });

  it('cada set da un proyecto con el nombre del partido y el número del set', () => {
    const projects = projectsFromLiveMatch(record(finished()), { kind: 'sets', setNumbers: [3, 1] });
    expect(projects.map((project) => project.match.name)).toEqual([
      'Peñón - Ugao Miraballes · Set 1',
      'Peñón - Ugao Miraballes · Set 3',
    ]);
    expect(new Set(projects.map((project) => project.id)).size).toBe(2);
    expect(projects.map((project) => project.liveSource)).toEqual([
      { code: 'ABC234', setNumber: 1 },
      { code: 'ABC234', setNumber: 3 },
    ]);
    const third = projects[1]!;
    expect(third.initialState.previousSets).toEqual({
      kind: 'results',
      results: [
        { A: 25, B: 21 },
        { A: 18, B: 25 },
      ],
    });
    expect(currentState(third).matchWinner).toBe('A');
    // El set decisivo, a 15.
    expect(third.events[0]).toMatchObject({ payload: { targetPoints: 15 } });
  });

  it('rechaza un set que no existe', () => {
    expect(() => projectsFromLiveMatch(record(start()), { kind: 'sets', setNumbers: [2] })).toThrow(
      'El partido no tiene set 2.',
    );
  });
});

describe('partido entero', () => {
  it('un proyecto con todos los sets y eventos, desde el set 1', () => {
    const match = finished();
    const [project, ...rest] = projectsFromLiveMatch(record(match), { kind: 'match' });
    expect(rest).toEqual([]);
    expect(project!.match.name).toBe('Peñón - Ugao Miraballes');
    expect(project!.events).toEqual(match.events);
    expect(project!.initialState).toMatchObject({ setNumber: 1, serving: 'B' });
    expect(project!.rules.bestOf).toBe(3);
    expect(project!.liveSource).toEqual({ code: 'ABC234', setNumber: null });
    expect(currentState(project!).setsWon).toEqual({ A: 2, B: 1 });
  });

  it('sin tiempos de vídeo, sin escudos ni jugadoras y con la fecha y la hora del partido', () => {
    const [project] = projectsFromLiveMatch(record(finished()), { kind: 'match' }, at('20:00:00.000'));
    expect(project!.events.every((event) => event.videoTimeMs === null)).toBe(true);
    expect(project!.teams.A).toEqual({
      name: 'Peñón',
      abbreviation: 'PEÑ',
      shortName: '',
      colors: { primary: '#facc15', secondary: '#facc15', text: '#000000' },
      logo: null,
      players: [],
    });
    expect(project!.teams.B).toMatchObject({ abbreviation: 'UGA', colors: { text: '#ffffff' } });
    const started = new Date('2026-12-09T18:00:00.000Z');
    const pad = (value: number) => String(value).padStart(2, '0');
    expect(project!.match).toMatchObject({
      date: `${started.getFullYear()}-${pad(started.getMonth() + 1)}-${pad(started.getDate())}`,
      time: `${pad(started.getHours())}:${pad(started.getMinutes())}`,
      videoDurationMs: null,
    });
    expect(project!.createdAt).toBe('2026-12-09T20:00:00.000Z');
  });
});

describe('resumen antes de importar', () => {
  it('de un partido en curso: los sets jugados y el que está en juego, avisando de que sigue', () => {
    const overview = overviewLiveMatch(record(inSecondSet()));
    expect(overview).toMatchObject({
      setsWon: { A: 1, B: 0 },
      inProgress: true,
      sets: [
        { setNumber: 1, score: { A: 25, B: 21 }, winner: 'A' },
        { setNumber: 2, score: { A: 2, B: 2 }, winner: null },
      ],
    });
    expect(liveMatchName(overview.teams)).toBe('Peñón - Ugao Miraballes');
  });

  it('se importa lo anotado hasta ese momento', () => {
    const [project] = projectsFromLiveMatch(record(inSecondSet()), { kind: 'match' });
    expect(currentState(project!)).toMatchObject({ set: { setNumber: 2, score: { A: 2, B: 2 } } });
  });

  it('de un partido terminado', () => {
    const overview = overviewLiveMatch(record(finished()));
    expect(overview.inProgress).toBe(false);
    expect(overview.sets.map((set) => set.winner)).toEqual(['A', 'B', 'A']);
  });

  it('un set ganado sin cerrar aún no tiene ganador', () => {
    const overview = overviewLiveMatch(record(play(start(), 'A'.repeat(25))));
    expect(overview.sets).toEqual([{ setNumber: 1, score: { A: 25, B: 0 }, winner: null, closed: false }]);
  });
});

it('reconoce lo ya importado del mismo partido y set', () => {
  const [whole] = projectsFromLiveMatch(record(finished()), { kind: 'match' });
  const [one, two] = projectsFromLiveMatch(record(finished()), { kind: 'sets', setNumbers: [1, 2] });
  const [again] = projectsFromLiveMatch(record(finished()), { kind: 'sets', setNumbers: [1] });
  expect(sameLiveSource(one!, again!)).toBe(true);
  expect(sameLiveSource(one!, two!)).toBe(false);
  expect(sameLiveSource(whole!, one!)).toBe(false);
  const other = { ...again!, liveSource: { code: 'XYZ789', setNumber: 1 } };
  expect(sameLiveSource(one!, other)).toBe(false);
});

describe('sigue en directo', () => {
  it('el partido entero, mientras no tenga ganador', () => {
    const [playing] = projectsFromLiveMatch(record(inSecondSet()), { kind: 'match' });
    const [over] = projectsFromLiveMatch(record(finished()), { kind: 'match' });
    expect(isStillLive(playing!)).toBe(true);
    expect(isStillLive(over!)).toBe(false);
  });

  it('un set, mientras no se cierre', () => {
    const [playing] = projectsFromLiveMatch(record(inSecondSet()), { kind: 'sets', setNumbers: [2] });
    const [closed] = projectsFromLiveMatch(record(inSecondSet()), { kind: 'sets', setNumbers: [1] });
    expect(isStillLive(playing!)).toBe(true);
    expect(isStillLive(closed!)).toBe(false);
  });

  it('un proyecto que no viene del directo, nunca', () => {
    const [project] = projectsFromLiveMatch(record(inSecondSet()), { kind: 'match' });
    const local = { ...project! };
    delete (local as { liveSource?: unknown }).liveSource;
    expect(isStillLive(local)).toBe(false);
  });
});

describe('reglas cambiadas al anotar', () => {
  it('al mejor de 3, a 21 y con 3 tiempos muertos: el proyecto las tiene y el marcador coincide', () => {
    const rules = {
      bestOf: 3 as const,
      sets: [
        { targetPoints: 21, minLead: 2, maxTimeouts: 3 },
        { targetPoints: 21, minLead: 2, maxTimeouts: 3 },
        { targetPoints: 15, minLead: 2, maxTimeouts: 3 },
      ],
    };
    let match = changeRules(start(), rules);
    match = winSet(match, 'A', 21, 15);
    match = winSet(startNextSet(match, 'A'), 'A', 21, 19);
    const [project] = projectsFromLiveMatch(record(match), { kind: 'match' });
    expect(project!.rules).toEqual(rules);
    expect(validateInitialState(project!.rules, project!.initialState)).toEqual([]);
    expect(replay(project!).flatMap((step) => step.issues)).toEqual([]);
    const state = currentState(project!);
    expect(state.resultsBefore).toEqual([{ score: { A: 21, B: 15 }, winner: 'A' }]);
    expect(state.set!.score).toEqual({ A: 21, B: 19 });
    expect(state.matchWinner).toBe('A');

    const [set2] = projectsFromLiveMatch(record(match), { kind: 'sets', setNumbers: [2] });
    expect(set2!.rules).toEqual(rules);
    expect(currentState(set2!).set!.score).toEqual({ A: 21, B: 19 });
  });
});

describe('texto de los sets al importar', () => {
  const set = { setNumber: 2, score: { A: 25, B: 21 }, winner: 'A', closed: true } as const;

  it('un set terminado solo lleva su marcador', () => {
    expect(setLabel(set)).toBe('Set 2: 25-21');
  });

  it('avisa del set en juego y del empatado', () => {
    expect(setLabel({ ...set, closed: false, winner: null })).toBe('Set 2: 25-21 (en juego)');
    expect(setLabel({ ...set, score: { A: 20, B: 20 }, winner: null })).toBe('Set 2: 20-20 (empate)');
  });
});

describe('pregunta al importar algo ya importado', () => {
  const project = (name: string) => ({ match: { name } }) as Parameters<typeof conflictMessage>[0][number];

  it('con uno, lo nombra en singular', () => {
    expect(conflictMessage([project('Peñón - Ugao')])).toBe(
      'Ya importaste esto antes: «Peñón - Ugao». ¿Qué quieres hacer? ' +
        'Al reemplazar se pierden los cambios hechos en el escritorio.',
    );
  });

  it('con varios, los nombra a todos', () => {
    expect(conflictMessage([project('Set 1'), project('Set 2')])).toContain(
      'Ya importaste antes parte de esto: «Set 1», «Set 2». ¿Qué quieres hacer con ellos?',
    );
  });
});

describe('rotación', () => {
  const add = (match: LiveMatch, ...events: MatchEvent[]): LiveMatch => ({
    ...match,
    events: [...match.events, ...events.map((event) => ({ ...event, videoTimeMs: null }))],
  });
  /** El set 1, con unos dorsales; el 2, que empieza sacando el visitante, con otros, un cambio y un fallo. */
  const rotated = () => {
    const first = winSet(add(start(), lineup('A', { positions: [21, 22, 23, 24, 25, 26], liberoFor: [] })), 'A', 25, 21);
    return add(startNextSet(first, 'B'), lineup('A'), substitution('A', 7, 5), serviceError('A'));
  };

  it('un set lleva sus dorsales, sus cambios y sus fallos de saque', () => {
    const [project] = projectsFromLiveMatch(record(rotated()), { kind: 'sets', setNumbers: [2] });
    expect(project!.events.map(({ type }) => type)).toEqual(['set_start', 'lineup', 'substitution', 'point']);
    expect(project!.events[1]).toMatchObject({ team: 'A', payload: LINEUP });
    expect(project!.events[3]).toMatchObject({ team: 'A', payload: { serviceError: true } });
    expect(currentState(project!).set!.lineups!.A!.positions).toEqual([5, 12, 10, 9, 3, 14]);
    expect(replay(project!).flatMap(({ issues }) => issues)).toEqual([]);
  });

  it('el partido entero los conserva, sin añadir a nadie a la alineación', () => {
    const match = rotated();
    const [project] = projectsFromLiveMatch(record(match), { kind: 'match' });
    expect(project!.events).toEqual(match.events);
    expect(project!.teams.A.players).toEqual([]);
    expect(replay(project!).flatMap(({ issues }) => issues)).toEqual([]);
  });
});

describe('partido ya comenzado', () => {
  const from = (previousSets: PreviousSets): InitialState => ({
    setNumber: 2,
    previousSets,
    score: { A: 8, B: 5 },
    serving: 'A',
    timeouts: { A: 1, B: 0 },
  });
  const KNOWN: PreviousSets = { kind: 'results', results: [{ A: 25, B: 21 }] };
  const UNKNOWN: PreviousSets = { kind: 'won', won: { A: 1, B: 0 } };
  /** Empezado en el set 2 a 8-5; lo gana el visitante 10-25 y el set 3 va 1-0. */
  const started = (previousSets: PreviousSets) => {
    const match = createLiveMatch({
      teams: start().teams,
      bestOf: 5,
      firstServe: 'A',
      initialState: from(previousSets),
    });
    return play(startNextSet(winSet(match, 'B', 20, 2), 'B'), 'A');
  };
  const valid = (project: Project) => {
    expect(validateInitialState(project.rules, project.initialState)).toEqual([]);
    expect(replay(project).flatMap(({ issues }) => issues)).toEqual([]);
  };

  it.each([
    ['con resultados', KNOWN],
    ['sin resultados', UNKNOWN],
  ])('entero, %s: conserva el punto de partida', (_, previousSets) => {
    const match = started(previousSets);
    const [project] = projectsFromLiveMatch(record(match), { kind: 'match' });
    expect(project!.initialState).toEqual(from(previousSets));
    expect(project!.events).toEqual(match.events);
    expect(currentState(project!).setsWon).toEqual({ A: 1, B: 1 });
    valid(project!);
    // El ZIP descargado del móvil lleva lo mismo.
    expect(projectFromSavedMatch(match).initialState).toEqual(from(previousSets));
  });

  it.each([
    ['con resultados', KNOWN],
    ['sin resultados', UNKNOWN],
  ])('el set en que se empezó, %s: con su tanteo y sus tiempos muertos', (_, previousSets) => {
    const [project] = projectsFromLiveMatch(record(started(previousSets)), { kind: 'sets', setNumbers: [2] });
    expect(project!.initialState).toEqual(from(previousSets));
    expect(replay(project!)[0]!.state).toMatchObject({
      setsWonBefore: { A: 1, B: 0 },
      set: { score: { A: 8, B: 5 }, timeouts: { A: 1, B: 0 } },
    });
    expect(currentState(project!)).toMatchObject({ closed: true, setWinner: 'B' });
    valid(project!);
  });

  it.each<[string, PreviousSets, PreviousSets]>([
    ['con resultados', KNOWN, { kind: 'results', results: [{ A: 25, B: 21 }, { A: 10, B: 25 }] }],
    ['sin resultados', UNKNOWN, { kind: 'won', won: { A: 1, B: 1 } }],
  ])('un set posterior, %s: a 0-0 con 1-1 en sets', (_, previousSets, expected) => {
    const [project] = projectsFromLiveMatch(record(started(previousSets)), { kind: 'sets', setNumbers: [3] });
    expect(project!.initialState).toEqual({
      setNumber: 3,
      previousSets: expected,
      score: { A: 0, B: 0 },
      serving: 'B',
      timeouts: { A: 0, B: 0 },
    });
    expect(currentState(project!)).toMatchObject({ setsWonBefore: { A: 1, B: 1 }, set: { score: { A: 1, B: 0 } } });
    valid(project!);
  });

  it('solo ofrece los sets anotados', () => {
    const overview = overviewLiveMatch(record(started(KNOWN)));
    expect(overview.sets.map(({ setNumber }) => setNumber)).toEqual([2, 3]);
    expect(overview.setsWon).toEqual({ A: 1, B: 1 });
    expect(() => projectsFromLiveMatch(record(started(KNOWN)), { kind: 'sets', setNumbers: [1] })).toThrow(
      'El partido no tiene set 1.',
    );
  });

  it('un amistoso con sets empatados que no se conocen', () => {
    let match = createLiveMatch({
      teams: start().teams,
      bestOf: 'friendly',
      firstServe: 'A',
      initialState: { ...from({ kind: 'won', won: { A: 1, B: 0 } }), setNumber: 3 },
    });
    match = startNextSet(closeSet(play(match, 'B')), 'B');
    const [project] = projectsFromLiveMatch(record(match), { kind: 'sets', setNumbers: [4] });
    expect(project!.initialState).toMatchObject({ setNumber: 4, previousSets: { kind: 'won', won: { A: 2, B: 0 } } });
    valid(project!);
  });
});
