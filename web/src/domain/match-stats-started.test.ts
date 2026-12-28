// Un partido empezado a anotar ya comenzado: números de los sets, «Sin datos» y duraciones (D4, D5).
import { describe, expect, it } from 'vitest';
import { closeSet, createLiveMatch, scorePoint, undoLast, viewLiveMatch, type LiveMatch } from './live-match';
import { isLiveSummary, summarizeLiveMatch } from './live-summary';
import { toCloudMatch } from './live-cloud';
import { matchEndResult } from './match-end';
import { matchShare } from './match-share';
import { matchStats } from './match-stats';
import type { InitialState, Score, TeamId } from './project';

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 28, 18, 0, 0) + seconds * 1000);
const s = (A: number, B: number): Score => ({ A, B });
const from = (over: Partial<InitialState>): InitialState => ({
  setNumber: 1,
  previousSets: { kind: 'results', results: [] },
  score: s(0, 0),
  serving: 'A',
  timeouts: s(0, 0),
  ...over,
});
const create = (initialState?: InitialState) =>
  createLiveMatch(
    {
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
      ...(initialState && { initialState }),
    },
    at(0),
  );
/** Puntos de `team` hasta cerrar el set, uno cada diez segundos. */
const win = (match: LiveMatch, team: TeamId, start: number) => {
  let current = match;
  for (let i = 0; viewLiveMatch(current).phase !== 'set_won'; i += 1) {
    current = scorePoint(current, team, at(start + i * 10));
  }
  return closeSet(current, at(start + 500));
};
const summary = (match: LiveMatch) => summarizeLiveMatch(toCloudMatch(match));

const SECOND = from({ setNumber: 2, previousSets: { kind: 'results', results: [s(25, 21)] }, score: s(8, 5) });
const UNKNOWN = from({ setNumber: 3, previousSets: { kind: 'won', won: s(1, 1) } });

describe('estadísticas de un partido ya comenzado', () => {
  it('con los resultados anteriores: 3-0, set 1 sin datos y set 2 desde 8-5 sin duración', () => {
    const match = win(win(create(SECOND), 'A', 100), 'A', 1000);
    const share = matchShare(match);
    expect(share.setsWon).toEqual(s(3, 0));
    const [first, second, third] = share.stats.sets;
    expect(first).toMatchObject({ number: 1, score: s(25, 21), winner: 'A', missing: true, durationMs: null });
    expect(second).toMatchObject({ number: 2, score: s(25, 5), startScore: s(8, 5), durationMs: null });
    expect(second!.columns[0]).toEqual({ kind: 'correction', score: s(8, 5) });
    expect(third!.number).toBe(3);
    expect(third!.startScore).toBeUndefined();
    expect(third!.durationMs).not.toBeNull();
    expect(share.stats.durationMs).toBeNull();
    expect(share.time).toBeNull();
    expect(share.date).not.toBeNull();
  });

  it('sabiendo solo los sets ganados, los anteriores salen sin puntos', () => {
    const match = win(create(UNKNOWN), 'A', 100);
    const { sets, durationMs } = matchStats(match);
    expect(sets.map(({ number, score, missing }) => ({ number, score, missing }))).toEqual([
      { number: 1, score: null, missing: true },
      { number: 2, score: null, missing: true },
      { number: 3, score: s(25, 0), missing: undefined },
    ]);
    // Empezado a 0-0, el set tiene su duración; el partido, no.
    expect(sets[2]!.durationMs).not.toBeNull();
    expect(durationMs).toBeNull();
  });

  it('a mitad del primer set tampoco hay duración total ni hora', () => {
    const match = win(create(from({ score: s(13, 10) })), 'A', 100);
    const share = matchShare(match);
    expect(share.stats.sets).toHaveLength(1);
    expect(share.stats.sets[0]).toMatchObject({ startScore: s(13, 10), durationMs: null });
    expect(share.stats.durationMs).toBeNull();
    expect(share.time).toBeNull();
  });

  it('desde el principio conserva la hora y las duraciones', () => {
    const share = matchShare(win(create(), 'A', 100));
    expect(share.time).not.toBeNull();
    expect(share.stats.durationMs).not.toBeNull();
    expect(share.stats.startedMidway).toBeUndefined();
  });

  it('al deshacer todo, el marcador se queda en el de partida', () => {
    let match = scorePoint(create(from({ score: s(13, 10) })), 'A', at(10));
    match = undoLast(match, at(20));
    expect(viewLiveMatch(match)).toMatchObject({ canUndo: false, state: { set: { score: s(13, 10) } } });
  });
});

describe('números de los sets al seguir y en el fin del partido', () => {
  it('sin los puntos de los anteriores, el resumen dice por qué número empieza', () => {
    const playing = create(UNKNOWN);
    expect(summary(playing)).toMatchObject({ firstSet: 3, sets: [] });
    const closed = summary(win(playing, 'A', 100));
    expect(closed).toMatchObject({ firstSet: 3, setsWon: s(2, 1), sets: [{ score: s(25, 0), winner: 'A' }] });
    expect(isLiveSummary(closed)).toBe(true);
  });

  it('con sus puntos, o desde el principio, el resumen no cambia', () => {
    expect(summary(create(SECOND))).not.toHaveProperty('firstSet');
    expect(summary(win(create(), 'A', 100))).not.toHaveProperty('firstSet');
  });

  it('lee un resumen anterior, sin el dato, y rechaza uno imposible', () => {
    const old = summary(win(create(), 'A', 100));
    expect(isLiveSummary(old)).toBe(true);
    expect(isLiveSummary({ ...old, firstSet: 1e9 })).toBe(false);
    expect(isLiveSummary({ ...old, firstSet: 0 })).toBe(false);
  });

  it('los parciales llevan su número cuando faltan los primeros', () => {
    expect(matchEndResult(s(3, 1), [{ score: s(25, 19) }, { score: s(25, 20) }], 3).partials).toEqual([
      'Set 1: sin datos',
      'Set 2: sin datos',
      'Set 3: 25-19',
      'Set 4: 25-20',
    ]);
    expect(matchEndResult(s(1, 0), [{ score: s(25, 19) }]).partials).toEqual(['25-19']);
  });
});
