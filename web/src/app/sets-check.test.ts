import { describe, expect, it } from 'vitest';
import { defaultSetRules } from '../domain/create-project';
import { logOf, point, s, setEnd, setStart } from '../domain/match-log.testing';
import type { MatchLog } from '../domain/match-state';
import type { InitialState, MatchRules, PreviousSets } from '../domain/project';
import { checkPreviousSetsCorrection, checkSets, EMPTY_FIELDS, officialRulesText, ruleKey, SET_NUMBER_KEY, scoreKey } from './sets-check';

const rules: MatchRules = { bestOf: 5, sets: defaultSetRules(5) };
const NAN = Number.NaN;

const defaultInitialState = (): InitialState => ({
  setNumber: 1,
  previousSets: { kind: 'results', results: [] },
  score: { A: 0, B: 0 },
  serving: 'A',
  timeouts: { A: 0, B: 0 },
});

const startingAtSet3 = (results: InitialState['previousSets'] & { kind: 'results' }): InitialState => ({
  ...defaultInitialState(),
  setNumber: 3,
  previousSets: results,
});

describe('checkSets', () => {
  it('no avisa de nada con las reglas oficiales y el comienzo del partido', () => {
    const problems = checkSets({ rules, initialState: defaultInitialState() });
    expect(problems.rules).toEqual({ messages: [], fields: [] });
    expect(problems.start).toEqual({ messages: [], fields: [] });
  });

  it('un resultado vacío avisa en la opción del vídeo y marca solo los campos vacíos', () => {
    const initialState = startingAtSet3({
      kind: 'results',
      results: [
        { A: 25, B: 20 },
        { A: NAN, B: 18 },
      ],
    });
    const problems = checkSets({ rules, initialState });
    expect(problems.start).toEqual({ messages: [EMPTY_FIELDS], fields: [scoreKey('results.1', 'A')] });
    expect(problems.rules.messages).toEqual([]);
  });

  it('al completar el resultado desaparecen el aviso y las marcas', () => {
    const initialState = startingAtSet3({
      kind: 'results',
      results: [
        { A: 25, B: 20 },
        { A: 25, B: 18 },
      ],
    });
    expect(checkSets({ rules, initialState }).start).toEqual({ messages: [], fields: [] });
  });

  it('un campo de reglas vacío avisa en la opción de las reglas, no en la del vídeo', () => {
    const sets = rules.sets.map((set, index) => (index === 1 ? { ...set, minLead: NAN } : set));
    const problems = checkSets({ rules: { ...rules, sets }, initialState: defaultInitialState() });
    expect(problems.rules).toEqual({ messages: [EMPTY_FIELDS], fields: [ruleKey(1, 'minLead')] });
    expect(problems.start.messages).toEqual([]);
  });

  it('unas reglas imposibles marcan los campos de ese set y no comprueban el estado inicial', () => {
    const sets = rules.sets.map((set, index) => (index === 0 ? { ...set, targetPoints: 0 } : set));
    const problems = checkSets({ rules: { ...rules, sets }, initialState: defaultInitialState() });
    expect(problems.rules.messages[0]).toMatch(/^Set 1: /);
    expect(problems.rules.fields).toEqual([
      ruleKey(0, 'targetPoints'),
      ruleKey(0, 'minLead'),
      ruleKey(0, 'maxTimeouts'),
    ]);
    expect(problems.start.messages).toEqual([]);
  });

  it('un estado imposible avisa en la opción del vídeo', () => {
    const initialState: InitialState = { ...defaultInitialState(), setNumber: 3 };
    const { start } = checkSets({
      rules,
      initialState: { ...initialState, previousSets: { kind: 'won', won: { A: 0, B: 0 } } },
    });
    expect(start.messages.length).toBeGreaterThan(0);
    expect(start.fields).toEqual([]);
  });

  describe('en un amistoso', () => {
    const friendly: MatchRules = { bestOf: 'friendly', sets: defaultSetRules('friendly') };

    it('admite empezar en cualquier set, con sets empatados entre los anteriores', () => {
      const initialState: InitialState = {
        ...defaultInitialState(),
        setNumber: 7,
        previousSets: {
          kind: 'results',
          results: [
            { A: 25, B: 20 },
            { A: 20, B: 20 },
            { A: 18, B: 25 },
            { A: 10, B: 10 },
            { A: 25, B: 23 },
            { A: 12, B: 12 },
          ],
        },
      };
      expect(checkSets({ rules: friendly, initialState }).start).toEqual({ messages: [], fields: [] });
    });

    it('admite menos sets ganados que sets anteriores, pero no más', () => {
      const won = (A: number, B: number): InitialState => ({
        ...defaultInitialState(),
        setNumber: 4,
        previousSets: { kind: 'won', won: { A, B } },
      });
      expect(checkSets({ rules: friendly, initialState: won(1, 1) }).start.messages).toEqual([]);
      expect(checkSets({ rules: friendly, initialState: won(3, 1) }).start.messages).toHaveLength(1);
    });

    it('rechaza el set 100 y un número de set vacío, que marca su campo', () => {
      const at = (setNumber: number): InitialState => ({ ...defaultInitialState(), setNumber });
      expect(checkSets({ rules: friendly, initialState: at(100) }).start.messages).toHaveLength(1);
      expect(checkSets({ rules: friendly, initialState: at(NAN) }).start).toEqual({
        messages: [EMPTY_FIELDS],
        fields: [SET_NUMBER_KEY],
      });
    });
  });
});

describe('jugar todos los sets', () => {
  const best3: MatchRules = { bestOf: 3, sets: defaultSetRules(3) };
  const thirdSetAfter20 = startingAtSet3({ kind: 'results', results: [{ A: 25, B: 10 }, { A: 25, B: 12 }] });

  it('con la opción, empezar en el set 3 con 2-0 vale: es el vídeo del último set', () => {
    const problems = checkSets({ rules: { ...best3, playAllSets: true }, initialState: thirdSetAfter20 });
    expect(problems.start.messages).toEqual([]);
  });

  it('sin la opción, el mismo estado se rechaza: el partido ya habría terminado', () => {
    const problems = checkSets({ rules: best3, initialState: thirdSetAfter20 });
    expect(problems.start.messages.length).toBeGreaterThan(0);
  });

});

describe('officialRulesText', () => {
  it('al mejor de 3 y de 5 resume las reglas oficiales', () => {
    const text = 'Sets a 25 puntos, salvo el último, a 15, siempre con diferencia de 2. Dos tiempos muertos por set y equipo.';
    expect(officialRulesText(3)).toBe(text);
    expect(officialRulesText(5)).toBe(text);
  });

  it('en un amistoso dice que el partido termina cuando se indique', () => {
    expect(officialRulesText('friendly')).toBe(
      'Sets a 25 puntos con diferencia de 2; el partido termina cuando se indique. Dos tiempos muertos por set y equipo.',
    );
  });
});

describe('checkPreviousSetsCorrection', () => {
  const startedAtSet5 = (previousSets: PreviousSets): MatchLog =>
    logOf([setStart({ setNumber: 5, targetPoints: 15, score: s(7, 4) })], { setNumber: 5, previousSets });
  const results = (...scores: [number, number][]): PreviousSets => ({
    kind: 'results',
    results: scores.map(([A, B]) => s(A, B)),
  });
  const saved = startedAtSet5({ kind: 'won', won: s(2, 2) });

  it('admite los resultados de cuatro sets terminados', () => {
    const problems = checkPreviousSetsCorrection(saved, results([25, 20], [20, 25], [25, 22], [22, 25]));
    expect(problems).toEqual({ messages: [], fields: [] });
  });

  it('un campo vacío, marcado', () => {
    const problems = checkPreviousSetsCorrection(saved, results([25, 20], [Number.NaN, 25], [25, 22], [22, 25]));
    expect(problems).toEqual({ messages: [EMPTY_FIELDS], fields: [scoreKey('results.1', 'A')] });
  });

  it('un set sin terminar', () => {
    const { messages } = checkPreviousSetsCorrection(saved, results([25, 20], [20, 25], [24, 23], [22, 25]));
    expect(messages).toEqual(['El resultado del set 3 (24-23) no es el de un set terminado.']);
  });

  it('sets ganados que no suman los sets anteriores', () => {
    const { messages } = checkPreviousSetsCorrection(saved, { kind: 'won', won: s(2, 1) });
    expect(messages).toEqual(['Para empezar en el set 5, los sets anteriores deben sumar 4, no 3.']);
  });

  it('los sets anotados de más, sin marcar campos', () => {
    const log = logOf(
      [
        setStart({ setNumber: 3, score: s(24, 10) }),
        point('A'),
        setEnd(),
        setStart({ setNumber: 4, score: s(10, 24) }),
        point('B'),
        setEnd(),
        setStart({ setNumber: 5, targetPoints: 15, score: s(7, 4) }),
      ],
      { setNumber: 3, previousSets: { kind: 'won', won: s(1, 1) } },
    );
    const problems = checkPreviousSetsCorrection(log, { kind: 'won', won: s(2, 0) });
    expect(problems.fields).toEqual([]);
    expect(problems.messages[0]).toContain('hay sets anotados después');
  });
});
