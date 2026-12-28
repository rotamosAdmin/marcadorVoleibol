import { describe, expect, it } from 'vitest';
import { playersOnCourt, rotateLineup, rotateLineupBack, substitute, substitutionProblem, validateLineup } from './court-rotation';
import { LINEUP } from './match-log.testing';
import type { Lineup } from './project';

const rotated = (lineup: Lineup, times: number): Lineup =>
  Array.from({ length: times }).reduce<Lineup>((current) => rotateLineup(current), lineup);
const court = (lineup: Lineup, serving: boolean) => playersOnCourt(lineup, serving).map(({ number }) => number);
const withoutLibero: Lineup = { ...LINEUP, libero: null, liberoFor: [] };

describe('dorsales válidos', () => {
  it.each<[string, Partial<Lineup>]>([
    ['con líbero por dos personas opuestas', {}],
    ['con líbero por una persona', { liberoFor: [7] }],
    ['con líbero que aún no entra por nadie', { liberoFor: [] }],
    ['sin líbero', { libero: null, liberoFor: [] }],
    ['del 0 al 99', { positions: [0, 99, 12, 10, 9, 3] }],
  ])('%s', (_, over) => {
    expect(validateLineup({ ...LINEUP, ...over })).toEqual([]);
  });

  it.each<[string, Partial<Lineup>, string]>([
    ['faltan', { positions: [14, 7, 12, 10, 9] }, 'Deben indicarse los seis dorsales.'],
    ['sobran', { positions: [14, 7, 12, 10, 9, 3, 5] }, 'Deben indicarse los seis dorsales.'],
    ['repetido', { positions: [7, 7, 12, 10, 9, 3] }, 'El 7 está repetido.'],
    ['el del líbero está entre los seis', { libero: 10 }, 'El 10 está repetido.'],
    ['más de 99', { positions: [100, 7, 12, 10, 9, 3] }, 'Los dorsales deben ser números enteros entre 0 y 99.'],
    ['con decimales', { libero: 1.5 }, 'Los dorsales deben ser números enteros entre 0 y 99.'],
    ['negativo', { libero: -1 }, 'Los dorsales deben ser números enteros entre 0 y 99.'],
    ['sin líbero que entre', { libero: null }, 'Sin líbero no puede indicarse por quiénes entra.'],
    ['por tres personas', { liberoFor: [12, 3, 7] }, 'El líbero puede entrar por dos personas como mucho.'],
    ['por alguien de fuera', { liberoFor: [5] }, 'El líbero solo puede entrar por alguien de los seis dorsales.'],
    [
      'no opuestas',
      { liberoFor: [14, 7] },
      'Las dos personas por las que entra el líbero deben estar en posiciones opuestas.',
    ],
    [
      'dos veces la misma',
      { liberoFor: [3, 3] },
      'Las dos personas por las que entra el líbero deben estar en posiciones opuestas.',
    ],
  ])('no: %s', (_, over, message) => {
    expect(validateLineup({ ...LINEUP, ...over })).toEqual([message]);
  });
});

describe('rotación', () => {
  it('quien está en la 2 pasa a la 1 y quien está en la 1, a la 6', () => {
    expect(rotateLineup(LINEUP)).toEqual({ ...LINEUP, positions: [7, 12, 10, 9, 3, 14] });
  });

  it('atrás deshace una rotación', () => {
    expect(rotateLineupBack(rotateLineup(LINEUP))).toEqual(LINEUP);
    expect(rotateLineupBack(LINEUP).positions).toEqual([3, 14, 7, 12, 10, 9]);
  });

  it('seis rotaciones la dejan como estaba, y todas son válidas', () => {
    for (let times = 0; times < 6; times++) expect(validateLineup(rotated(LINEUP, times))).toEqual([]);
    expect(rotated(LINEUP, 6)).toEqual(LINEUP);
  });
});

describe('quién está en el campo', () => {
  // De la posición 1 a la 6, en cada una de las seis rotaciones.
  it.each([
    [0, [14, 7, 12, 10, 9, 1], [14, 7, 12, 10, 9, 1]],
    [1, [7, 12, 10, 9, 1, 14], [7, 12, 10, 9, 1, 14]],
    [2, [12, 10, 9, 3, 14, 7], [1, 10, 9, 3, 14, 7]],
    [3, [10, 9, 3, 14, 7, 1], [10, 9, 3, 14, 7, 1]],
    [4, [9, 3, 14, 7, 1, 10], [9, 3, 14, 7, 1, 10]],
    [5, [3, 14, 7, 12, 10, 9], [1, 14, 7, 12, 10, 9]],
  ])('con líbero, rotación %i', (times, serving, receiving) => {
    const lineup = rotated(LINEUP, times);
    expect(court(lineup, true)).toEqual(serving);
    expect(court(lineup, false)).toEqual(receiving);
  });

  it.each([0, 1, 2, 3, 4, 5])('sin líbero, los seis dorsales: rotación %i', (times) => {
    const lineup = rotated(withoutLibero, times);
    expect(court(lineup, true)).toEqual(lineup.positions);
    expect(court(lineup, false)).toEqual(lineup.positions);
  });

  it('dice por quién está el líbero', () => {
    expect(playersOnCourt(LINEUP, true)[5]).toEqual({ number: 1, starter: 3 });
    expect(playersOnCourt(LINEUP, true)[0]).toEqual({ number: 14, starter: 14 });
  });

  it('por una sola persona, solo sale mientras ella está delante o saca', () => {
    const lineup: Lineup = { ...LINEUP, liberoFor: [3] };
    const inCourt = [0, 1, 2, 3, 4, 5].map((times) => court(rotated(lineup, times), true).includes(1));
    expect(inCourt).toEqual([true, true, false, false, false, false]);
  });
});

describe('cambios', () => {
  it('quien entra ocupa la misma posición', () => {
    expect(substitutionProblem(LINEUP, { out: 7, in: 5 })).toBeNull();
    expect(substitute(LINEUP, { out: 7, in: 5 })).toEqual({ ...LINEUP, positions: [14, 5, 12, 10, 9, 3] });
  });

  it('si sale alguien por quien entra el líbero, pasa a entrar por quien le sustituye', () => {
    const changed = substitute(LINEUP, { out: 3, in: 8 });
    expect(changed).toEqual({ positions: [14, 7, 12, 10, 9, 8], libero: 1, liberoFor: [12, 8] });
    expect(validateLineup(changed)).toEqual([]);
    expect(playersOnCourt(changed, true)[5]).toEqual({ number: 1, starter: 8 });
  });

  it.each([
    [{ out: 5, in: 8 }, 'El 5 no está en el campo.'],
    [{ out: 1, in: 8 }, 'El 1 no está en el campo.'],
    [{ out: 7, in: 9 }, 'El 9 ya está en el campo.'],
    [{ out: 7, in: 7 }, 'El 7 ya está en el campo.'],
    [{ out: 7, in: 1 }, 'El 1 es el líbero.'],
    [{ out: 7, in: 100 }, 'El dorsal que entra debe ser un número entero entre 0 y 99.'],
  ])('no: %j', (substitution, message) => {
    expect(substitutionProblem(LINEUP, substitution)).toBe(message);
  });
});
