import { describe, expect, it } from 'vitest';
import type { NewEvent } from './event-list';
import { toCloudMatch } from './live-cloud';
import {
  addEvent,
  addTimeout,
  changeRules,
  closeSet,
  correctServe,
  createLiveMatch,
  endMatch,
  scorePoint,
  serviceFault,
  startNextSet,
  undoLast,
  type LiveMatch,
  type NewLiveMatch,
} from './live-match';
import { LINEUP, s } from './match-log.testing';
import { partnerMatchState } from './partner-match';
import type { TeamId } from './project';

const NOW = new Date('2026-12-12T10:00:00Z');
const AT = NOW.toISOString();

const start = (over: Partial<NewLiveMatch> = {}) =>
  createLiveMatch(
    {
      teams: { A: { name: 'CV Marea', color: '#1d4ed8' }, B: { name: 'CV Norte', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
      ...over,
    },
    NOW,
  );
const points = (match: LiveMatch, team: TeamId, count: number) =>
  Array.from({ length: count }).reduce<LiveMatch>((current) => scorePoint(current, team, NOW), match);
/** Un set entero, cerrado: gana `team` y el rival hace `loser` puntos. */
const playSet = (match: LiveMatch, team: TeamId, loser: number, target = 25) =>
  closeSet(points(points(match, team === 'A' ? 'B' : 'A', loser), team, target), NOW);
const add = (match: LiveMatch, event: NewEvent) => addEvent(match, event, NOW);
const read = (match: LiveMatch, started = true) =>
  partnerMatchState({ code: 'ABC234', match: toCloudMatch(match) }, started);

describe('estado y resultado', () => {
  it('sin empezar: ni sets ni cronología', () => {
    expect(read(start(), false)).toEqual({
      code: 'ABC234',
      status: 'pending',
      updatedAt: AT,
      setsWon: s(0, 0),
      sets: [],
      winner: null,
      timeline: [],
    });
  });

  it('empezado a 0-0 ya está en juego', () => {
    expect(read(start())).toMatchObject({
      status: 'playing',
      timeline: [{ type: 'set_start', set: 1, team: 'A', score: s(0, 0), at: AT }],
    });
  });

  it('en juego, en el set 2 con el primero 25-21', () => {
    expect(read(points(playSet(start(), 'A', 21), 'B', 3))).toMatchObject({
      status: 'playing',
      setsWon: s(1, 0),
      sets: [{ set: 1, score: s(25, 21), winner: 'A' }],
      winner: null,
    });
  });

  it('un set ganado no cuenta hasta que se cierra', () => {
    expect(read(points(start(), 'A', 25))).toMatchObject({ status: 'playing', setsWon: s(0, 0), sets: [] });
    const last = playSet(playSet(start({ bestOf: 3 }), 'A', 10), 'A', 12);
    expect(read(last)).toMatchObject({ status: 'finished', winner: 'A' });
    // Con el final del último set deshecho, vuelve a estar en juego.
    expect(read(undoLast(last, NOW))).toMatchObject({ status: 'playing', setsWon: s(1, 0), winner: null });
  });

  it('terminado, con todos sus sets', () => {
    const match = playSet(playSet(playSet(start({ bestOf: 3 }), 'A', 20), 'B', 18), 'A', 9, 15);
    expect(read(match)).toMatchObject({
      status: 'finished',
      setsWon: s(2, 1),
      sets: [
        { set: 1, score: s(25, 20), winner: 'A' },
        { set: 2, score: s(18, 25), winner: 'B' },
        { set: 3, score: s(15, 9), winner: 'A' },
      ],
      winner: 'A',
    });
  });

  it('un amistoso empatado termina sin ganador', () => {
    const match = playSet(playSet(start({ bestOf: 'friendly' }), 'A', 20), 'B', 18);
    expect(read(match)).toMatchObject({ status: 'playing' });
    const ended = read(endMatch(match, NOW));
    expect(ended).toMatchObject({ status: 'finished', setsWon: s(1, 1), winner: null });
    expect(ended.timeline.at(-1)?.type).toBe('set_end');
  });

  it('un set empatado de un amistoso no tiene ganador', () => {
    const match = closeSet(points(points(start({ bestOf: 'friendly' }), 'A', 7), 'B', 7), NOW);
    expect(read(match)).toMatchObject({ setsWon: s(0, 0), sets: [{ set: 1, score: s(7, 7), winner: null }] });
  });

  it('si se juegan todos los sets, sigue en juego y sin ganador hasta el último', () => {
    const two = playSet(playSet(start({ bestOf: 3, playAllSets: true }), 'A', 20), 'A', 18);
    expect(read(two)).toMatchObject({ status: 'playing', setsWon: s(2, 0), winner: null });
    expect(read(playSet(two, 'B', 9, 15))).toMatchObject({ status: 'finished', setsWon: s(2, 1), winner: 'A' });
  });
});

describe('partido ya comenzado', () => {
  const from = (previousSets: NonNullable<NewLiveMatch['initialState']>['previousSets']) =>
    start({ initialState: { setNumber: 2, previousSets, score: s(8, 5), serving: 'B', timeouts: s(1, 0) } });

  it('sin saber los puntos del primer set, figura sin puntos', () => {
    const state = read(points(from({ kind: 'won', won: s(1, 0) }), 'A', 1));
    expect(state).toMatchObject({
      status: 'playing',
      setsWon: s(1, 0),
      startedAt: { set: 2, score: s(8, 5) },
      sets: [{ set: 1, score: null, winner: null }],
    });
    expect(state.timeline).toEqual([
      { type: 'set_start', set: 2, team: 'B', score: s(8, 5), at: AT },
      { type: 'point', set: 2, team: 'A', score: s(9, 5), at: AT },
    ]);
    const next = read(closeSet(points(from({ kind: 'won', won: s(1, 0) }), 'A', 17), NOW));
    expect(next.sets).toEqual([
      { set: 1, score: null, winner: null },
      { set: 2, score: s(25, 5), winner: 'A' },
    ]);
  });

  it('si se saben, con sus puntos', () => {
    const state = read(from({ kind: 'results', results: [s(25, 21)] }));
    expect(state.sets).toEqual([{ set: 1, score: s(25, 21), winner: 'A' }]);
  });

  it('desde el principio, no dice desde dónde se anotó', () => {
    expect(read(start())).not.toHaveProperty('startedAt');
  });
});

describe('cronología', () => {
  it('puntos, fallos de saque, tiempos muertos, saque, correcciones y sets', () => {
    let match = scorePoint(start(), 'A', NOW);
    match = serviceFault(match, 'A', NOW);
    match = addTimeout(match, 'A', NOW);
    match = correctServe(match, 'A', NOW);
    match = add(match, { type: 'score_correction', videoTimeMs: null, payload: { score: s(24, 1) } });
    match = startNextSet(closeSet(scorePoint(match, 'A', NOW), NOW), 'B', NOW);
    expect(read(match).timeline).toEqual([
      { type: 'set_start', set: 1, team: 'A', score: s(0, 0), at: AT },
      { type: 'point', set: 1, team: 'A', score: s(1, 0), at: AT },
      { type: 'point', set: 1, team: 'B', score: s(1, 1), at: AT, serviceError: true },
      { type: 'timeout', set: 1, team: 'A', score: s(1, 1), at: AT },
      { type: 'serve_change', set: 1, team: 'A', score: s(1, 1), at: AT },
      { type: 'correction', set: 1, score: s(24, 1), at: AT },
      { type: 'point', set: 1, team: 'A', score: s(25, 1), at: AT },
      { type: 'set_end', set: 1, score: s(25, 1), at: AT },
      { type: 'set_start', set: 2, team: 'B', score: s(0, 0), at: AT },
    ]);
  });

  it('lleva un tiempo muerto de más, que se pidió', () => {
    const match = [1, 2, 3].reduce((current) => addTimeout(current, 'A', NOW), start());
    expect(read(match).timeline.filter(({ type }) => type === 'timeout')).toHaveLength(3);
  });

  it('una marca de fallo de saque de quien ya sacaba no cuenta', () => {
    const match = add(start(), { type: 'point', team: 'A', videoTimeMs: null, payload: { serviceError: true } });
    expect(read(match).timeline.at(-1)).not.toHaveProperty('serviceError');
  });

  it('al bajar la meta manteniendo lo anotado, los puntos de más siguen sumando', () => {
    const match = points(points(start(), 'B', 5), 'A', 22);
    const sets = match.rules.sets.map((set) => ({ ...set, targetPoints: 21 }));
    const { timeline } = read(changeRules(match, { ...match.rules, sets }, 'keep', NOW));
    expect(timeline.at(-2)).toMatchObject({ type: 'point', score: s(22, 5) });
    expect(timeline.at(-1)).toMatchObject({ type: 'correction', score: s(22, 5) });
  });

  it('no menciona ningún dorsal, rotación ni cambio', () => {
    let match = add(start(), { type: 'lineup', team: 'A', videoTimeMs: null, payload: { ...LINEUP, libero: 77 } });
    match = scorePoint(match, 'B', NOW);
    match = add(match, { type: 'substitution', team: 'A', videoTimeMs: null, payload: { out: 14, in: 88 } });
    match = scorePoint(match, 'A', NOW);
    const state = read(match);
    expect(state.timeline.map(({ type }) => type)).toEqual(['set_start', 'point', 'point']);
    const keys = new Set(state.timeline.flatMap((event) => Object.keys(event)));
    expect([...keys].sort()).toEqual(['at', 'score', 'set', 'team', 'type']);
    expect(JSON.stringify(state)).not.toMatch(/77|88|lineup|substitution|libero|positions/);
  });
});
