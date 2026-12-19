// Corregir los sets anteriores con la anotación empezada (`corregir-sets-anteriores`, D4).
import { describe, expect, it } from 'vitest';
import { defaultSetRules } from './create-project';
import { friendlyLogOf, logOf, point, s, setEnd, setStart } from './match-log.testing';
import { currentState, previousSetsProblem, type MatchLog } from './match-state';
import type { MatchEvent, PreviousSets, TeamId } from './project';

const won = (A: number, B: number): PreviousSets => ({ kind: 'won', won: s(A, B) });

/** Un set ganado con su último punto y cerrado. */
const played = (setNumber: number, team: TeamId, targetPoints = 25): MatchEvent[] => [
  setStart({ setNumber, targetPoints, score: team === 'A' ? s(targetPoints - 1, 10) : s(10, targetPoints - 1) }),
  point(team),
  setEnd(),
];

/** Al mejor de 5, desde el set 3 con 1-1: A gana el 3, B el 4 y el 5 está empezado. */
const fromSetThree = (playAllSets = false): MatchLog => ({
  ...logOf([...played(3, 'A'), ...played(4, 'B'), setStart({ setNumber: 5, targetPoints: 15, score: s(7, 4) })], {
    setNumber: 3,
    previousSets: won(1, 1),
  }),
  rules: { bestOf: 5, sets: defaultSetRules(5), ...(playAllSets ? { playAllSets: true } : {}) },
});

describe('previousSetsProblem', () => {
  it('rechaza lo que termina el partido antes de un set anotado', () => {
    const problem = previousSetsProblem(fromSetThree(), won(2, 0));
    expect(problem).toContain('set 3');
    expect(problem).toContain('sets anotados');
  });

  it('lo admite con todos los sets', () => {
    expect(previousSetsProblem(fromSetThree(true), won(2, 0))).toBeNull();
  });

  it('admite una corrección que no termina el partido', () => {
    expect(previousSetsProblem(fromSetThree(), won(1, 1))).toBeNull();
    const results: PreviousSets = { kind: 'results', results: [s(25, 20), s(20, 25)] };
    expect(previousSetsProblem(fromSetThree(), results)).toBeNull();
    // Con 0-2, B ganaría el partido en el set 4.
    expect(previousSetsProblem(fromSetThree(), won(0, 2))).toContain('set 4');
  });

  it('admite que el partido deje de estar terminado', () => {
    const log = logOf(played(4, 'A'), { setNumber: 4, previousSets: won(2, 1) });
    expect(currentState(log).finished).toBe(true);
    expect(previousSetsProblem(log, won(1, 2))).toBeNull();
    expect(currentState({ ...log, initialState: { ...log.initialState, previousSets: won(1, 2) } }).finished).toBe(
      false,
    );
  });

  it('no bloquea por una incoherencia anterior a la corrección', () => {
    // A gana el 3 y el 4 con 2-0 ya hecho: el set 4 ya estaba tras el fin del partido.
    const log = {
      ...fromSetThree(),
      initialState: { ...fromSetThree().initialState, previousSets: won(2, 0) as PreviousSets },
    };
    expect(previousSetsProblem(log, won(2, 0))).toBeNull();
  });

  it('en un amistoso no hay set tras el que terminar', () => {
    const log = friendlyLogOf(played(3, 'A'), { setNumber: 3, previousSets: won(1, 1) });
    expect(previousSetsProblem(log, won(2, 0))).toBeNull();
  });
});
