import { describe, expect, it } from 'vitest';
import { alignInitialState } from './align-initial-state';
import { logOf, point, s, setEnd, setStart } from './match-log.testing';

describe('alignInitialState', () => {
  it('copia saque, marcador y tiempos muertos del inicio del primer set', () => {
    const log = logOf([setStart({ serving: 'B', score: s(5, 3), timeouts: s(1, 0) }), point('A')], {
      setNumber: 1,
      previousSets: { kind: 'won', won: s(0, 0) },
    });
    const aligned = alignInitialState(log);
    expect(aligned.initialState).toEqual({
      ...log.initialState,
      serving: 'B',
      score: s(5, 3),
      timeouts: s(1, 0),
    });
    expect(aligned.events).toBe(log.events);
  });

  it('devuelve el mismo objeto si ya coincide', () => {
    const log = logOf([setStart({ serving: 'B' })], { serving: 'B' });
    expect(alignInitialState(log)).toBe(log);
  });

  it('sin inicio de set no cambia nada', () => {
    const log = logOf([point('A')], { serving: 'B', score: s(2, 1) });
    expect(alignInitialState(log)).toBe(log);
  });

  it('si el primer inicio es de otro set, no cambia nada', () => {
    const log = logOf([setStart({ setNumber: 2, serving: 'B' })], { setNumber: 1 });
    expect(alignInitialState(log)).toBe(log);
  });

  it('solo cuenta el primer inicio de set', () => {
    const log = logOf([setStart({ serving: 'A' }), setEnd(), setStart({ setNumber: 2, serving: 'B' })]);
    expect(alignInitialState(log)).toBe(log);
  });

  it('con un contenido no válido no cambia nada', () => {
    const invalid = [
      setStart({ serving: 'B', score: s(25, 20) }),
      setStart({ serving: 'B', timeouts: s(3, 0) }),
      setStart({ serving: 'B', score: s(-1, 0) }),
    ];
    for (const start of invalid) {
      const log = logOf([start]);
      expect(alignInitialState(log)).toBe(log);
    }
  });

  it('nunca toca el número de set ni los sets anteriores', () => {
    const previousSets = { kind: 'results', results: [s(25, 20), s(20, 25)] } as const;
    const log = logOf([setStart({ setNumber: 3, serving: 'B', score: s(4, 4) })], {
      setNumber: 3,
      previousSets,
    });
    const aligned = alignInitialState(log);
    expect(aligned.initialState.setNumber).toBe(3);
    expect(aligned.initialState.previousSets).toBe(previousSets);
    expect(aligned.initialState.score).toEqual(s(4, 4));
  });
});
