// Escenarios de «Estadísticas de rotación y saque» (`rotaciones-en-directo`, D7).
import { describe, expect, it } from 'vitest';
import { defaultSetRules } from './create-project';
import {
  correction,
  LINEUP,
  lineup,
  point,
  points,
  serve,
  serviceError,
  setEnd,
  setStart,
} from './match-log.testing';
import { matchStats, matchTotals, type RotationRow } from './match-stats';
import type { MatchEvent, TeamId } from './project';

const statsOf = (events: readonly MatchEvent[]) =>
  matchStats({ rules: { bestOf: 5, sets: defaultSetRules(5) }, firstServe: 'A', events }).sets;

const row = (number: number, values: Partial<RotationRow> = {}): RotationRow => ({
  number,
  won: 0,
  lost: 0,
  serveWon: 0,
  serveLost: 0,
  bestStreak: 0,
  serveErrors: 0,
  ...values,
});

/** El 7 en la posición 1: saca él. */
const sevenServes = (team: TeamId = 'A') => lineup(team, { positions: [7, 12, 10, 9, 3, 14], liberoFor: [] });

describe('rotación y saque por dorsal', () => {
  it('atribuye cada punto al dorsal que estaba en la posición 1 antes de él', () => {
    const [set] = statsOf([setStart({ serving: 'B' }), lineup('A'), ...points('BBA')]);
    // El que recupera el saque es de la rotación del 14; el 7, que pasa a la 1, aún no ha jugado.
    expect(set!.rotation).toEqual({ A: [row(14, { won: 1, lost: 2 })] });
  });

  it('cuenta los puntos al saque, la mejor racha y el fallo', () => {
    const [set] = statsOf([setStart(), sevenServes(), ...points('AAAA'), serviceError('B')]);
    expect(set!.rotation!.A).toEqual([
      row(7, { won: 4, lost: 1, serveWon: 4, serveLost: 1, bestStreak: 4, serveErrors: 1 }),
    ]);
    expect(set!.serviceErrors).toEqual({ A: 1, B: 0 });
  });

  it('corta la racha al perder un punto y se queda con la mejor', () => {
    const [set] = statsOf([setStart(), sevenServes(), ...points('AA'), point('B'), serve('A'), point('A')]);
    expect(set!.rotation!.A![0]).toMatchObject({ serveWon: 3, serveLost: 1, bestStreak: 2 });
  });

  it('corta la racha si cambia quien saca, también al volver a poner los dorsales', () => {
    const [set] = statsOf([setStart(), sevenServes(), ...points('AA'), lineup('A'), point('A'), sevenServes(), point('A')]);
    expect(set!.rotation!.A).toEqual([
      row(7, { won: 3, serveWon: 3, bestStreak: 2 }),
      row(14, { won: 1, serveWon: 1, bestStreak: 1 }),
    ]);
  });

  it('suma en el partido los dos sets, con la mayor de sus mejores rachas', () => {
    // El set 1 lo gana A con el 7 al saque desde el 0-0; en el set 2 gana 2 puntos y falla.
    const sets = statsOf([
      setStart(),
      sevenServes(),
      ...points('A'.repeat(25)),
      setEnd(),
      setStart({ setNumber: 2 }),
      sevenServes(),
      ...points('AA'),
      serviceError('B'),
    ]);
    expect(matchTotals(sets)).toEqual({
      serviceErrors: { A: 1, B: 0 },
      rotation: {
        A: [row(7, { won: 27, lost: 1, serveWon: 27, serveLost: 1, bestStreak: 25, serveErrors: 1 })],
      },
    });
  });

  it('lleva la de cada equipo por separado', () => {
    const [set] = statsOf([setStart(), lineup('A'), lineup('B', LINEUP), point('A')]);
    expect(set!.rotation).toEqual({
      A: [row(14, { won: 1, serveWon: 1, bestStreak: 1 })],
      B: [row(14, { lost: 1 })],
    });
  });

  it('sin rotación ni fallos no hay datos', () => {
    const [set] = statsOf([setStart(), ...points('ABAB')]);
    expect(set).not.toHaveProperty('rotation');
    expect(set).not.toHaveProperty('serviceErrors');
    expect(matchTotals([set!])).toEqual({});
  });

  it('un fallo anotado como punto normal cuenta como punto y no como fallo', () => {
    const [set] = statsOf([setStart(), sevenServes(), point('B')]);
    expect(set!.rotation!.A![0]).toMatchObject({ lost: 1, serveLost: 1, serveErrors: 0 });
    expect(set).not.toHaveProperty('serviceErrors');
  });

  it('cuenta los fallos sin dorsales, y no los puntos anotados antes de ponerlos', () => {
    const [set] = statsOf([setStart(), serviceError('B'), serviceError('A'), sevenServes(), point('A')]);
    expect(set!.serviceErrors).toEqual({ A: 1, B: 1 });
    expect(set!.rotation!.A).toEqual([row(7, { won: 1, serveWon: 1, bestStreak: 1 })]);
  });

  it('no es fallo si quien anota ya sacaba', () => {
    const [set] = statsOf([setStart(), serviceError('A')]);
    expect(set).not.toHaveProperty('serviceErrors');
  });

  it('las correcciones de marcador no son puntos', () => {
    const [set] = statsOf([setStart(), sevenServes(), correction(10, 8), point('A')]);
    expect(set!.rotation!.A).toEqual([row(7, { won: 1, serveWon: 1, bestStreak: 1 })]);
  });
});
