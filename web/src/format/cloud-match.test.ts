// Dorsales, cambios y fallos de saque que llegan a la nube (D1 de `rotaciones-en-directo`).
import { describe, expect, it } from 'vitest';
import { toCloudMatch, type CloudMatch } from '../domain/live-cloud';
import { createLiveMatch, viewLiveMatch } from '../domain/live-match';
import { summarizeLiveMatch } from '../domain/live-summary';
import { LINEUP, lineup, point, serviceError, substitution } from '../domain/match-log.testing';
import type { InitialState, MatchEvent } from '../domain/project';
import { parseCloudMatch } from './cloud-match';

const base = toCloudMatch(
  createLiveMatch({
    teams: { A: { name: 'Leonas', color: '#1d4ed8' }, B: { name: 'Tigres', color: '#b91c1c' } },
    bestOf: 5,
    firstServe: 'B',
  }),
);
const matchWith = (...events: MatchEvent[]): CloudMatch => ({
  ...base,
  events: [...base.events, ...events.map((event) => ({ ...event, videoTimeMs: null }))],
});
/** Un evento con ese contenido, como llegaría de fuera. */
const parseWith = (event: MatchEvent, changes: object) => () => {
  const match = matchWith(event);
  const last = match.events.at(-1)!;
  return parseCloudMatch({ ...match, events: [...base.events, { ...last, ...changes }] });
};

describe('partido con rotación en la nube', () => {
  it('conserva los dorsales, los cambios y los fallos de saque', () => {
    const match = matchWith(
      lineup('A'),
      lineup('B', { libero: null, liberoFor: [] }),
      substitution('A', 7, 5),
      serviceError('A'),
      point('B'),
    );
    const parsed = parseCloudMatch(JSON.parse(JSON.stringify(match)));
    expect(parsed).toEqual(match);
    expect(parsed.events.at(-1)!.payload).toEqual({});
    expect(viewLiveMatch(parsed).state.set!.lineups!.A!.positions).toEqual([5, 12, 10, 9, 3, 14]);
  });

  it('descarta lo que no conoce, como un nombre junto a los dorsales', () => {
    const parsed = parseWith(lineup('A'), { payload: { ...LINEUP, names: ['Ane'] } })();
    expect(parsed.events.at(-1)!.payload).toEqual(LINEUP);
  });

  it('admite un cambio incoherente: lo señala la cronología', () => {
    expect(parseCloudMatch(matchWith(substitution('A', 7, 5))).events).toHaveLength(2);
  });

  it.each<[string, () => unknown]>([
    ['cinco dorsales', parseWith(lineup('A'), { payload: { ...LINEUP, positions: [14, 7, 12, 10, 9] } })],
    ['un dorsal repetido', parseWith(lineup('A'), { payload: { ...LINEUP, positions: [7, 7, 12, 10, 9, 3] } })],
    ['un dorsal de más de 99', parseWith(lineup('A'), { payload: { ...LINEUP, libero: 100 } })],
    ['un dorsal que es un texto', parseWith(lineup('A'), { payload: { ...LINEUP, libero: 'Ane' } })],
    ['el líbero por dos personas no opuestas', parseWith(lineup('A'), { payload: { ...LINEUP, liberoFor: [14, 7] } })],
    ['dorsales sin equipo', parseWith(lineup('A'), { team: undefined })],
    ['un cambio sin quien entra', parseWith(substitution('A', 7, 5), { payload: { out: 7 } })],
    ['un cambio con decimales', parseWith(substitution('A', 7, 5), { payload: { out: 7, in: 5.5 } })],
    ['un fallo de saque que no es «true»', parseWith(serviceError('A'), { payload: { serviceError: 'sí' } })],
  ])('rechaza %s', (_, parse) => {
    expect(parse).toThrow('no son válidos');
  });

  it('el resumen para seguirlo es el mismo que sin rotación', () => {
    const rotated = matchWith(lineup('A'), substitution('A', 7, 5), serviceError('A'));
    expect(summarizeLiveMatch(rotated)).toEqual(summarizeLiveMatch(matchWith(point('A'))));
  });
});

describe('partido ya comenzado en la nube', () => {
  const initialState: InitialState = {
    setNumber: 2,
    previousSets: { kind: 'results', results: [{ A: 25, B: 21 }] },
    score: { A: 8, B: 5 },
    serving: 'B',
    timeouts: { A: 1, B: 0 },
  };
  const teams = base.teams;
  const started = toCloudMatch(createLiveMatch({ teams, bestOf: 5, firstServe: 'B', initialState }));
  const received = (changes: object): unknown => JSON.parse(JSON.stringify({ ...started, ...changes }));

  it('conserva el punto de partida', () => {
    expect(parseCloudMatch(received({}))).toEqual(started);
    const won = { ...initialState, previousSets: { kind: 'won', won: { A: 0, B: 1 } } } as const;
    const unknown = toCloudMatch(createLiveMatch({ teams, bestOf: 5, firstServe: 'B', initialState: won }));
    expect(parseCloudMatch(JSON.parse(JSON.stringify(unknown)))).toEqual(unknown);
  });

  it('un partido de antes se lee como empezado en el set 1 a 0-0', () => {
    const parsed = parseCloudMatch(JSON.parse(JSON.stringify(base)));
    expect(parsed).toEqual(base);
    expect(parsed).not.toHaveProperty('initialState');
    expect(viewLiveMatch(parsed).state.set).toMatchObject({ setNumber: 1, score: { A: 0, B: 0 } });
  });

  it.each<[string, object]>([
    ['otro tanteo que el inicio del set', { initialState: { ...initialState, score: { A: 9, B: 5 } } }],
    ['otros tiempos muertos', { initialState: { ...initialState, timeouts: { A: 0, B: 0 } } }],
    ['otro saque', { initialState: { ...initialState, serving: 'A' } }],
    ['otro «firstServe»', { firstServe: 'A' }],
    ['otro set', { initialState: { ...initialState, setNumber: 3 } }],
    ['sets anteriores que no suman', { initialState: { ...initialState, previousSets: { kind: 'results', results: [] } } }],
    ['un set anterior sin terminar', { initialState: { ...initialState, previousSets: { kind: 'results', results: [{ A: 20, B: 3 }] } } }],
    ['un punto de partida con otra forma', { initialState: 'set 2' }],
    ['el punto de partida perdido', { initialState: undefined }],
  ])('rechaza %s', (_, changes) => {
    expect(() => parseCloudMatch(received(changes))).toThrow('no son válidos');
  });
});
