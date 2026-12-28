// Partido que se empieza a anotar ya comenzado (`empezar-partido-ya-comenzado`, D1 y D3).
import { describe, expect, it } from 'vitest';
import { newEditKey, toCloudMatch } from './live-cloud';
import {
  changeInitialState,
  changeRules,
  closeSet,
  closedSets,
  createLiveMatch,
  fromCloudRecord,
  addTimeout,
  applySettings,
  correctServe,
  initialStateProblem,
  matchPauses,
  redoLast,
  rulesForBestOf,
  rulesStartProblem,
  scorePoint,
  startNextSet,
  undoLast,
  viewLiveMatch,
  type LiveMatch,
  type LiveSettings,
  type NewLiveMatch,
} from './live-match';
import { currentLineup, makeSubstitution, putLineup } from './live-rotation';
import { LINEUP, s } from './match-log.testing';
import type { InitialState, Score, TeamId } from './project';

const T0 = new Date('2026-12-28T18:00:00.000Z');
const T1 = new Date('2026-12-28T18:05:00.000Z');

const results = (...scores: Score[]) => ({ kind: 'results', results: scores }) as const;
const won = (A: number, B: number) => ({ kind: 'won', won: s(A, B) }) as const;
const from = (over: Partial<InitialState> = {}): InitialState => ({
  setNumber: 1,
  previousSets: results(),
  score: s(0, 0),
  serving: 'A',
  timeouts: s(0, 0),
  ...over,
});
const create = (initialState?: InitialState, over: Partial<NewLiveMatch> = {}) =>
  createLiveMatch(
    {
      teams: { A: { name: 'Marea', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
      ...(initialState && { initialState }),
      ...over,
    },
    T0,
  );
const play = (match: LiveMatch, teams: string) =>
  [...teams].reduce((current, team) => scorePoint(current, team as TeamId, T1), match);
const state = (match: LiveMatch) => viewLiveMatch(match).state;
const SECOND = from({ setNumber: 2, previousSets: results(s(25, 21)), score: s(8, 5), timeouts: s(1, 0) });

describe('empezar ya comenzado', () => {
  it('desde el principio se guarda igual que antes', () => {
    const match = create();
    expect(match).not.toHaveProperty('initialState');
    expect(Object.keys(toCloudMatch(match))).toEqual([
      'createdAt', 'updatedAt', 'teams', 'bestOf', 'rules', 'firstServe', 'events', 'revision',
    ]);
    expect(match.events[0]).toMatchObject({
      payload: {
        targetPoints: 25, minLead: 2, maxTimeouts: 2,
        setNumber: 1, score: s(0, 0), serving: 'A', timeouts: s(0, 0),
      },
    });
    // Indicar el principio es lo mismo que no indicar nada.
    expect(create(from({ serving: 'B' }))).not.toHaveProperty('initialState');
    expect(create(from({ serving: 'B' })).firstServe).toBe('B');
  });

  it('en el primer set: tanteo, saque y tiempos muertos', () => {
    const initialState = from({ score: s(13, 10), serving: 'B', timeouts: s(1, 0) });
    const match = create(initialState);
    expect(match).toMatchObject({ firstServe: 'B', initialState, revision: 1 });
    expect(state(match).set).toMatchObject({ score: s(13, 10), serving: 'B', timeouts: s(1, 0) });
    expect(state(play(match, 'A')).set).toMatchObject({ score: s(14, 10), serving: 'A' });
    expect(viewLiveMatch(match).canUndo).toBe(false);
    const undone = undoLast(play(match, 'A'));
    expect(state(undone).set!.score).toEqual(s(13, 10));
    expect(viewLiveMatch(undone).canUndo).toBe(false);
  });

  it('en el tercer set, con resultados', () => {
    const match = create(from({ setNumber: 3, score: s(4, 6), previousSets: results(s(25, 20), s(22, 25)) }));
    expect(state(match)).toMatchObject({ setsWon: s(1, 1), set: { setNumber: 3, score: s(4, 6) } });
  });

  it('entre dos sets', () => {
    const match = create(from({ setNumber: 2, previousSets: results(s(25, 18)) }));
    expect(match).toHaveProperty('initialState');
    expect(state(match)).toMatchObject({ setsWon: s(1, 0), set: { setNumber: 2, score: s(0, 0) } });
  });

  it('sin los puntos de los anteriores, sigue contando los sets hasta el final', () => {
    let match = create(from({ setNumber: 3, previousSets: won(1, 1) }));
    expect(state(match).setsWon).toEqual(s(1, 1));
    match = closeSet(play(match, 'A'.repeat(25)));
    expect(viewLiveMatch(match).nextSet).toBe(4);
    match = closeSet(play(startNextSet(match, 'B'), 'A'.repeat(25)));
    expect(viewLiveMatch(match)).toMatchObject({ phase: 'finished', state: { setsWon: s(3, 1), matchWinner: 'A' } });
  });

  it('el relevo sigue en el mismo punto', () => {
    const match = create(SECOND);
    const taken = fromCloudRecord(match.id, newEditKey(), { code: 'ABC234', match: toCloudMatch(match) });
    expect(taken.initialState).toEqual(SECOND);
    expect(state(taken)).toEqual(state(match));
  });
});

describe('punto de partida imposible', () => {
  it.each<[string, InitialState, Partial<NewLiveMatch>, string]>([
    ['set ya ganado', from({ score: s(25, 20) }), {}, 'ya estaría terminado'],
    ['partido decidido', from({ setNumber: 3, previousSets: won(2, 0) }), { bestOf: 3 }, 'ya estaría terminado'],
    ['set que no existe', from({ setNumber: 5, previousSets: won(2, 2) }), { bestOf: 3 }, 'entre 1 y 3'],
    ['sets anteriores que faltan', from({ setNumber: 2 }), {}, 'deben sumar 1, no 0'],
    ['más tiempos muertos de los permitidos', from({ timeouts: s(3, 0) }), {}, 'no pueden superar'],
  ])('%s', (_, initialState, over, reason) => {
    expect(() => create(initialState, over)).toThrow(reason);
  });

  it('con «Jugar todos los sets» se puede seguir con el partido decidido', () => {
    const match = create(from({ setNumber: 3, previousSets: won(2, 0) }), { bestOf: 3, playAllSets: true });
    expect(state(match)).toMatchObject({ inPlay: true, matchWinner: 'A', finished: false });
  });

  it('en un amistoso, el set anterior puede haber acabado en empate', () => {
    const match = create(from({ setNumber: 2, previousSets: results(s(20, 20)) }), { bestOf: 'friendly' });
    expect(state(match)).toMatchObject({ setsWon: s(0, 0), set: { setNumber: 2 } });
    expect(viewLiveMatch(match).results).toEqual([{ score: s(20, 20), winner: null }]);
  });
});

describe('corregir el punto de partida sin nada anotado', () => {
  it('se empezó a 0-0 por error', () => {
    const match = create();
    const target = from({ setNumber: 2, score: s(7, 5), serving: 'B', previousSets: results(s(25, 23)) });
    const fixed = changeInitialState(match, target, T1);
    expect(fixed).toMatchObject({ revision: match.revision + 1, firstServe: 'B', initialState: target });
    expect(state(fixed)).toMatchObject({ setsWon: s(1, 0), set: { setNumber: 2, score: s(7, 5), serving: 'B' } });
    expect(fixed.events[0]).toMatchObject({ id: match.events[0]!.id, recordedAt: T0.toISOString() });
    // Toma las reglas de su set.
    const last = changeInitialState(match, from({ setNumber: 5, previousSets: won(2, 2) }));
    expect(last.events[0]).toMatchObject({ payload: { targetPoints: 15 } });
  });

  it('y se puede volver al principio, que se guarda sin punto de partida', () => {
    const back = changeInitialState(create(SECOND), from());
    expect(back).not.toHaveProperty('initialState');
    expect(state(back)).toMatchObject({ setsWon: s(0, 0), set: { setNumber: 1, score: s(0, 0) } });
  });

  it('los dorsales y sus cambios no cuentan como anotado y se conservan', () => {
    const match = makeSubstitution(putLineup(create(), 'A', LINEUP), 'A', { out: 7, in: 5 });
    const fixed = changeInitialState(match, SECOND);
    expect(fixed.events.slice(1)).toEqual(match.events.slice(1));
    expect(state(fixed).set!.score).toEqual(s(8, 5));
    expect(currentLineup(fixed, 'A')!.positions).toEqual([14, 5, 12, 10, 9, 3]);
  });

  it('vacía lo que se podía rehacer, que partía del tanteo anterior', () => {
    const undone = undoLast(play(create(), 'A'));
    const fixed = changeInitialState(undone, SECOND);
    expect(state(fixed).set!.score).toEqual(s(8, 5));
    expect(redoLast(fixed)).toBe(fixed);
  });

  it('no cambia nada si es el mismo o no se puede dar', () => {
    const match = create(SECOND);
    expect(changeInitialState(match, { ...SECOND })).toBe(match);
    expect(initialStateProblem(match, from({ score: s(25, 20) }))).toContain('ya estaría terminado');
    expect(changeInitialState(match, from({ score: s(25, 20) }))).toBe(match);
  });
});

describe('corregir los sets anteriores con algo anotado', () => {
  const unknown = { ...SECOND, previousSets: won(1, 0) };

  it('se sabe más tarde un resultado: lo anotado no cambia', () => {
    const match = play(create(unknown), 'AB');
    const fixed = changeInitialState(match, { ...unknown, previousSets: results(s(25, 21)) }, T1);
    expect(fixed.events).toEqual(match.events);
    expect(fixed.revision).toBe(match.revision + 1);
    expect(state(fixed).resultsBefore).toEqual([{ score: s(25, 21), winner: 'A' }]);
  });

  it.each<[string, (match: LiveMatch) => LiveMatch]>([
    ['un punto', (match) => scorePoint(match, 'A')],
    ['un tiempo muerto', (match) => addTimeout(match, 'B')],
    ['un cambio de saque', (match) => correctServe(match, 'B')],
  ])('con %s ya no se cambia el tanteo de partida', (_, note) => {
    const match = note(create(SECOND));
    const other = { ...SECOND, score: s(9, 5) };
    expect(initialStateProblem(match, other)).toContain('solo se pueden cambiar los sets anteriores');
    expect(changeInitialState(match, other)).toBe(match);
  });

  it('no se guarda si el partido habría terminado antes de un set ya anotado', () => {
    // Al mejor de 3 desde el set 2 con 0-1: gana el local y se juega el tercero.
    const second = { ...SECOND, previousSets: won(0, 1) };
    let match = closeSet(play(create(second, { bestOf: 3 }), 'A'.repeat(17)));
    match = play(startNextSet(match, 'B'), 'A');
    const wrong = { ...second, previousSets: won(1, 0) };
    expect(initialStateProblem(match, wrong)).toBe(
      'Con esos sets el partido habría terminado en el set 2 y hay sets anotados después.',
    );
    expect(changeInitialState(match, wrong)).toBe(match);
  });
});

describe('cambiar las reglas de un partido ya comenzado', () => {
  const withSet = (match: LiveMatch, index: number, over: object) => ({
    ...match.rules,
    sets: match.rules.sets.map((set, i) => (i === index ? { ...set, ...over } : set)),
  });

  it('no admite unas con las que el punto de partida no se podría dar', () => {
    const match = create(from({ score: s(20, 10), timeouts: s(2, 0) }));
    expect(rulesStartProblem(match, withSet(match, 0, { targetPoints: 15 }))).toContain('ya estaría terminado');
    expect(changeRules(match, withSet(match, 0, { targetPoints: 15 }))).toBe(match);
    expect(changeRules(match, withSet(match, 0, { maxTimeouts: 1 }))).toBe(match);
    const longer = changeRules(match, withSet(match, 0, { targetPoints: 30 }));
    expect(state(longer).set!.rules.targetPoints).toBe(30);
    expect(rulesStartProblem(create(), withSet(match, 0, { targetPoints: 15 }))).toBeNull();
  });

  it('los sets anteriores cuentan como cerrados aunque no se sepan sus puntos', () => {
    const match = create(from({ setNumber: 3, previousSets: won(1, 1) }), { bestOf: 3 });
    expect(closedSets(match)).toBe(2);
    expect(closedSets(create())).toBe(0);
    expect(closedSets(closeSet(play(create(), 'A'.repeat(25))))).toBe(1);
    const rules = { ...match.rules, sets: match.rules.sets.map((set) => ({ ...set, targetPoints: 21 })) };
    expect(rulesForBestOf(match, rules, 5).sets.slice(0, 2)).toEqual(rules.sets.slice(0, 2));
  });
});

describe('rotación con el set empezado', () => {
  const positions = (match: LiveMatch) => currentLineup(match, 'A')?.positions;

  it('si saca el equipo, quien está en la 1 saca y se rota al recuperar el saque', () => {
    const match = putLineup(create(from({ score: s(13, 10) })), 'A', LINEUP);
    expect(positions(match)![0]).toBe(14);
    expect(positions(play(match, 'A'))).toEqual(LINEUP.positions);
    expect(positions(play(match, 'AB'))).toEqual(LINEUP.positions);
    expect(positions(play(match, 'ABA'))).toEqual([7, 12, 10, 9, 3, 14]);
  });

  it('si saca el rival, se rota con el primer punto propio', () => {
    const match = putLineup(create(from({ score: s(13, 10), serving: 'B' })), 'A', LINEUP);
    expect(positions(play(match, 'B'))).toEqual(LINEUP.positions);
    expect(positions(play(match, 'BA'))).toEqual([7, 12, 10, 9, 3, 14]);
  });
});

describe('ajustes: punto de partida y reglas a la vez', () => {
  const settings = (match: LiveMatch, over: Partial<LiveSettings>): LiveSettings => ({
    teams: match.teams,
    rules: match.rules,
    pauses: matchPauses(match),
    ...over,
  });
  const allSets = { ...create(undefined, { bestOf: 3 }).rules, playAllSets: true };

  it('con algo anotado, corrige los sets anteriores junto al formato que los admite', () => {
    const second = from({ setNumber: 3, previousSets: won(1, 1) });
    const match = play(create(second, { bestOf: 3 }), 'A');
    const initialState = { ...second, previousSets: won(2, 0) };
    expect(initialStateProblem(match, initialState)).toContain('ya estaría terminado');
    const fixed = applySettings(match, settings(match, { initialState, rules: allSets }), 'correct', T1);
    expect(fixed).toMatchObject({ initialState, rules: { playAllSets: true }, revision: match.revision + 1 });
    expect(fixed.events).toEqual(match.events);
    expect(state(fixed).setsWon).toEqual(s(2, 0));
  });

  it('no aplica ninguno de los dos si juntos no valen', () => {
    const match = create();
    const wrong = { initialState: from({ setNumber: 3, previousSets: won(2, 0) }), rules: { ...allSets, playAllSets: false } };
    expect(applySettings(match, settings(match, wrong))).toBe(match);
  });
});
