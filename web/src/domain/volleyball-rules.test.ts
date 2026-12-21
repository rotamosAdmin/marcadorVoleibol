import { describe, expect, it } from 'vitest';
import { createProject, defaultSetRules } from './create-project';
import { logOf, setEnd, setStart } from './match-log.testing';
import { initialMatchState } from './match-state';
import type { BestOf, InitialState, MatchRules, Score, TeamId } from './project';
import {
  addPoint,
  addSetResult,
  changeServe,
  matchWinner,
  previousSetsWon,
  proposeSet,
  setWinner,
  startSet,
  validateInitialState,
  validateSetRules,
  validateSetStart,
  withPreviousResults,
  type SetStart,
} from './volleyball-rules';

const s = (A: number, B: number): Score => ({ A, B });
const STANDARD = { targetPoints: 25, minLead: 2, maxTimeouts: 2 };
const start = (over: Partial<SetStart> = {}): SetStart => ({
  ...STANDARD,
  setNumber: 1,
  score: s(0, 0),
  serving: 'A',
  timeouts: s(0, 0),
  ...over,
});
const play = (from: SetStart, teams: string) =>
  [...teams].reduce((set, team) => addPoint(set, team as TeamId), startSet(from));
const match = (bestOf: BestOf): MatchRules => ({ bestOf, sets: defaultSetRules(bestOf) });
const initial = (over: Partial<InitialState> = {}): InitialState => ({
  ...createProject({ name: 'x' }).initialState,
  ...over,
});
const won = (A: number, B: number) => ({ kind: 'won', won: s(A, B) }) as const;
const results = (...list: Score[]) => ({ kind: 'results', results: list }) as const;

describe('formato de partido', () => {
  it.each([
    [3, s(1, 1), null, 3],
    [3, s(2, 0), 'A', null],
    [3, s(1, 2), 'B', null],
    [5, s(2, 0), null, 3],
    [5, s(2, 2), null, 5],
    [5, s(3, 1), 'A', null],
    [5, s(2, 3), 'B', null],
  ] as const)('al mejor de %i con sets %o: gana %s, siguiente set %s', (bestOf, sets, winner, next) => {
    expect(matchWinner(sets, { bestOf })).toBe(winner);
    const setNumber = sets.A + sets.B + 1;
    const state = initialMatchState({
      rules: match(bestOf),
      initialState: initial({ setNumber, previousSets: won(sets.A, sets.B) }),
      events: [],
    });
    expect(state.nextSet).toBe(next);
  });
});

describe('reglas de cada set', () => {
  it.each([3, 5] as const)('el decisivo al mejor de %i se propone a 15 con diferencia 2', (bestOf) => {
    const project = { rules: match(bestOf), initialState: initial() };
    expect(proposeSet(project, bestOf)).toMatchObject({ targetPoints: 15, minLead: 2, maxTimeouts: 2 });
    expect(proposeSet(project, bestOf - 1)).toMatchObject(STANDARD);
  });

  it('el marcador y los tiempos muertos iniciales solo se proponen en el primer set del proyecto', () => {
    const project = {
      rules: match(5),
      initialState: initial({ setNumber: 2, score: s(12, 15), serving: 'B', timeouts: s(1, 2) }),
    };
    expect(proposeSet(project, 2)).toEqual(
      start({ setNumber: 2, score: s(12, 15), serving: 'B', timeouts: s(1, 2) }),
    );
    expect(proposeSet(project, 3)).toMatchObject({ score: s(0, 0), timeouts: s(0, 0) });
    expect(() => proposeSet(project, 6)).toThrow('set 6');
  });

  describe('saque propuesto', () => {
    const log = (events: Parameters<typeof logOf>[0], initial: Parameters<typeof logOf>[1] = {}) =>
      logOf(events, initial);

    it('el segundo set propone el saque contrario al que empezó el primero', () => {
      const project = log([setStart({ serving: 'A' }), setEnd()]);
      expect(proposeSet(project, 2).serving).toBe('B');
    });

    it('el primer set del proyecto propone el saque del estado inicial', () => {
      const project = log([], { setNumber: 3, serving: 'B' });
      expect(proposeSet(project, 3).serving).toBe('B');
    });

    it('sigue el saque corregido del set anterior', () => {
      const project = log([setStart({ serving: 'B' }), setEnd()]);
      expect(proposeSet(project, 2).serving).toBe('A');
    });

    it('alterna respecto al último inicio de set registrado', () => {
      const project = log([setStart({ serving: 'A' }), setEnd(), setStart({ setNumber: 2, serving: 'B' }), setEnd()]);
      expect(proposeSet(project, 3).serving).toBe('A');
    });

    it('sin eventos propone el saque del estado inicial, como al validarlo', () => {
      const project = { rules: match(5), initialState: initial({ serving: 'B' }) };
      expect(proposeSet(project, 1).serving).toBe('B');
      expect(proposeSet(project, 2).serving).toBe('B');
    });
  });

  it('admite reglas personalizadas', () => {
    expect(setWinner(s(21, 20), { targetPoints: 21, minLead: 1, maxTimeouts: 2 })).toBe('A');
    expect(setWinner(s(21, 21), { targetPoints: 21, minLead: 1, maxTimeouts: 2 })).toBeNull();
  });

  it.each([0, -1, 1.5, NaN])('rechaza %d como objetivo o diferencia', (value) => {
    expect(validateSetRules({ targetPoints: value, minLead: 2, maxTimeouts: 2 })).toEqual([
      expect.stringContaining('objetivo'),
    ]);
    expect(validateSetRules({ targetPoints: 25, minLead: value, maxTimeouts: 2 })).toEqual([
      expect.stringContaining('diferencia'),
    ]);
  });

  it.each([-1, 6, 1.5, NaN])('rechaza %d como máximo de tiempos muertos', (maxTimeouts) => {
    expect(validateSetRules({ ...STANDARD, maxTimeouts })).toEqual([
      expect.stringContaining('tiempos muertos'),
    ]);
  });

  it.each([0, 5])('acepta %d como máximo de tiempos muertos', (maxTimeouts) => {
    expect(validateSetRules({ ...STANDARD, maxTimeouts })).toEqual([]);
  });

  it('los tiempos muertos ya pedidos no pueden superar el máximo del set', () => {
    expect(validateSetStart(start({ timeouts: s(2, 0) }))).toEqual([]);
    expect(validateSetStart(start({ timeouts: s(0, 3) }))).toEqual([expect.stringContaining('(2)')]);
    expect(validateSetStart(start({ timeouts: s(0, 1.5) }))).toEqual([
      expect.stringContaining('enteros'),
    ]);
    expect(validateInitialState(match(5), initial({ timeouts: s(3, 0) }))).toEqual([
      expect.stringContaining('(2)'),
    ]);
  });

  it('acepta 1 como objetivo y diferencia', () => {
    expect(validateSetRules({ targetPoints: 1, minLead: 1, maxTimeouts: 2 })).toEqual([]);
  });
});

describe('final de set', () => {
  it.each([s(25, 23), s(26, 24), s(31, 29), s(25, 0)])('%o está ganado', (score) => {
    expect(setWinner(score, STANDARD)).toBe('A');
    expect(setWinner(s(score.B, score.A), STANDARD)).toBe('B');
  });

  it.each([s(25, 24), s(30, 29), s(24, 0), s(25, 25), s(0, 0)])('%o continúa', (score) => {
    expect(setWinner(score, STANDARD)).toBeNull();
    expect(setWinner(s(score.B, score.A), STANDARD)).toBeNull();
  });

  it('un set decisivo termina 15-13, pero no 15-14', () => {
    const rules = { targetPoints: 15, minLead: 2, maxTimeouts: 2 };
    expect(setWinner(s(15, 13), rules)).toBe('A');
    expect(setWinner(s(15, 14), rules)).toBeNull();
  });

  it('un set ganado no admite más puntos', () => {
    const set = play(start({ score: s(24, 20) }), 'A');
    expect(set.score).toEqual(s(25, 20));
    expect(addPoint(set, 'B')).toBe(set);
  });

  it('solo un set ganado aumenta el contador, y el del ganador', () => {
    expect(addSetResult(s(1, 0), setWinner(s(23, 25), STANDARD))).toEqual(s(1, 1));
    expect(addSetResult(s(1, 0), setWinner(s(24, 25), STANDARD))).toEqual(s(1, 0));
  });
});

describe('estado inicial', () => {
  it('desde 24-24, dos puntos de A terminan 26-24', () => {
    const from = start({ score: s(24, 24) });
    expect(validateSetStart(from)).toEqual([]);
    expect(setWinner(play(from, 'A').score, STANDARD)).toBeNull();
    const set = play(from, 'AA');
    expect(set.score).toEqual(s(26, 24));
    expect(setWinner(set.score, set.rules)).toBe('A');
  });

  it('desde 12-15, un punto de A deja 13-15', () => {
    expect(play(start({ score: s(12, 15) }), 'A').score).toEqual(s(13, 15));
  });

  it('rechaza un marcador inicial ya ganador', () => {
    expect(validateSetStart(start({ score: s(25, 20) }))).toEqual([
      expect.stringContaining('ya estaría terminado'),
    ]);
    expect(validateInitialState(match(5), initial({ score: s(25, 20) }))).toEqual([
      expect.stringContaining('ya estaría terminado'),
    ]);
  });

  it('el marcador inicial se valida con las reglas de su set', () => {
    const state = { previousSets: won(2, 2), setNumber: 5 };
    expect(validateInitialState(match(5), initial({ ...state, score: s(14, 14) }))).toEqual([]);
    expect(validateInitialState(match(5), initial({ ...state, score: s(15, 10) }))).toHaveLength(1);
  });

  it.each([s(-1, 0), s(0, 1.5), s(NaN, 0)])('rechaza el marcador inicial %o', (score) => {
    expect(validateSetStart(start({ score }))).toEqual([expect.stringContaining('enteros')]);
  });

  it('el de un proyecto nuevo es válido', () => {
    const project = createProject({ name: 'x' });
    expect(validateInitialState(project.rules, project.initialState)).toEqual([]);
  });

  it.each([
    ['faltan sets', 5, 3, won(1, 0), 'deben sumar 2, no 1'],
    ['sobran sets', 5, 1, won(1, 0), 'deben sumar 0, no 1'],
    ['partido terminado al mejor de 3', 3, 3, won(2, 0), 'ya estaría terminado'],
    ['partido terminado al mejor de 5', 5, 4, won(0, 3), 'ya estaría terminado'],
    ['el set no existe', 3, 4, won(2, 1), 'entre 1 y 3'],
    ['set cero', 3, 0, won(0, 0), 'entre 1 y 3'],
    ['sets negativos', 5, 2, won(2, -1), 'mayores o iguales que 0'],
    ['más resultados que sets', 3, 3, results(s(25, 0), s(0, 25), s(15, 0), s(25, 0)), 'no 4'],
    ['resultado sin terminar', 5, 2, results(s(25, 24)), 'set 1 (25-24)'],
  ] as const)('rechaza sets imposibles: %s', (_, bestOf, setNumber, previousSets, message) => {
    expect(validateInitialState(match(bestOf), initial({ setNumber, previousSets }))).toEqual([
      expect.stringContaining(message),
    ]);
  });

  it('rechaza reglas no válidas en cualquier set, o que falten', () => {
    const sets = [...defaultSetRules(3).slice(0, 2), { targetPoints: 0, minLead: 2, maxTimeouts: 2 }];
    expect(validateInitialState({ bestOf: 3, sets }, initial())).toEqual([
      expect.stringMatching(/^Set 3: .*objetivo/),
    ]);
    expect(validateInitialState({ bestOf: 5, sets: defaultSetRules(3) }, initial())).toEqual([
      expect.stringContaining('5 sets'),
    ]);
  });
});

describe('sets anteriores y sets aislados', () => {
  it('con 25-20 y 22-25 empieza en el tercer set, a un set por equipo', () => {
    const state = withPreviousResults(initial(), [s(25, 20), s(22, 25)]);
    expect(state.setNumber).toBe(3);
    expect(previousSetsWon(state.previousSets, match(5))).toEqual(s(1, 1));
    expect(validateInitialState(match(5), state)).toEqual([]);
  });

  it('un set aislado no necesita los resultados anteriores', () => {
    const state = initial({ setNumber: 3, previousSets: won(1, 1) });
    expect(validateInitialState(match(5), state)).toEqual([]);
    expect(validateInitialState(match(3), state)).toEqual([]);
    expect(previousSetsWon(state.previousSets, match(5))).toEqual(s(1, 1));
  });
});

describe('saque', () => {
  it.each(['A', 'B'] as const)('si saca A y anota %s, saca %s', (team) => {
    expect(play(start({ serving: 'A' }), team).serving).toBe(team);
  });

  it.each(['A', 'B'] as const)('si saca B y anota %s, saca %s', (team) => {
    expect(play(start({ serving: 'B' }), team).serving).toBe(team);
  });

  it('el cambio manual no altera el marcador', () => {
    const set = play(start(), 'AAB');
    expect(changeServe(set, 'A')).toEqual({ ...set, serving: 'A' });
    expect(set.serving).toBe('B');
  });
});
