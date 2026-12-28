// La rotación en el estado del partido (D1 y D2 de `rotaciones-en-directo`).
import { describe, expect, it } from 'vitest';
import { removeEvents } from './event-list';
import { createLiveMatch, redoLast, scorePoint, undoLast, type LiveMatch } from './live-match';
import {
  correction,
  LINEUP,
  lineup,
  logOf,
  point,
  points,
  s,
  serve,
  serviceError,
  setEnd,
  setStart,
  substitution,
  timeout,
} from './match-log.testing';
import { currentState, replay } from './match-state';
import type { MatchEvent, TeamId } from './project';

const START = [14, 7, 12, 10, 9, 3];
const ROTATED = [7, 12, 10, 9, 3, 14];

const set = (...events: MatchEvent[]) => currentState(logOf(events)).set!;
const positions = (events: MatchEvent[], team: TeamId = 'A') => set(...events).lineups?.[team]?.positions;
const issues = (events: MatchEvent[]) => replay(logOf(events)).map((step) => step.issues.map(({ code }) => code).join());
/** Saca el visitante y el local lleva los dorsales. */
const receiving = () => [setStart({ serving: 'B' }), lineup('A')];

describe('rotación con los puntos', () => {
  it('rota quien gana el punto sin tener el saque', () => {
    expect(positions([...receiving(), point('A')])).toEqual(ROTATED);
  });

  it('no rota con el saque ni al perder el punto', () => {
    expect(positions([...receiving(), ...points('AAA')])).toEqual(ROTATED);
    expect(positions([...receiving(), ...points('BB')])).toEqual(START);
    expect(positions([...receiving(), ...points('AB')])).toEqual(ROTATED);
  });

  it('corregir el marcador o el saque y un tiempo muerto no rotan', () => {
    expect(positions([...receiving(), serve('A'), correction(5, 3), timeout('A')])).toEqual(START);
    // Ya saca: el punto siguiente tampoco.
    expect(positions([...receiving(), serve('A'), point('A')])).toEqual(START);
  });

  it('lleva los dos equipos, cada uno con la suya', () => {
    const events = [...receiving(), lineup('B', { positions: [1, 2, 3, 4, 5, 6], libero: null, liberoFor: [] })];
    expect(positions([...events, ...points('AB')])).toEqual(ROTATED);
    expect(positions([...events, ...points('AB')], 'B')).toEqual([2, 3, 4, 5, 6, 1]);
  });

  it('el fallo de saque es un punto como los demás', () => {
    const state = set(...receiving(), serviceError('A'));
    expect(state).toMatchObject({ score: s(1, 0), serving: 'A', lineups: { A: { positions: ROTATED } } });
  });

  it('si quien anota ya sacaba, el punto vale y la marca se ignora', () => {
    const events = [setStart({ serving: 'A' }), lineup('A'), serviceError('A')];
    expect(issues(events)).toEqual(['', '', '']);
    expect(set(...events)).toEqual(set(...events.slice(0, 2), point('A')));
  });

  it('sin dorsales, el estado es el de siempre', () => {
    expect(set(setStart(), ...points('ABA'))).not.toHaveProperty('lineups');
  });

  it('cada set empieza sin dorsales', () => {
    const quick = { targetPoints: 1, minLead: 1 };
    const events = [setStart(quick), lineup('A'), point('A'), setEnd(), setStart({ setNumber: 2 })];
    expect(set(...events)).not.toHaveProperty('lineups');
  });
});

describe('dorsales y cambios', () => {
  it('unos dorsales nuevos sustituyen a los anteriores y cuentan desde ahí', () => {
    const corrected = lineup('A', { positions: ROTATED });
    expect(positions([...receiving(), ...points('B'), corrected])).toEqual(ROTATED);
    expect(set(...receiving(), ...points('B'), corrected)).toMatchObject({ score: s(0, 1), serving: 'B' });
  });

  it('el cambio ocupa su posición y sigue rotando', () => {
    expect(positions([...receiving(), substitution('A', 7, 5), point('A')])).toEqual([5, 12, 10, 9, 3, 14]);
  });

  it('señala sin efecto unos dorsales no válidos', () => {
    const events = [...receiving(), lineup('A', { positions: [7, 7, 12, 10, 9, 3] })];
    expect(replay(logOf(events)).at(-1)!.issues).toEqual([
      { code: 'invalid_lineup', message: 'El 7 está repetido. Los dorsales no tienen efecto.' },
    ]);
    expect(positions(events)).toEqual(START);
  });

  it('señala sin efecto un cambio sin dorsales, de quien no está o por quien ya está', () => {
    const wrong = [substitution('B', 7, 5), substitution('A', 5, 8), substitution('A', 7, 9), substitution('A', 7, 1)];
    const events = [...receiving(), ...wrong];
    expect(issues(events)).toEqual(['', '', ...Array<string>(4).fill('invalid_substitution')]);
    expect(replay(logOf(events))[2]!.issues[0]!.message).toBe(
      'No se han puesto los dorsales del equipo en este set. El cambio no tiene efecto.',
    );
    expect(set(...events)).toEqual(set(...receiving()));
  });

  it('sin set en juego no tienen efecto', () => {
    expect(issues([lineup('A'), substitution('A', 7, 5)])).toEqual(['no_set', 'no_set']);
    const quick = { targetPoints: 1, minLead: 1 };
    expect(issues([setStart(quick), point('A'), setEnd(), lineup('A')]).at(-1)).toBe('set_finished');
  });
});

describe('cambiar el registro recalcula la rotación', () => {
  it('eliminar un punto intermedio', () => {
    const events = [...receiving(), ...points('ABA')];
    expect(positions(events)).toEqual([12, 10, 9, 3, 14, 7]);
    // Sin el del visitante, el segundo del local ya lo gana con el saque.
    const left = removeEvents(logOf(events), [events[3]!.id]);
    expect(positions([...left])).toEqual(ROTATED);
  });

  it('eliminar el cambio deja incoherente el que dependía de él', () => {
    const events = [...receiving(), substitution('A', 7, 5), substitution('A', 5, 8)];
    expect(issues(events)).toEqual(['', '', '', '']);
    const left = removeEvents(logOf(events), [events[2]!.id]);
    expect(issues([...left])).toEqual(['', '', 'invalid_substitution']);
  });

  it('deshacer y rehacer en directo', () => {
    const created = createLiveMatch({
      teams: { A: { name: '', color: '#1d4ed8' }, B: { name: '', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'B',
    });
    const match: LiveMatch = { ...created, events: [...created.events, { ...lineup('A'), videoTimeMs: null }] };
    const now = (value: LiveMatch) =>
      currentState({ ...logOf(value.events), rules: value.rules }).set!.lineups?.A;
    const scored = scorePoint(match, 'A');
    expect(now(scored)?.positions).toEqual(ROTATED);
    const undone = undoLast(scored);
    expect(now(undone)).toEqual(LINEUP);
    expect(now(redoLast(undone))?.positions).toEqual(ROTATED);
    expect(now(undoLast(undone))).toBeUndefined();
  });
});
