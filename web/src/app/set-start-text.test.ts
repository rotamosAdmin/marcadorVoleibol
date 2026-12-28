import { describe, expect, it } from 'vitest';
import { createProject } from '../domain/create-project';
import { appendEvent, createEvent } from '../domain/event-list';
import { currentState } from '../domain/match-state';
import type { InitialState, Project } from '../domain/project';
import { proposeSet } from '../domain/volleyball-rules';
import { checkSets, EMPTY_FIELDS, scoreKey } from '../components/sets-check';
import {
  beforeFirstSet,
  formatBlocked,
  headStartMismatch,
  startOptions,
  startsAtBeginning,
} from './set-start-text';

const withInitial = (initialState: Partial<InitialState>): Project => {
  const project = createProject({ name: 'Final' });
  return {
    ...project,
    initialState: { ...project.initialState, ...initialState },
  };
};

/** La propuesta de la tarjeta, como en «Marcador». */
const proposal = (project: Project) => proposeSet(project, currentState(project).nextSet!);

const started = (project: Project): Project => {
  const payload = proposal(project);
  return {
    ...project,
    events: appendEvent(project, createEvent({ type: 'set_start', videoTimeMs: 0, payload })),
  };
};

describe('opciones de inicio de set', () => {
  it('desde cero: solo «desde 0-0», y antes del primer set el estado inicial', () => {
    const project = withInitial({});
    expect(startOptions(proposal(project), beforeFirstSet(project))).toEqual({
      title: 'Set 1',
      zero: 'Empezar el set 1 desde 0-0',
      headStart: null,
      toggle: 'El vídeo no comienza con el principio del partido',
    });
  });

  it('vídeo empezado: con 13-10 indicado, también y destacado desde 13-10', () => {
    const project = withInitial({ score: { A: 13, B: 10 } });
    const options = startOptions(proposal(project), true);
    expect(options.zero).toBe('Empezar el set 1 desde 0-0');
    expect(options.headStart).toBe('Empezar el set 1 desde 13-10');
  });

  it('sets siguientes: «Modificar los puntos de partida»', () => {
    const project = started(withInitial({}));
    expect(beforeFirstSet(project)).toBe(false);
    expect(startOptions(proposeSet(project, 2), beforeFirstSet(project)).toggle).toBe(
      'Modificar los puntos de partida',
    );
  });
});

describe('vídeo empezado a mitad del partido', () => {
  it('se despliega al entrar si no empieza en el set 1, 0-0 y sin tiempos muertos', () => {
    expect(startsAtBeginning(withInitial({}).initialState)).toBe(true);
    expect(
      startsAtBeginning(
        withInitial({
          setNumber: 2,
          previousSets: { kind: 'won', won: { A: 1, B: 0 } },
        }).initialState,
      ),
    ).toBe(false);
    expect(startsAtBeginning(withInitial({ timeouts: { A: 1, B: 0 } }).initialState)).toBe(false);
  });

  it('empezar en el set 3 con 25-20 y 18-25 y 4-6 propone el set 3 y 1-1 en sets', () => {
    const project = withInitial({
      setNumber: 3,
      previousSets: {
        kind: 'results',
        results: [
          { A: 25, B: 20 },
          { A: 18, B: 25 },
        ],
      },
      score: { A: 4, B: 6 },
    });
    expect(checkSets(project).start.messages).toEqual([]);
    expect(startOptions(proposal(project), true).headStart).toBe('Empezar el set 3 desde 4-6');
    expect(currentState(project).setsWon).toEqual({ A: 1, B: 1 });
  });

  it('dato no válido: el set 2 vacío avisa y marca sus campos', () => {
    const project = withInitial({
      setNumber: 3,
      previousSets: {
        kind: 'results',
        results: [
          { A: 25, B: 20 },
          { A: NaN, B: NaN },
        ],
      },
    });
    expect(checkSets(project).start).toEqual({
      messages: [EMPTY_FIELDS],
      fields: [scoreKey('results.1', 'A'), scoreKey('results.1', 'B')],
    });
    expect(EMPTY_FIELDS).toBe('Completa con números todos los campos.');
  });
});

describe('coherencia con el estado inicial', () => {
  it('distinto de lo indicado: avisa sin mencionar «Sets»', () => {
    const message = headStartMismatch(1, { A: 0, B: 0 }, { A: 13, B: 10 });
    expect(message).toBe(
      'Vas a empezar el set 1 desde 0-0, pero en el estado inicial está indicado que el vídeo ' +
        'empieza con 13-10. El estado inicial pasará a indicar 0-0.',
    );
  });
});

describe('formato incompatible con el estado inicial', () => {
  it('sin sets empezados, dice dónde ajustarlo', () => {
    expect(formatBlocked('al mejor de 3', 'Motivo.', false)).toBe(
      'No se puede cambiar a al mejor de 3. Motivo. Ajústalo antes en Marcador, en «El vídeo no ' +
        'comienza con el principio del partido».',
    );
  });

  it('con sets empezados, solo el motivo', () => {
    expect(formatBlocked('amistoso', 'Motivo.', true)).toBe('No se puede cambiar a amistoso. Motivo.');
  });
});
