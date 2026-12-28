// Estado del partido a partir de la configuración inicial y los eventos (D6). Función pura.
import { substitute, substitutionProblem, validateLineup } from './court-rotation';
import type { MatchEvent, MatchFormat, PreviousSets, Project, Score, TeamId } from './project';
import {
  addPoint,
  addSetResult,
  addTimeout,
  canCloseSet,
  changeServe,
  closedSetWinner,
  hasTimeoutsLeft,
  isFriendly,
  isValidScore,
  leader,
  matchFinished,
  matchWinner,
  previousSetResults,
  previousSetsPlayed,
  previousSetsWon,
  setLineup,
  setWinner,
  startSet,
  validateSetStart,
  type SetResult,
  type SetState,
} from './volleyball-rules';

/** Lo que determina el marcador. */
export type MatchLog = Pick<Project, 'rules' | 'initialState' | 'events'>;

export interface MatchState {
  /** El set en juego o, si ha terminado, el último; `null` si no ha empezado ninguno. */
  readonly set: SetState | null;
  /** Un `set_end` ha cerrado el set: ya no se puede corregir su marcador. */
  readonly closed: boolean;
  /** Se pueden sumar puntos. */
  readonly inPlay: boolean;
  /** Del set actual; en un amistoso cerrado, quien iba por delante (D2). */
  readonly setWinner: TeamId | null;
  /** Cómo ha terminado el set actual; `null` si sigue en juego. Sin ganador, un amistoso empatado. */
  readonly setResult: SetResult | null;
  /** Sets ganados antes del set actual. */
  readonly setsWonBefore: Score;
  /** Sets terminados antes del actual, en orden; sin los que solo se sabe quién ganó. */
  readonly resultsBefore: readonly SetResult[];
  /** Sets terminados antes del actual, también los empatados de un amistoso. */
  readonly setsPlayedBefore: number;
  /** Incluye el set actual si está ganado. */
  readonly setsWon: Score;
  /**
   * Ya no se suman puntos ni empiezan sets: con los sets necesarios, con todos si se juegan todos o, en
   * un amistoso, con `match_end`.
   */
  readonly finished: boolean;
  /**
   * Quien tiene los sets necesarios. Si se juegan todos, puede haberlo sin que el partido haya terminado
   * (`finished`). `null` si un amistoso no ha terminado o acaba en empate (D4).
   */
  readonly matchWinner: TeamId | null;
  /** El set que toca empezar: el siguiente al último terminado; `null` con el partido terminado. */
  readonly nextSet: number | null;
}

type RuleIssueCode =
  | 'no_set'
  | 'set_finished'
  | 'no_timeouts_left'
  | 'set_end_without_winner'
  | 'set_end_empty'
  | 'match_end_not_friendly'
  | 'match_end_in_set'
  | 'invalid_correction'
  | 'invalid_lineup'
  | 'invalid_substitution'
  | 'invalid_set_start'
  | 'previous_set_unfinished'
  | 'unexpected_set_number'
  | 'match_finished';

export interface RuleIssue {
  readonly code: RuleIssueCode;
  readonly message: string;
}

/** Un evento y el estado en que deja el partido. */
export interface MatchStep {
  readonly event: MatchEvent;
  readonly state: MatchState;
  /** Incoherencias con las reglas. */
  readonly issues: readonly RuleIssue[];
}

/** Estado antes del primer evento. */
export function initialMatchState({ rules, initialState }: MatchLog): MatchState {
  const { previousSets } = initialState;
  const before = {
    setsWonBefore: previousSetsWon(previousSets, rules),
    resultsBefore: previousSetResults(previousSets, rules),
    setsPlayedBefore: previousSetsPlayed(previousSets, rules, initialState.setNumber),
  };
  return buildState(rules, before, null, false);
}

/** Un paso por evento, en el orden de la lista. */
export function replay(log: MatchLog): MatchStep[] {
  let state = initialMatchState(log);
  return log.events.map((event) => {
    const step = applyEvent(log, state, event);
    state = step.state;
    return step;
  });
}

export function currentState(log: MatchLog): MatchState {
  return replay(log).at(-1)?.state ?? initialMatchState(log);
}

function applyEvent(log: MatchLog, state: MatchState, event: MatchEvent): MatchStep {
  const { rules } = log;
  const { bestOf } = rules;
  const next = (set: SetState, closed = false): MatchStep => ({
    event,
    state: buildState(rules, state, set, closed),
    issues: [],
  });
  const ignored = (code: RuleIssueCode, message: string): MatchStep => ({
    event,
    state,
    issues: [{ code, message }],
  });

  if (event.type === 'set_start') return applySetStart(log, state, event);
  if (event.type === 'match_end') {
    if (!isFriendly(bestOf)) {
      return ignored(
        'match_end_not_friendly',
        'Este formato termina solo, con su último set; el fin del partido no tiene efecto.',
      );
    }
    if (state.finished) return ignored('match_finished', 'El partido ya ha terminado; el evento no tiene efecto.');
    if (!state.closed) {
      return ignored('match_end_in_set', 'El partido solo puede terminar entre dos sets; no tiene efecto.');
    }
    return { event, state: buildState(rules, state, state.set, true, true), issues: [] };
  }

  const { set } = state;
  if (!set) return ignored('no_set', 'No hay ningún set empezado; el evento no tiene efecto.');
  const finished = () =>
    ignored('set_finished', 'El set ya ha terminado; el evento no tiene efecto.');
  if (state.closed) return finished();

  switch (event.type) {
    case 'point':
      return state.inPlay ? next(addPoint(set, event.team)) : finished();
    case 'timeout':
      if (!state.inPlay) return finished();
      return hasTimeoutsLeft(set, event.team)
        ? next(addTimeout(set, event.team))
        : ignored(
            'no_timeouts_left',
            'Al equipo no le quedan tiempos muertos en este set; no tiene efecto.',
          );
    case 'serve_change':
      return state.inPlay ? next(changeServe(set, event.team)) : finished();
    case 'score_correction':
      return isValidScore(event.payload.score)
        ? next({ ...set, score: event.payload.score })
        : ignored('invalid_correction', 'El marcador corregido no es válido; no tiene efecto.');
    case 'lineup': {
      const [problem] = validateLineup(event.payload);
      return problem
        ? ignored('invalid_lineup', `${problem} Los dorsales no tienen efecto.`)
        : next(setLineup(set, event.team, event.payload));
    }
    case 'substitution': {
      const lineup = set.lineups?.[event.team];
      const problem = lineup
        ? substitutionProblem(lineup, event.payload)
        : 'No se han puesto los dorsales del equipo en este set.';
      return !lineup || problem
        ? ignored('invalid_substitution', `${problem} El cambio no tiene efecto.`)
        : next(setLineup(set, event.team, substitute(lineup, event.payload)));
    }
    case 'set_end':
      if (canCloseSet(set.score, set.rules, bestOf)) return next(set, true);
      return isFriendly(bestOf)
        ? ignored('set_end_empty', 'No se ha anotado ningún punto en el set; su final no tiene efecto.')
        : ignored('set_end_without_winner', 'El set no está ganado; su final no tiene efecto.');
  }
}

function applySetStart(
  { rules }: MatchLog,
  state: MatchState,
  event: Extract<MatchEvent, { type: 'set_start' }>,
): MatchStep {
  if (state.finished) {
    return {
      event,
      state: { ...state, closed: true, inPlay: false },
      issues: [{ code: 'match_finished', message: 'El partido ya ha terminado; el set no empieza.' }],
    };
  }

  // Empieza aunque el anterior no haya terminado: si no, sus puntos se sumarían a aquel.
  const start = event.payload;
  const expected = state.nextSet;
  const issues: RuleIssue[] = validateSetStart(start).map((message) => ({
    code: 'invalid_set_start',
    message,
  }));
  if (state.inPlay) {
    issues.push({
      code: 'previous_set_unfinished',
      message: 'El set anterior no está ganado y no cuenta para ningún equipo.',
    });
  } else if (start.setNumber !== expected) {
    issues.push({
      code: 'unexpected_set_number',
      message: `Es el set ${start.setNumber}, pero por los sets ganados debería ser el ${expected}.`,
    });
  }
  const { setResult, setsWon, resultsBefore, setsPlayedBefore } = state;
  const before = {
    setsWonBefore: setsWon,
    resultsBefore: setResult ? [...resultsBefore, setResult] : resultsBefore,
    setsPlayedBefore: setsPlayedBefore + (setResult ? 1 : 0),
  };
  return { event, state: buildState(rules, before, startSet(start), false), issues };
}

/**
 * Por qué no se puede activar o quitar «Jugar todos los sets» en este punto del partido (T3), o `null`
 * si se puede. `bestOf`, el formato que tendrá, por si cambia a la vez. Un set ganado sin cerrar aún no
 * ha terminado el partido: se puede activar.
 */
export function playAllSetsProblem(
  { setsWon, closed, finished }: Pick<MatchState, 'setsWon' | 'closed' | 'finished'>,
  { bestOf }: MatchFormat,
  enabled: boolean,
): string | null {
  if (isFriendly(bestOf)) return enabled ? 'En un amistoso no hay un número de sets que jugar.' : null;
  if (matchWinner(setsWon, { bestOf }) === null) return null;
  if (!enabled) return 'El partido ya tiene ganador: no se puede dejar de jugar todos los sets.';
  return finished && closed
    ? 'El partido ya ha terminado: para jugar todos los sets, deshaz antes el final del último set.'
    : null;
}

/**
 * Por qué no se pueden cambiar así los sets anteriores con la anotación empezada (D4), o `null` si se
 * puede: con ellos el partido habría terminado antes de un set ya anotado. Se compara con lo que había,
 * para no bloquear por una incoherencia anterior; que el partido deje de estar terminado sí se admite.
 */
export function previousSetsProblem(log: MatchLog, previousSets: PreviousSets): string | null {
  const before = new Set(
    replay(log).flatMap(({ event, issues }) => (issues.some(({ code }) => code === 'match_finished') ? [event.id] : [])),
  );
  const corrected = { ...log, initialState: { ...log.initialState, previousSets } };
  let state = initialMatchState(corrected);
  for (const step of replay(corrected)) {
    if (step.issues.some(({ code }) => code === 'match_finished') && !before.has(step.event.id)) {
      const lastSet = state.set?.setNumber ?? log.initialState.setNumber - 1;
      return `Con esos sets el partido habría terminado en el set ${lastSet} y hay sets anotados después.`;
    }
    state = step.state;
  }
  return null;
}

type Before = Pick<MatchState, 'setsWonBefore' | 'resultsBefore' | 'setsPlayedBefore'>;

/** `ended`: un `match_end` ha terminado el amistoso. */
function buildState(
  format: MatchFormat,
  { setsWonBefore, resultsBefore, setsPlayedBefore }: Before,
  set: SetState | null,
  closed: boolean,
  ended = false,
): MatchState {
  const { bestOf } = format;
  const wonByRules = set && setWinner(set.score, set.rules);
  const winner = set && closed ? closedSetWinner(set.score, set.rules, bestOf) : wonByRules;
  const setResult = set && (closed || wonByRules) ? { score: set.score, winner } : null;
  const setsWon = addSetResult(setsWonBefore, winner);
  const finished = isFriendly(bestOf) ? ended : matchFinished(setsWon, format);
  return {
    set,
    closed,
    inPlay: set !== null && !closed && !wonByRules,
    setWinner: winner,
    setResult,
    setsWonBefore,
    resultsBefore,
    setsPlayedBefore,
    setsWon,
    finished,
    matchWinner: isFriendly(bestOf) ? (ended ? leader(setsWon) : null) : matchWinner(setsWon, format),
    nextSet: finished ? null : setsPlayedBefore + (setResult ? 1 : 0) + 1,
  };
}
