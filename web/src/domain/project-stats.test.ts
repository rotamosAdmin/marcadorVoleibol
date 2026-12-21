import { describe, expect, it } from 'vitest';
import { createProject, defaultSetRules } from './create-project';
import { createEvent, type NewEvent } from './event-list';
import { formatDuration } from './match-stats';
import type { BestOf, MatchEvent, PreviousSets, Project, Score, TeamId } from './project';
import {
  combineStats,
  missingSetsWarning,
  projectSetStats,
  projectShare,
  proposedCandidate,
  resultMismatch,
  setCandidates,
  singleSetStats,
  statsOptions,
} from './project-stats';

const s = (A: number, B: number): Score => ({ A, B });

/** Hora real a tantos segundos de las 18:00:00, la de cuando se anotó. */
const clicked = (seconds: number) => new Date(Date.UTC(2026, 11, 21, 18, 0, 0) + seconds * 1000);

/** Eventos con su tiempo de vídeo (`null`, sin situar) y la hora a la que se anotaron. */
class Log {
  readonly events: MatchEvent[] = [];
  private clock = 0;

  add(event: NewEvent): this {
    this.events.push(createEvent(event, clicked(this.clock++)));
    return this;
  }

  setStart(setNumber: number, video: number | null = 0, score = s(0, 0), serving: TeamId = 'A'): this {
    const rules = defaultSetRules(5)[setNumber - 1]!;
    return this.add({
      type: 'set_start',
      videoTimeMs: video,
      payload: { ...rules, setNumber, score, serving, timeouts: s(0, 0) },
    });
  }

  /** Un punto por letra, uno cada `step` segundos de vídeo desde `from`; sin `from`, sin situar. */
  points(teams: string, from: number | null = null, step = 30): this {
    [...teams].forEach((team, i) =>
      this.add({ type: 'point', team: team as TeamId, videoTimeMs: from === null ? null : (from + i * step) * 1000, payload: {} }),
    );
    return this;
  }

  timeout(team: TeamId, video: number | null): this {
    return this.add({ type: 'timeout', team, videoTimeMs: video === null ? null : video * 1000, payload: {} });
  }

  setEnd(video: number | null): this {
    return this.add({ type: 'set_end', videoTimeMs: video === null ? null : video * 1000, payload: {} });
  }

  matchEnd(): this {
    return this.add({ type: 'match_end', videoTimeMs: null, payload: {} });
  }
}

/** El que gana hace `points` y el otro dos menos, alternando. */
const rally = (winner: TeamId, points = 25) => {
  const other = winner === 'A' ? 'B' : 'A';
  return (winner + other).repeat(points - 2) + winner + winner;
};

/** Gana `winner` 25-`loser`: primero los puntos de quien pierde, luego los del que gana, alternando al final. */
const setOf = (winner: TeamId, loser = 23) => {
  const other = winner === 'A' ? 'B' : 'A';
  return (winner + other).repeat(loser) + winner.repeat(25 - loser);
};

interface Options {
  readonly setNumber?: number;
  readonly previousSets?: PreviousSets;
  readonly score?: Score;
  readonly names?: readonly [string, string] | undefined;
  readonly bestOf?: BestOf;
  readonly liveSource?: boolean;
  readonly updatedAt?: string;
  readonly name?: string;
}

const projectOf = (log: Log, options: Options = {}): Project => {
  const base = createProject({ name: options.name ?? 'Partido' }, new Date('2026-12-21'));
  const bestOf = options.bestOf ?? 5;
  const [A, B] = options.names ?? ['Peñón', 'Ugao'];
  return {
    ...base,
    updatedAt: options.updatedAt ?? base.updatedAt,
    teams: { A: { ...base.teams.A, name: A }, B: { ...base.teams.B, name: B } },
    rules: { bestOf, sets: defaultSetRules(bestOf) },
    initialState: {
      ...base.initialState,
      setNumber: options.setNumber ?? 1,
      previousSets: options.previousSets ?? { kind: 'results', results: [] },
      score: options.score ?? s(0, 0),
    },
    events: log.events,
    ...(options.liveSource ? { liveSource: { code: 'ABC123', setNumber: null } } : {}),
  };
};

const results = (...scores: Score[]): PreviousSets => ({ kind: 'results', results: scores });

describe('duración de un set (D3)', () => {
  it('anotado sobre el vídeo: del primer punto al cierre, en el vídeo', () => {
    // Primer punto en 2:10 y cierre en 27:36; se anotó todo en unos segundos.
    const log = new Log().setStart(1, 120_000).points(setOf('A'), 130, 30).setEnd(1656);
    const set = projectSetStats(projectOf(log)).sets[0]!;
    expect(formatDuration(set.durationMs!)).toBe('25:26');
  });

  it('importado de la nube sin situar: con la hora a la que se anotó, como en el móvil', () => {
    const log = new Log().setStart(1, null).points(setOf('A')).setEnd(null);
    const set = projectSetStats(projectOf(log, { liveSource: true })).sets[0]!;
    // 48 puntos y el cierre, uno por segundo desde el primer punto.
    expect(set.durationMs).toBe(48_000);
  });

  it('con algún extremo sin situar y sin venir de la nube, no tiene duración', () => {
    const log = new Log().setStart(1).points(setOf('A'), 10).setEnd(null);
    const project = projectOf(log);
    expect(projectSetStats(project).sets[0]!.durationMs).toBeNull();
    expect(combineStats(project, []).stats.durationMs).toBeNull();
  });

  it('mezclado y de la nube: si falta un extremo, mide con la hora real', () => {
    const log = new Log().setStart(1).points(setOf('A'), 10).setEnd(null);
    expect(projectSetStats(projectOf(log, { liveSource: true })).sets[0]!.durationMs).toBe(48_000);
  });
});

describe('estado inicial a mitad de set', () => {
  it('la cronología empieza con el tanteo de partida, sin inventar los puntos', () => {
    const log = new Log().setStart(3, 0, s(8, 5)).points('AB', 10);
    const project = projectOf(log, { setNumber: 3, score: s(8, 5), previousSets: results(s(25, 21), s(23, 25)) });
    const set = projectSetStats(project).sets[0]!;
    expect(set.number).toBe(3);
    expect(set.columns).toEqual([
      { kind: 'correction', score: s(8, 5) },
      { kind: 'point', team: 'A', score: 9 },
      { kind: 'point', team: 'B', score: 6 },
    ]);
    expect(set.score).toEqual(s(9, 6));
  });
});

describe('combinar proyectos (D2, D4, D6)', () => {
  // Partido 3-1 llevado en un proyecto por set; cada vídeo empieza en 0.
  const set1 = projectOf(new Log().setStart(1).points(setOf('A', 21), 0, 30).setEnd(1450), { name: 'Set 1' });
  const set2 = projectOf(new Log().setStart(2).points(setOf('B', 23), 0, 30).setEnd(1565), {
    name: 'Set 2',
    setNumber: 2,
    previousSets: results(s(25, 21)),
  });
  const set3 = projectOf(new Log().setStart(3).points(setOf('A', 20), 0, 30).setEnd(1320), {
    name: 'Set 3',
    setNumber: 3,
    previousSets: results(s(25, 21), s(23, 25)),
  });
  const set4 = projectOf(new Log().setStart(4).points(setOf('A', 18), 0, 30).setEnd(1260), {
    name: 'Set 4',
    setNumber: 4,
    previousSets: results(s(25, 21), s(23, 25), s(25, 20)),
  });

  it('con todo elegido: cada set con su cronología, 3-1 y la suma de las duraciones', () => {
    const { stats, result } = combineStats(set4, [set1, set2, set3]);
    expect(result).toEqual(s(3, 1));
    expect(stats.sets.map(({ number, score, missing }) => ({ number, score, missing }))).toEqual([
      { number: 1, score: s(25, 21), missing: undefined },
      { number: 2, score: s(23, 25), missing: undefined },
      { number: 3, score: s(25, 20), missing: undefined },
      { number: 4, score: s(25, 18), missing: undefined },
    ]);
    expect(stats.sets.every(({ columns }) => columns.length > 0)).toBe(true);
    expect(stats.durationMs).toBe((1450 + 1565 + 1320 + 1260) * 1000);
    expect(stats.startedAt).toBeNull();
  });

  it('con el set 2 sin datos: su tanteo del estado inicial, sin cronología ni duración total', () => {
    const { stats, result } = combineStats(set4, [set1, null, set3]);
    expect(result).toEqual(s(3, 1));
    expect(stats.sets[1]).toEqual({
      number: 2,
      score: s(23, 25),
      winner: 'B',
      durationMs: null,
      columns: [],
      missing: true,
    });
    expect(stats.durationMs).toBeNull();
  });

  it('con nada elegido: los sets anteriores solo con su tanteo', () => {
    const { stats, result } = combineStats(set4, []);
    expect(result).toEqual(s(3, 1));
    expect(stats.sets.map(({ score, missing }) => ({ score, missing }))).toEqual([
      { score: s(25, 21), missing: true },
      { score: s(23, 25), missing: true },
      { score: s(25, 20), missing: true },
      { score: s(25, 18), missing: undefined },
    ]);
    expect(stats.durationMs).toBeNull();
  });

  it('si solo se sabe cuántos sets ganó cada uno: sin tanteo y con el resultado correcto', () => {
    const won = { ...set4, initialState: { ...set4.initialState, previousSets: { kind: 'won', won: s(2, 1) } as const } };
    const { stats, result } = combineStats(won, []);
    expect(result).toEqual(s(3, 1));
    expect(stats.sets.slice(0, 3).map(({ score, winner }) => ({ score, winner }))).toEqual([
      { score: null, winner: null },
      { score: null, winner: null },
      { score: null, winner: null },
    ]);
    expect(stats.durationMs).toBeNull();
  });

  it('con un set elegido que acabó distinto, cuenta el del proyecto elegido', () => {
    const other = projectOf(new Log().setStart(1).points(setOf('B', 19), 0).setEnd(1400));
    const { stats, result } = combineStats(set4, [other, set2, set3]);
    expect(stats.sets[0]).toMatchObject({ score: s(19, 25), winner: 'B' });
    expect(result).toEqual(s(2, 2));
  });

  it('con todo el partido en un proyecto: del primer punto al cierre del último, descansos incluidos', () => {
    const log = new Log()
      .setStart(1, 0)
      .points(setOf('A'), 60, 30)
      .setEnd(1500)
      .setStart(2, 1700)
      .points(setOf('A'), 1800, 30)
      .setEnd(3300)
      .setStart(3, 3500)
      .points(setOf('A'), 3600, 30)
      .setEnd(5100);
    const { stats, result } = combineStats(projectOf(log), []);
    expect(result).toEqual(s(3, 0));
    expect(stats.durationMs).toBe((5100 - 60) * 1000);
    expect(stats.sets.map(({ durationMs }) => durationMs)).toEqual([1_440_000, 1_500_000, 1_500_000]);
  });

  it('no cambia ningún proyecto', () => {
    const frozen = [set1, set2, set3, set4].map((project) => JSON.stringify(project));
    combineStats(set4, [set1, set2, set3]);
    setCandidates(set4, [set1, set2, set3], 1);
    expect([set1, set2, set3, set4].map((project) => JSON.stringify(project))).toEqual(frozen);
  });
});

describe('opciones del botón', () => {
  it('sin puntos no hay ninguna', () => {
    expect(statsOptions(projectOf(new Log()))).toEqual({ sets: [], wholeMatch: false, direct: null });
    expect(statsOptions(projectOf(new Log().setStart(1)))).toEqual({ sets: [], wholeMatch: false, direct: null });
  });

  it('un set que no termina el partido se abre directamente', () => {
    const log = new Log().setStart(2).points(setOf('B', 21), 0).setEnd(1500);
    const project = projectOf(log, { setNumber: 2, previousSets: results(s(25, 20)) });
    expect(statsOptions(project)).toEqual({ sets: [2], wholeMatch: false, direct: 2 });
    expect(singleSetStats(project, 2)).toMatchObject({
      stats: { durationMs: 1_500_000, sets: [{ number: 2, score: s(21, 25) }] },
      result: s(21, 25),
    });
  });

  it('el set 4 con el que termina el partido: el set o el partido entero', () => {
    const log = new Log().setStart(4).points(setOf('A'), 0).setEnd(1500);
    const project = projectOf(log, { setNumber: 4, previousSets: results(s(25, 20), s(20, 25), s(25, 20)) });
    expect(statsOptions(project)).toEqual({ sets: [4], wholeMatch: true, direct: null });
  });

  it('los sets 1 a 3 de un 3-0: cada set y el partido entero', () => {
    const log = new Log()
      .setStart(1)
      .points(setOf('A'), 0)
      .setEnd(1500)
      .setStart(2)
      .points(setOf('A'), 1600)
      .setEnd(3100)
      .setStart(3)
      .points(setOf('A'), 3200)
      .setEnd(4700);
    expect(statsOptions(projectOf(log))).toEqual({ sets: [1, 2, 3], wholeMatch: true, direct: null });
  });

  it('sin terminar el partido, sin «Partido entero»', () => {
    const log = new Log().setStart(1).points(setOf('A'), 0).setEnd(1500).setStart(2).points('AB', 1600);
    expect(statsOptions(projectOf(log))).toEqual({ sets: [1, 2], wholeMatch: false, direct: null });
  });

  it('un amistoso con su fin del partido ofrece el partido entero', () => {
    const log = new Log().add({
      type: 'set_start',
      videoTimeMs: 0,
      payload: { ...defaultSetRules('friendly')[0]!, setNumber: 1, score: s(0, 0), serving: 'A', timeouts: s(0, 0) },
    });
    log.points(rally('A'), 0).setEnd(1500).matchEnd();
    expect(statsOptions(projectOf(log, { bestOf: 'friendly' }))).toEqual({ sets: [1], wholeMatch: true, direct: null });
  });
});

describe('candidatos para un set anterior (D7)', () => {
  const main = projectOf(new Log().setStart(3).points('AB', 0), {
    setNumber: 3,
    previousSets: results(s(25, 21), s(23, 25)),
  });
  const setOne = (loser: number, updatedAt: string, names?: readonly [string, string]) =>
    projectOf(new Log().setStart(1).points(setOf('A', loser), 0).setEnd(1500), { updatedAt, names, name: `1: ${loser}` });

  it('propone el único con los mismos equipos y el mismo resultado', () => {
    const good = setOne(21, '2026-12-20T10:00:00.000Z');
    const other = setOne(19, '2026-12-21T10:00:00.000Z');
    const swapped = setOne(21, '2026-12-19T10:00:00.000Z', ['Ugao', 'Peñón']);
    const candidates = setCandidates(main, [good, other, swapped, main], 1);
    expect(candidates.map(({ project }) => project)).toEqual([other, good, swapped]);
    expect(candidates[0]!.score).toEqual(s(25, 19));
    expect(proposedCandidate(main, candidates, 1)).toBe(good);
  });

  it('si encajan dos, no propone ninguno', () => {
    const candidates = setCandidates(main, [setOne(21, '2026-12-20T10:00:00.000Z'), setOne(21, '2026-12-21T10:00:00.000Z')], 1);
    expect(candidates).toHaveLength(2);
    expect(proposedCandidate(main, candidates, 1)).toBeNull();
  });

  it('sin el set terminado no es candidato', () => {
    const unfinished = projectOf(new Log().setStart(1).points('AAAB', 0));
    const otherSet = projectOf(new Log().setStart(2).points(setOf('B'), 0).setEnd(1500), {
      setNumber: 2,
      previousSets: results(s(25, 21)),
    });
    expect(setCandidates(main, [unfinished, otherSet], 1)).toEqual([]);
    expect(setCandidates(main, [otherSet], 2)).toHaveLength(1);
    expect(proposedCandidate(main, [], 1)).toBeNull();
  });

  it('si solo se saben los sets ganados, propone el único con los mismos equipos', () => {
    const won = { ...main, initialState: { ...main.initialState, previousSets: { kind: 'won', won: s(1, 1) } as const } };
    const candidates = setCandidates(won, [setOne(19, '2026-12-20T10:00:00.000Z'), setOne(21, '2026-12-19T10:00:00.000Z', ['X', 'Y'])], 1);
    expect(proposedCandidate(won, candidates, 1)?.match.name).toBe('1: 19');
    expect(resultMismatch(won, 1, s(25, 19))).toBeNull();
  });

  it('avisa si el elegido acabó distinto del estado inicial', () => {
    expect(resultMismatch(main, 1, s(25, 19))).toBe('Acabó 25-19, no 25-21');
    expect(resultMismatch(main, 1, s(25, 21))).toBeNull();
  });
});

describe('cabecera y aviso en el estudio (D4, D5)', () => {
  const set2 = projectOf(new Log().setStart(2).points(setOf('B', 23), 0, 30).setEnd(1565), {
    setNumber: 2,
    previousSets: results(s(25, 21)),
  });

  it('la fecha y la hora son las de «Partido», y el color, el principal de cada equipo', () => {
    const dated = { ...set2, match: { ...set2.match, date: '2026-12-20', time: '18:30' } };
    const share = projectShare(dated, singleSetStats(dated, 2)!, false);
    expect(share).toMatchObject({ date: '20/12/2026', time: '18:30', day: '2026-12-20', setsWon: s(23, 25), draw: false });
    expect(share.teams.A).toEqual({ name: 'Peñón', color: dated.teams.A.colors.primary });
  });

  it('sin fecha ni hora en «Partido», no hay', () => {
    const undated = { ...set2, match: { ...set2.match, date: '', time: '' } };
    expect(projectShare(undated, singleSetStats(undated, 2)!, false)).toMatchObject({ date: null, time: null, day: null });
  });

  it('nombra los sets sin datos y los que tendrán cronología', () => {
    const set4 = projectOf(new Log().setStart(4).points(setOf('A', 18), 0, 30).setEnd(1260), {
      setNumber: 4,
      previousSets: results(s(25, 21), s(23, 25), s(25, 20)),
    });
    expect(missingSetsWarning(combineStats(set4, []).stats.sets)).toBe(
      'Solo el set 4 tendrá su cronología; los sets 1, 2 y 3, solo su resultado.',
    );
    const set1 = projectOf(new Log().setStart(1).points(setOf('A', 21), 0, 30).setEnd(1450));
    const set3 = projectOf(new Log().setStart(3).points(setOf('A', 20), 0, 30).setEnd(1320));
    expect(missingSetsWarning(combineStats(set4, [set1, null, set3]).stats.sets)).toBe(
      'Solo los sets 1, 3 y 4 tendrán su cronología; el set 2, solo su resultado.',
    );
    expect(missingSetsWarning(combineStats(set4, [set1, set2, set3]).stats.sets)).toBeNull();
  });
});
