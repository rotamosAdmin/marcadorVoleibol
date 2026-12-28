// Reglas de voleibol: el único sitio donde existen. Solo `proposeSet` mira los eventos, para el saque.
import { rotateLineup } from './court-rotation';
import type {
  BestOf,
  InitialState,
  Lineup,
  MatchEvent,
  MatchFormat,
  MatchRules,
  OfficialBestOf,
  PreviousSets,
  Project,
  Score,
  SetRules,
  SetStartEvent,
  TeamId,
} from './project';

/** Tiempos muertos por equipo que se pueden permitir en un set, como mucho. */
export const MAX_TIMEOUTS = 5;

/** Set en que puede empezar un amistoso, como mucho (D5). */
export const MAX_FRIENDLY_SETS = 99;

/** Con qué empieza un set. */
export type SetStart = SetStartEvent['payload'];

/** Un set en un momento dado. El ganador se obtiene con `setWinner`. */
export interface SetState {
  readonly setNumber: number;
  readonly rules: SetRules;
  readonly score: Score;
  readonly serving: TeamId;
  /** Tiempos muertos pedidos. */
  readonly timeouts: Score;
  /** Dorsales en el campo de los equipos que los llevan; falta si no los lleva ninguno. */
  readonly lineups?: Lineups;
}

export type Lineups = { readonly [team in TeamId]?: Lineup };

/** Cómo quedó un set terminado. Sin ganador (`null`) solo en un amistoso cerrado en empate (D2). */
export interface SetResult {
  readonly score: Score;
  readonly winner: TeamId | null;
}

// --- Set ---

export function startSet(start: SetStart): SetState {
  const { setNumber, score, serving, timeouts, targetPoints, minLead, maxTimeouts } = start;
  return { setNumber, score, serving, timeouts, rules: { targetPoints, minLead, maxTimeouts } };
}

/** Quien ha alcanzado el objetivo con la diferencia mínima, o `null` si el set continúa. */
export function setWinner(score: Score, rules: SetRules): TeamId | null {
  const leader: TeamId = score.A > score.B ? 'A' : 'B';
  const reached = score[leader] >= rules.targetPoints;
  return reached && Math.abs(score.A - score.B) >= rules.minLead ? leader : null;
}

/** Suma un punto y da el saque a quien anota, que rota si no lo tenía. Un set ya ganado no cambia. */
export function addPoint(set: SetState, team: TeamId): SetState {
  if (setWinner(set.score, set.rules)) return set;
  const scored = { ...set, score: addOne(set.score, team), serving: team };
  const lineup = set.lineups?.[team];
  return lineup && set.serving !== team ? setLineup(scored, team, rotateLineup(lineup)) : scored;
}

/** Pone los dorsales de un equipo; los del otro no cambian. */
export function setLineup(set: SetState, team: TeamId, lineup: Lineup): SetState {
  return { ...set, lineups: { ...set.lineups, [team]: lineup } };
}

export function changeServe(set: SetState, serving: TeamId): SetState {
  return { ...set, serving };
}

export function hasTimeoutsLeft(set: SetState, team: TeamId): boolean {
  return set.timeouts[team] < set.rules.maxTimeouts;
}

/** Suma un tiempo muerto. Si al equipo no le quedan, el set no cambia. */
export function addTimeout(set: SetState, team: TeamId): SetState {
  return hasTimeoutsLeft(set, team) ? { ...set, timeouts: addOne(set.timeouts, team) } : set;
}

/** Quien va por delante; `null` con empate. */
export function leader(score: Score): TeamId | null {
  if (score.A === score.B) return null;
  return score.A > score.B ? 'A' : 'B';
}

// --- Partido ---

/** Sin número de sets fijo: termina cuando se indica (D1, D3). */
export function isFriendly(bestOf: BestOf): bestOf is 'friendly' {
  return bestOf === 'friendly';
}

/** El formato que representa el valor de un control (`'3'`, `'5'` o `'friendly'`). */
export function parseBestOf(value: string): BestOf {
  return value === 'friendly' ? 'friendly' : (Number(value) as 3 | 5);
}

/** Las reglas propuestas para el set `setNumber`; en un amistoso, la común. */
export function setRules(rules: MatchRules, setNumber: number): SetRules | undefined {
  return isFriendly(rules.bestOf) ? rules.sets[0] : rules.sets[setNumber - 1];
}

/** Cuántas reglas tiene el formato: una por set o, en un amistoso, una común. */
export function ruleCount(bestOf: BestOf): number {
  return isFriendly(bestOf) ? 1 : bestOf;
}

function setsToWin(bestOf: OfficialBestOf): number {
  return (bestOf + 1) / 2;
}

/**
 * Quien tiene los sets necesarios para ganar un partido al mejor de 3 o de 5, haya terminado o no
 * (`matchFinished`); `null` en un amistoso, que lo termina `match_end`.
 */
export function matchWinner(setsWon: Score, { bestOf }: MatchFormat): TeamId | null {
  if (isFriendly(bestOf)) return null;
  if (setsWon.A >= setsToWin(bestOf)) return 'A';
  if (setsWon.B >= setsToWin(bestOf)) return 'B';
  return null;
}

/**
 * Un partido al mejor de 3 o de 5 ha terminado (T2): hay ganador o, si se juegan todos los sets, se han
 * ganado todos. Siempre `false` en un amistoso, que lo termina `match_end`.
 */
export function matchFinished(setsWon: Score, format: MatchFormat): boolean {
  if (isFriendly(format.bestOf)) return false;
  if (format.playAllSets) return setsWon.A + setsWon.B >= format.bestOf;
  return matchWinner(setsWon, format) !== null;
}

/** Sets sin ganar, contando el que está en juego, si se juegan todos; si no, 0: no se sabe cuántos quedan. */
export function setsRemaining(setsWon: Score, { bestOf, playAllSets }: MatchFormat): number {
  if (isFriendly(bestOf) || !playAllSets) return 0;
  return Math.max(0, bestOf - setsWon.A - setsWon.B);
}

/** El set se puede cerrar: ganado o, en un amistoso, con algún punto anotado (D2). */
export function canCloseSet(score: Score, rules: SetRules, bestOf: BestOf): boolean {
  if (setWinner(score, rules)) return true;
  return isFriendly(bestOf) && score.A + score.B > 0;
}

/**
 * Quien gana un set al cerrarlo: el que lo ha ganado o, en un amistoso, el que va por delante;
 * `null` si el amistoso está empatado o, en otro formato, si nadie lo ha ganado.
 */
export function closedSetWinner(score: Score, rules: SetRules, bestOf: BestOf): TeamId | null {
  return setWinner(score, rules) ?? (isFriendly(bestOf) ? leader(score) : null);
}

/** Suma un set a quien lo ha ganado; si nadie lo ha ganado, no cambia. */
export function addSetResult(setsWon: Score, winner: TeamId | null): Score {
  return winner ? addOne(setsWon, winner) : setsWon;
}

// --- Estado inicial ---

/** Sets ganados antes de este proyecto. */
export function previousSetsWon(previous: PreviousSets, rules: MatchRules): Score {
  if (previous.kind === 'won') return previous.won;
  return previousSetResults(previous, rules).reduce<Score>(
    (setsWon, { winner }) => addSetResult(setsWon, winner),
    { A: 0, B: 0 },
  );
}

/**
 * Resultados de los sets anteriores a este proyecto; ninguno si solo se sabe quién los ganó. En un
 * amistoso, con empates; en otro formato, sin los que nadie ha ganado.
 */
export function previousSetResults(previous: PreviousSets, rules: MatchRules): SetResult[] {
  if (previous.kind === 'won') return [];
  return previous.results.flatMap((score, index) => {
    const rulesOfSet = setRules(rules, index + 1);
    if (!rulesOfSet) return [];
    const winner = closedSetWinner(score, rulesOfSet, rules.bestOf);
    return winner || isFriendly(rules.bestOf) ? [{ score, winner }] : [];
  });
}

/** Sets jugados antes de este proyecto, también los empatados de un amistoso. */
export function previousSetsPlayed(previous: PreviousSets, rules: MatchRules, setNumber: number): number {
  if (isFriendly(rules.bestOf)) return setNumber - 1;
  const won = previousSetsWon(previous, rules);
  return won.A + won.B;
}

/** Anota los resultados de los sets anteriores; el proyecto empieza en el siguiente. */
export function withPreviousResults(
  initial: InitialState,
  results: readonly Score[],
): InitialState {
  return {
    ...initial,
    setNumber: results.length + 1,
    previousSets: { kind: 'results', results },
  };
}

function lastSetStart(events: readonly MatchEvent[] = []): SetStart | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    if (event.type === 'set_start') return event.payload;
  }
  return null;
}

/**
 * Lo que se propone al empezar un set; se puede modificar antes de confirmarlo.
 * Saca el equipo contrario al que sacó al empezar el último set registrado en `events`;
 * sin ninguno (o sin eventos), el del estado inicial.
 */
export function proposeSet(
  { rules, initialState, events }: Pick<Project, 'rules' | 'initialState'> & { events?: readonly MatchEvent[] },
  setNumber: number,
): SetStart {
  const rulesOfSet = setRules(rules, setNumber);
  if (!rulesOfSet) throw new RangeError(`El partido no tiene set ${setNumber}.`);
  const isFirst = setNumber === initialState.setNumber;
  const previous = lastSetStart(events);
  const serving = previous ? (previous.serving === 'A' ? 'B' : 'A') : initialState.serving;
  return {
    ...rulesOfSet,
    setNumber,
    score: isFirst ? initialState.score : { A: 0, B: 0 },
    serving,
    timeouts: isFirst ? initialState.timeouts : { A: 0, B: 0 },
  };
}

// --- Validación: devuelven los motivos del rechazo; lista vacía si todo es válido ---

export function validateSetRules(rules: SetRules): string[] {
  const errors: string[] = [];
  if (!isPositiveInteger(rules.targetPoints)) {
    errors.push('El objetivo de puntos debe ser un número entero mayor o igual que 1.');
  }
  if (!isPositiveInteger(rules.minLead)) {
    errors.push('La diferencia mínima debe ser un número entero mayor o igual que 1.');
  }
  const { maxTimeouts } = rules;
  if (!Number.isInteger(maxTimeouts) || maxTimeouts < 0 || maxTimeouts > MAX_TIMEOUTS) {
    errors.push(`El máximo de tiempos muertos debe ser un número entero entre 0 y ${MAX_TIMEOUTS}.`);
  }
  return errors;
}

export function validateSetStart(start: SetStart): string[] {
  const errors = validateSetRules(start);
  if (!isValidScore(start.score)) {
    errors.push('El marcador inicial debe tener números enteros mayores o iguales que 0.');
  }
  const { timeouts, maxTimeouts } = start;
  if (!isValidScore(timeouts)) {
    errors.push('Los tiempos muertos ya pedidos deben ser números enteros mayores o iguales que 0.');
  } else if (Math.max(timeouts.A, timeouts.B) > maxTimeouts) {
    errors.push(`Los tiempos muertos ya pedidos no pueden superar el máximo del set (${maxTimeouts}).`);
  }
  if (errors.length === 0 && setWinner(start.score, start)) {
    errors.push(
      `Con un marcador inicial de ${start.score.A}-${start.score.B} el set ya estaría terminado.`,
    );
  }
  return errors;
}

/** Comprueba las reglas de todos los sets y que el estado inicial sea posible con ellas. */
export function validateInitialState(rules: MatchRules, initial: InitialState): string[] {
  const { bestOf } = rules;
  const { setNumber } = initial;
  const friendly = isFriendly(bestOf);

  if (rules.sets.length !== ruleCount(bestOf)) {
    return [friendly ? 'Debe indicarse la regla común de los sets.' : `Deben indicarse las reglas de los ${bestOf} sets.`];
  }
  const ruleErrors = rules.sets.flatMap((rulesOfSet, index) =>
    validateSetRules(rulesOfSet).map((error) => (friendly ? error : `Set ${index + 1}: ${error}`)),
  );
  if (ruleErrors.length > 0) return ruleErrors;

  const lastSet = friendly ? MAX_FRIENDLY_SETS : bestOf;
  if (!isPositiveInteger(setNumber) || setNumber > lastSet) {
    return [`El número de set debe estar entre 1 y ${lastSet}.`];
  }
  return [
    ...validatePreviousSets(rules, initial),
    ...validateSetStart(proposeSet({ rules, initialState: initial }, setNumber)),
  ];
}

function validatePreviousSets(
  rules: MatchRules,
  { setNumber, previousSets }: InitialState,
): string[] {
  const friendly = isFriendly(rules.bestOf);
  if (previousSets.kind === 'won') {
    if (!isValidScore(previousSets.won)) {
      return ['Los sets ganados deben ser números enteros mayores o iguales que 0.'];
    }
  } else {
    const errors = previousSets.results.flatMap((score, index) => {
      const rulesOfSet = setRules(rules, index + 1);
      // Los sets de más los detecta la suma de abajo.
      if (!rulesOfSet || (isValidScore(score) && canCloseSet(score, rulesOfSet, rules.bestOf))) return [];
      return [`El resultado del set ${index + 1} (${score.A}-${score.B}) no es el de un set terminado.`];
    });
    if (errors.length > 0) return errors;
  }

  const won = previousSetsWon(previousSets, rules);
  if (friendly) {
    // La diferencia con los sets jugados son sets empatados.
    const played = previousSets.kind === 'results' ? previousSets.results.length : won.A + won.B;
    const fits = previousSets.kind === 'results' ? played === setNumber - 1 : played <= setNumber - 1;
    if (fits) return [];
    return previousSets.kind === 'results'
      ? [`Para empezar en el set ${setNumber}, los sets anteriores deben sumar ${setNumber - 1}, no ${played}.`]
      : [`Para empezar en el set ${setNumber}, los sets ganados no pueden sumar más de ${setNumber - 1}.`];
  }
  const played =
    previousSets.kind === 'results' ? previousSets.results.length : won.A + won.B;
  if (played !== setNumber - 1) {
    return [
      `Para empezar en el set ${setNumber}, los sets anteriores deben sumar ${setNumber - 1}, no ${played}.`,
    ];
  }
  if (matchFinished(won, rules)) {
    return [
      `Con ${won.A}-${won.B} en sets, un partido al mejor de ${rules.bestOf} ya estaría terminado.`,
    ];
  }
  return [];
}

function addOne(score: Score, team: TeamId): Score {
  return { ...score, [team]: score[team] + 1 };
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

export function isValidScore(score: Score): boolean {
  return [score.A, score.B].every((value) => Number.isInteger(value) && value >= 0);
}
