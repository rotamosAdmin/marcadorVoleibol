// Partido que se anota en directo desde el móvil (L2): un registro de eventos, no un proyecto.
// El marcador se calcula con las mismas reglas que el proyecto. Funciones puras: cada cambio
// devuelve un registro nuevo con la revisión siguiente, o el mismo si no tiene efecto.
import { defaultSetRules, withBestOf, withPlayAllSets } from './create-project';
import { createEvent, type NewEvent } from './event-list';
import { newEditKey, type CloudMatchRecord } from './live-cloud';
import {
  currentState,
  playAllSetsProblem,
  previousSetsProblem,
  replay,
  type MatchLog,
  type MatchState,
} from './match-state';
import type {
  BestOf,
  Color,
  InitialState,
  MatchEvent,
  MatchRules,
  PerTeam,
  Score,
  TeamId,
  Timestamp,
} from './project';
import {
  canCloseSet as canCloseScore,
  hasTimeoutsLeft,
  isFriendly,
  matchFinished,
  proposeSet,
  ruleCount,
  setRules,
  validateInitialState,
  validateSetRules,
  type SetResult,
} from './volleyball-rules';

export interface LiveTeam {
  readonly name: string;
  readonly color: Color;
}

/** Duración de las cuentas atrás, en milisegundos (P1). */
export interface LivePauses {
  readonly timeoutMs: number;
  readonly setBreakMs: number;
}

export interface LiveMatch {
  readonly id: string;
  readonly createdAt: Timestamp;
  /** Hora del último cambio. */
  readonly updatedAt: Timestamp;
  readonly teams: PerTeam<LiveTeam>;
  /** Igual que `rules.bestOf`; se mantiene para quien aún lea el partido sin `rules` (D1). */
  readonly bestOf: BestOf;
  /** Reglas de cada set; al empezar un set prevalece su `set_start`. */
  readonly rules: MatchRules;
  /** Duración de las pausas; si falta, las de por defecto. Solo se guarda si se cambia alguna (P1). */
  readonly pauses?: LivePauses;
  /** Quién saca al empezar a anotar. */
  readonly firstServe: TeamId;
  /**
   * Punto de partida de un partido ya comenzado; falta si empieza en el set 1 a 0-0. El primer
   * `set_start` y `firstServe` lo repiten: los tres se escriben a la vez (`startingPoint`).
   */
  readonly initialState?: InitialState;
  /** Con `videoTimeMs: null` y la hora real del toque en `recordedAt`. */
  readonly events: readonly MatchEvent[];
  /** Sube con cada cambio; el servidor solo acepta revisiones mayores que la suya (L3). */
  readonly revision: number;
  /** Lo último que ha confirmado la nube; `null` si no se ha enviado nada. */
  readonly sent: SentState | null;
  /** Credenciales y control en la nube; solo le importan a este dispositivo. */
  readonly cloud: CloudLink;
  /**
   * Lo deshecho que se puede rehacer, del más antiguo al último deshecho; cada elemento, lo que
   * quitó un «Deshacer» (uno o dos eventos). Solo en este dispositivo (D3).
   */
  readonly redo: readonly (readonly MatchEvent[])[];
  /** Zonas de los equipos intercambiadas en la pantalla de este dispositivo (D4). */
  readonly swapped: boolean;
  /**
   * De qué equipo se lleva la rotación; si falta, de ninguno. Solo en este dispositivo: no se envía ni
   * sube la revisión (D4 de `rotaciones-en-directo`).
   */
  readonly rotation?: { readonly team: TeamId };
}

export interface CloudLink {
  /** Secreto del enlace de edición (L4). Sale del dispositivo solo en el enlace y en la cabecera. */
  readonly editKey: string;
  /** Código de lectura; `null` hasta que la nube ha creado el partido. */
  readonly code: string | null;
  /** Otro dispositivo ha tomado el control: desde aquí ya no se anota. `null` si se anota aquí. */
  readonly lost: LostControl | null;
  /**
   * Cuándo respondió la nube que ya no tiene el partido (caducado o borrado): pasa al «Histórico» y
   * no se vuelve a preguntar por él ni se le envía nada. Opcional: los guardados antes no lo traen.
   */
  readonly gone?: Timestamp;
}

interface LostControl {
  /** Eventos registrados o deshechos aquí que no llegaron a la nube y se han descartado. */
  readonly discarded: number;
}

interface SentState {
  readonly revision: number;
  readonly eventIds: readonly string[];
}

export interface NewLiveMatch {
  readonly teams: PerTeam<LiveTeam>;
  readonly bestOf: BestOf;
  /** «Jugar todos los sets»; sin efecto en un amistoso. */
  readonly playAllSets?: boolean;
  readonly firstServe: TeamId;
  /** Si el partido ya ha empezado, desde dónde se anota; entonces prevalece su saque. */
  readonly initialState?: InitialState;
  /** Equipo del que se lleva la rotación; si falta, de ninguno. */
  readonly rotation?: { readonly team: TeamId };
}

/** En qué punto está el partido. */
export type LivePhase =
  /** Se pueden sumar puntos. */
  | 'playing'
  /** Un equipo ha ganado el set: se ofrece cerrarlo. */
  | 'set_won'
  /** Set cerrado: falta elegir quién saca en el siguiente o, en un amistoso, terminar el partido. */
  | 'between_sets'
  /**
   * Con los sets necesarios, con todos si se juegan todos o, en un amistoso, cuando se indica; puede
   * acabar en empate (D4).
   */
  | 'finished';

export interface LiveView {
  readonly phase: LivePhase;
  readonly state: MatchState;
  /** Sets terminados, en orden, incluido el actual si está cerrado. */
  readonly results: readonly SetResult[];
  /**
   * Número del primer set de `results` (o del primero que entre, si aún no hay ninguno): mayor que 1
   * si el partido empezó ya comenzado y de los anteriores solo se sabe quién los ganó (D4).
   */
  readonly firstSet: number;
  /** Número del siguiente set, si se puede empezar. */
  readonly nextSet: number | null;
  /** Se puede cerrar el set en juego: ganado o, en un amistoso, con algún punto (D2). */
  readonly canCloseSet: boolean;
  /** Se puede terminar el partido: un amistoso entre sets (D3). */
  readonly canEndMatch: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** Nombres que se usan si se empieza sin escribirlos. */
export const DEFAULT_TEAM_NAMES: PerTeam<string> = { A: 'Local', B: 'Visitante' };

/**
 * Empieza en el set 1 a 0-0, o en el punto de partida indicado, con las reglas por defecto. Un nombre
 * vacío pasa a «Local» o «Visitante». Lanza un error si el punto de partida no se puede dar: hay que
 * comprobarlo antes con `validateInitialState`.
 */
export function createLiveMatch(input: NewLiveMatch, now = new Date()): LiveMatch {
  const timestamp = now.toISOString();
  const named = (id: TeamId): LiveTeam => {
    const team = input.teams[id];
    return { ...team, name: team.name.trim() || DEFAULT_TEAM_NAMES[id] };
  };
  const rules = withPlayAllSets(defaultLiveRules(input.bestOf), input.playAllSets === true);
  const initialState = input.initialState ?? matchStart(input.firstServe);
  const [reason] = validateInitialState(rules, initialState);
  if (reason) throw new Error(reason);
  const { fields, setStart } = startingPoint(rules, initialState);
  const match: LiveMatch = {
    id: crypto.randomUUID(),
    createdAt: timestamp,
    updatedAt: timestamp,
    teams: { A: named('A'), B: named('B') },
    bestOf: input.bestOf,
    rules,
    ...fields,
    events: [],
    revision: 0,
    sent: null,
    cloud: newCloudLink(),
    redo: [],
    swapped: false,
    ...(input.rotation && { rotation: { team: input.rotation.team } }),
  };
  return addEvent(match, { type: 'set_start', videoTimeMs: null, payload: setStart }, now);
}

/**
 * El partido preparado por un club, con lo elegido en el formulario (D4 de `integrar-con-rotamos`):
 * conserva el id, el secreto, el código y el identificador del primer evento, y sube la revisión para
 * que se envíe. Si `record` ya no es el recién creado (se empezó en otra pestaña de este dispositivo),
 * se sigue desde él, sin tener en cuenta el formulario: no se borra lo anotado.
 */
export function startPreparedMatch(
  id: string,
  editKey: string,
  record: CloudMatchRecord,
  input: NewLiveMatch,
  now = new Date(),
): LiveMatch {
  const prepared = fromCloudRecord(id, editKey, record);
  const chosen = createLiveMatch(input, now);
  if (prepared.revision > chosen.revision) return prepared;
  const [first] = prepared.events;
  return {
    ...chosen,
    id,
    events: chosen.events.map((event, index) => (index === 0 && first ? { ...event, id: first.id } : event)),
    revision: prepared.revision + 1,
    sent: prepared.sent,
    cloud: prepared.cloud,
  };
}

/** Reglas por defecto de un formato: las de los partidos guardados antes de poder cambiarlas. */
export function defaultLiveRules(bestOf: BestOf): MatchRules {
  return { bestOf, sets: defaultSetRules(bestOf) };
}

/** Lo que hace falta para calcular el marcador; `redo`, solo en el dispositivo que anota. */
export type ScoredMatch = Pick<LiveMatch, 'rules' | 'firstServe' | 'events'> &
  Partial<Pick<LiveMatch, 'redo' | 'pauses' | 'initialState'>>;

/** Reglas, estado inicial y eventos, para calcular el marcador con el dominio. */
export function liveLog(match: ScoredMatch): MatchLog {
  return {
    rules: match.rules,
    initialState: match.initialState ?? matchStart(match.firstServe),
    events: match.events,
  };
}

/** El principio del partido: set 1 a 0-0. */
export function matchStart(serving: TeamId): InitialState {
  return {
    setNumber: 1,
    previousSets: { kind: 'results', results: [] },
    score: { A: 0, B: 0 },
    serving,
    timeouts: { A: 0, B: 0 },
  };
}

/** El partido se empieza a anotar desde el principio: no hay punto de partida que guardar. */
export function isMatchStart({ setNumber, score, timeouts }: Omit<InitialState, 'previousSets' | 'serving'>): boolean {
  return setNumber === 1 && [score.A, score.B, timeouts.A, timeouts.B].every((value) => value === 0);
}

/** Lo que se guarda de un punto de partida: los campos del partido y con qué empieza el primer set. */
function startingPoint(rules: MatchRules, initialState: InitialState) {
  const fields: Pick<LiveMatch, 'firstServe' | 'initialState'> = {
    firstServe: initialState.serving,
    ...(!isMatchStart(initialState) && { initialState }),
  };
  return { fields, setStart: proposeSet({ rules, initialState }, initialState.setNumber) };
}

/**
 * Se ha anotado algo: ya no se puede cambiar el tanteo de partida (D3). Los dorsales y sus cambios no
 * cuentan.
 */
export function hasScoring({ events }: Pick<LiveMatch, 'events'>): boolean {
  return events.some(({ type }) => type !== 'set_start' && type !== 'lineup' && type !== 'substitution');
}

/**
 * Por qué no se puede cambiar así el punto de partida, o `null` si se puede: tiene que darse con las
 * reglas del partido y, con algo anotado, solo pueden cambiar los sets anteriores, sin que el partido
 * hubiera terminado antes de un set ya anotado (D3).
 */
export function initialStateProblem(match: LiveMatch, initialState: InitialState): string | null {
  const [reason] = validateInitialState(match.rules, initialState);
  if (reason) return reason;
  if (!hasScoring(match)) return null;
  const log = liveLog(match);
  if (!sameStart(log.initialState, initialState)) {
    return 'Con algo anotado, solo se pueden cambiar los sets anteriores.';
  }
  return previousSetsProblem(log, initialState.previousSets);
}

/**
 * Lo mismo si a la vez cambian las reglas. Con algo anotado, cada cambio tiene que valer tras el otro, en
 * el orden que se pueda: unas reglas admiten los sets corregidos, o al revés.
 */
export function startAndRulesProblem(match: LiveMatch, initialState: InitialState, rules: MatchRules): string | null {
  const [reason] = validateInitialState(rules, initialState);
  if (reason) return reason;
  if (!hasScoring(match)) return null;
  if (sameRules(match.rules, rules)) return initialStateProblem(match, initialState);
  if (validRules(match, rules)) {
    return initialStateProblem({ ...match, rules, events: withCurrentSetRules(match, rules) }, initialState);
  }
  const problem = initialStateProblem(match, initialState);
  if (problem) return problem;
  return validRules(withInitialState(match, initialState), rules)
    ? null
    : 'Con esos sets anteriores no se puede cambiar así el formato del partido.';
}

/**
 * Cambia el punto de partida; sin efecto si no se puede (`initialStateProblem`). El primer `set_start`
 * conserva su `id` y su hora, y lo anotado y los dorsales no cambian. Vacía lo que quedaba por
 * rehacer, que partía del anterior.
 */
export function changeInitialState(match: LiveMatch, initialState: InitialState, now = new Date()): LiveMatch {
  if (sameInitialState(liveLog(match).initialState, initialState)) return match;
  if (initialStateProblem(match, initialState)) return match;
  const next = withInitialState(match, initialState);
  return { ...changed(next, next.events, now), redo: [] };
}

/**
 * El partido con ese punto de partida, sin comprobarlo ni subir la revisión. Sin nada anotado se
 * reescribe también el primer `set_start`, con las reglas de su set.
 */
export function withInitialState(
  match: LiveMatch,
  initialState: InitialState,
  rules: MatchRules = match.rules,
): LiveMatch {
  const { fields, setStart } = startingPoint(rules, initialState);
  // Con algo anotado solo cambian los sets anteriores: el inicio del set queda como estaba.
  const events = hasScoring(match)
    ? match.events
    : match.events.map((event, index) =>
        index === 0 && event.type === 'set_start' ? { ...event, payload: setStart } : event,
      );
  const next = { ...match, events };
  delete (next as { initialState?: InitialState }).initialState;
  return { ...next, ...fields };
}

/** Mismo set, tanteo, saque y tiempos muertos, sin mirar los sets anteriores. */
export function sameStart(a: Omit<InitialState, 'previousSets'>, b: Omit<InitialState, 'previousSets'>): boolean {
  return (
    a.setNumber === b.setNumber &&
    a.serving === b.serving &&
    sameScore(a.score, b.score) &&
    sameScore(a.timeouts, b.timeouts)
  );
}

function sameInitialState(a: InitialState, b: InitialState): boolean {
  if (!sameStart(a, b)) return false;
  const [before, after] = [a.previousSets, b.previousSets];
  if (before.kind === 'won') return after.kind === 'won' && sameScore(before.won, after.won);
  return (
    after.kind === 'results' &&
    before.results.length === after.results.length &&
    before.results.every((score, index) => sameScore(score, after.results[index]!))
  );
}

function sameScore(a: Score, b: Score): boolean {
  return a.A === b.A && a.B === b.B;
}

export function viewLiveMatch(match: ScoredMatch): LiveView {
  const state = currentState(liveLog(match));
  const { set, closed, setResult, finished } = state;
  const { bestOf } = match.rules;
  const phase: LivePhase = state.inPlay
    ? 'playing'
    : !closed
      ? 'set_won'
      : finished
        ? 'finished'
        : 'between_sets';
  const current = closed && setResult ? [setResult] : [];
  const open = phase === 'playing' || phase === 'set_won';
  const results = [...state.resultsBefore, ...current];
  return {
    phase,
    state,
    results,
    firstSet: state.setsPlayedBefore + (closed ? 1 : 0) - results.length + 1,
    nextSet: phase === 'between_sets' ? state.nextSet : null,
    canCloseSet: open && set !== null && canCloseScore(set.score, set.rules, bestOf),
    canEndMatch: phase === 'between_sets' && isFriendly(bestOf),
    canUndo: match.events.length > 1,
    canRedo: (match.redo?.length ?? 0) > 0,
  };
}

/**
 * Suma un punto con la hora del toque; el saque pasa a quien anota. Entre sets, el primer punto
 * empieza además el set siguiente.
 */
export function scorePoint(match: LiveMatch, team: TeamId, now = new Date()): LiveMatch {
  if (viewLiveMatch(match).phase === 'between_sets') {
    return scorePoint(startNextSet(match, alternateServe(match), now), team, now);
  }
  if (viewLiveMatch(match).phase !== 'playing') return match;
  return addEvent(match, { type: 'point', team, videoTimeMs: null, payload: {} }, now);
}

/**
 * Fallo de saque de `team`: un punto para el rival, con la marca, en un solo paso (D1). Solo en juego
 * y si saca ese equipo.
 */
export function serviceFault(match: LiveMatch, team: TeamId, now = new Date()): LiveMatch {
  const { phase, state } = viewLiveMatch(match);
  if (phase !== 'playing' || state.set?.serving !== team) return match;
  const rival = team === 'A' ? 'B' : 'A';
  return addEvent(match, { type: 'point', team: rival, videoTimeMs: null, payload: { serviceError: true } }, now);
}

/** Corrige quién saca; los puntos siguientes parten de ahí. */
export function correctServe(match: LiveMatch, team: TeamId, now = new Date()): LiveMatch {
  const { phase, state } = viewLiveMatch(match);
  if (phase !== 'playing' || state.set?.serving === team) return match;
  return addEvent(match, { type: 'serve_change', team, videoTimeMs: null, payload: {} }, now);
}

/** El equipo ya ha pedido todos los del set: hay que avisar y pedir confirmación. */
export function timeoutNeedsConfirmation(match: LiveMatch, team: TeamId): boolean {
  const { set } = viewLiveMatch(match).state;
  return set !== null && !hasTimeoutsLeft(set, team);
}

/**
 * Registra un tiempo muerto. Si supera los permitidos, hay que haberlo confirmado antes
 * (`timeoutNeedsConfirmation`); queda registrado, pero no cuenta en el marcador.
 */
export function addTimeout(match: LiveMatch, team: TeamId, now = new Date()): LiveMatch {
  if (viewLiveMatch(match).phase !== 'playing') return match;
  return addEvent(match, { type: 'timeout', team, videoTimeMs: null, payload: {} }, now);
}

/**
 * Cierra el set ganado o, en un amistoso, el set en juego con cualquier marcador salvo 0-0: lo gana
 * quien va por delante, o nadie con empate (D2). Solo se llama tras confirmarlo.
 */
export function closeSet(match: LiveMatch, now = new Date()): LiveMatch {
  if (!viewLiveMatch(match).canCloseSet) return match;
  return addEvent(match, { type: 'set_end', videoTimeMs: null, payload: {} }, now);
}

/**
 * Termina un amistoso entre sets (D3); lo gana quien tenga más sets, o acaba en empate. Solo se llama
 * tras confirmarlo. «Deshacer» lo quita y vuelve al descanso.
 */
export function endMatch(match: LiveMatch, now = new Date()): LiveMatch {
  if (!viewLiveMatch(match).canEndMatch) return match;
  return addEvent(match, { type: 'match_end', videoTimeMs: null, payload: {} }, now);
}

/** Empieza el siguiente set con 0-0 y el saque elegido. */
export function startNextSet(match: LiveMatch, serving: TeamId, now = new Date()): LiveMatch {
  const { nextSet } = viewLiveMatch(match);
  if (nextSet === null) return match;
  return addEvent(match, setStartEvent(match, nextSet, serving), now);
}

/**
 * Quita el último evento y lo guarda para rehacerlo. El inicio del primer set no se deshace. El primer
 * punto o los dorsales con los que empezó un set (misma hora que su inicio) se llevan también ese
 * inicio: fue un solo toque.
 */
export function undoLast(match: LiveMatch, now = new Date()): LiveMatch {
  if (!viewLiveMatch(match).canUndo) return match;
  const { events } = match;
  const last = events.at(-1)!;
  const previous = events.at(-2)!;
  const startedSet =
    events.length > 2 &&
    (last.type === 'point' || last.type === 'lineup') &&
    previous.type === 'set_start' &&
    previous.recordedAt === last.recordedAt;
  const cut = startedSet ? -2 : -1;
  return {
    ...changed(match, events.slice(0, cut), now),
    redo: [...match.redo, events.slice(cut)],
  };
}

/** Devuelve lo último deshecho, con su `id` y su hora originales. */
export function redoLast(match: LiveMatch, now = new Date()): LiveMatch {
  const undone = match.redo.at(-1);
  if (!undone) return match;
  return { ...changed(match, [...match.events, ...undone], now), redo: match.redo.slice(0, -1) };
}

export function canRedo(match: LiveMatch): boolean {
  return match.redo.length > 0;
}

/** Cambia el nombre de un equipo; vacío, vuelve a «Local» o «Visitante». No toca lo deshecho. */
export function renameTeam(match: LiveMatch, team: TeamId, name: string, now = new Date()): LiveMatch {
  const named = name.trim() || DEFAULT_TEAM_NAMES[team];
  if (named === match.teams[team].name) return match;
  return withTeam(match, team, { ...match.teams[team], name: named }, now);
}

export function recolorTeam(match: LiveMatch, team: TeamId, color: Color, now = new Date()): LiveMatch {
  if (color === match.teams[team].color) return match;
  return withTeam(match, team, { ...match.teams[team], color }, now);
}

/** Intercambia las zonas en este dispositivo: no sube la revisión ni se envía. */
export function toggleSwap(match: LiveMatch): LiveMatch {
  return { ...match, swapped: !match.swapped };
}

/**
 * Se puede jugar al mejor de `bestOf` sin que el partido esté ya decidido: ningún equipo tiene aún
 * los sets que harían falta para ganarlo o, si se juegan todos, se han jugado menos. A un amistoso
 * siempre se puede pasar; de un amistoso a otro formato, solo si todo lo anotado sigue valiendo: sin
 * sets cortados ni empatados ni fin del partido.
 */
export function canChangeBestOf(
  match: LiveMatch,
  bestOf: BestOf,
  playAllSets = match.rules.playAllSets === true,
): boolean {
  if (isFriendly(bestOf)) return true;
  const { setsWon } = viewLiveMatch(match).state;
  if (matchFinished(setsWon, { bestOf, playAllSets })) return false;
  if (!isFriendly(match.rules.bestOf)) return true;
  const issues = (rules: MatchRules) =>
    replay(liveLog({ ...match, rules })).reduce((count, step) => count + step.issues.length, 0);
  return issues({ ...match.rules, bestOf, playAllSets }) === issues(match.rules);
}

/** Por qué no se puede activar o quitar «Jugar todos los sets» ahora (T3), o `null` si se puede. */
export function livePlayAllSetsProblem(match: LiveMatch, bestOf: BestOf, enabled: boolean): string | null {
  return playAllSetsProblem(viewLiveMatch(match).state, { bestOf }, enabled);
}

/**
 * Con las reglas nuevas, el set en curso ya estaría ganado antes de su último punto: los que siguen
 * dejarían de contar (D1). Hay que preguntar si se mantiene lo anotado o se corrige.
 */
export interface RulesOvershoot {
  /** Marcador anotado. */
  readonly played: Score;
  /** Marcador en que se habría ganado el set con las reglas nuevas. */
  readonly atRules: Score;
}

/** Qué hacer si las reglas nuevas ya están superadas: mantener lo anotado o corregirlo. */
export type OvershootChoice = 'keep' | 'correct';

/**
 * Por qué el punto de partida no se podría dar con esas reglas, o `null` si vale: por ejemplo, si con
 * ellas el set en que se empezó ya estaría ganado. Entonces `changeRules` no cambia nada.
 */
export function rulesStartProblem({ initialState }: LiveMatch, rules: MatchRules): string | null {
  return initialState ? (validateInitialState(rules, initialState)[0] ?? null) : null;
}

/** `null` si las reglas nuevas no dejan sin efecto ningún punto del set en curso. */
export function rulesOvershoot(match: LiveMatch, rules: MatchRules): RulesOvershoot | null {
  if (!validRules(match, rules)) return null;
  const { set } = viewLiveMatch(match).state;
  const after = viewLiveMatch({ ...match, rules, events: withCurrentSetRules(match, rules) }).state.set;
  // Solo si dejan puntos sin contar: al subir la meta puede volver a contar uno que no contaba.
  if (!set || !after || (after.score.A >= set.score.A && after.score.B >= set.score.B)) return null;
  return { played: set.score, atRules: after.score };
}

/**
 * Cambia las reglas (D1): valen para el set en curso, cuyo `set_start` se reescribe sin tocar su
 * hora, su marcador ni su saque, y para los siguientes. Los sets cerrados no cambian. Vacía lo que
 * quedaba por rehacer. Si el formato ya estaría decidido o las reglas no son válidas, no cambia nada.
 *
 * Si las reglas nuevas ya están superadas (`rulesOvershoot`), `keep` mantiene el marcador anotado
 * con una corrección de marcador, y `correct` quita lo anotado después de ganarse el set con ellas.
 */
export function changeRules(
  match: LiveMatch,
  rules: MatchRules,
  overshoot: OvershootChoice = 'correct',
  now = new Date(),
): LiveMatch {
  if (!validRules(match, rules)) return match;
  const exceeded = rulesOvershoot(match, rules);
  let events = withCurrentSetRules(match, rules);
  if (exceeded && overshoot === 'keep') {
    const score = exceeded.played;
    events = [...events, createEvent({ type: 'score_correction', videoTimeMs: null, payload: { score } }, now)];
  } else if (exceeded) {
    // El set en curso es el último: se corta en el punto con que lo gana con las reglas nuevas.
    const steps = replay(liveLog({ ...match, rules, events }));
    const from = events.length - 1 - [...events].reverse().findIndex(({ type }) => type === 'set_start');
    const won = steps.findIndex(({ state }, index) => index >= from && !state.inPlay && !state.closed);
    events = events.slice(0, won + 1);
  }
  return { ...changed(match, events, now), bestOf: rules.bestOf, rules, redo: [] };
}

/**
 * Las reglas al pasar al mejor de `bestOf` (`withBestOf`). Los sets ya cerrados conservan las
 * suyas: por ejemplo, al alargar a 5 un partido que acabó 2-1, el tercero sigue con su meta.
 */
export function rulesForBestOf(match: LiveMatch, rules: MatchRules, bestOf: BestOf): MatchRules {
  const changed = withBestOf(rules, bestOf);
  // En un amistoso, la regla es común: no hay reglas de los sets cerrados que conservar.
  if (isFriendly(bestOf) || isFriendly(rules.bestOf)) return changed;
  const closed = closedSets(match);
  const sets = changed.sets.map((set, index) => (index < closed ? (rules.sets[index] ?? set) : set));
  return { ...changed, sets };
}

/** Sets ya cerrados, contando los anteriores al punto de partida aunque no se sepan sus puntos. */
export function closedSets(match: ScoredMatch): number {
  const { setsPlayedBefore, closed } = viewLiveMatch(match).state;
  return setsPlayedBefore + (closed ? 1 : 0);
}

/** Lo que se edita en los ajustes del partido. */
export interface LiveSettings {
  readonly teams: PerTeam<LiveTeam>;
  readonly rules: MatchRules;
  readonly pauses: LivePauses;
  /** Punto de partida corregido (D3 de `empezar-partido-ya-comenzado`); si falta, no cambia. */
  readonly initialState?: InitialState;
}

/**
 * Aplica los ajustes en un solo cambio (D8): una sola revisión. Nombres, colores y pausas no tocan lo
 * que quedaba por rehacer; las reglas, solo si cambian, sí (`changeRules`).
 */
export function applySettings(
  match: LiveMatch,
  settings: LiveSettings,
  overshoot: OvershootChoice = 'correct',
  now = new Date(),
): LiveMatch {
  let next = match;
  for (const team of ['A', 'B'] as const) {
    const { name, color } = settings.teams[team];
    next = recolorTeam(renameTeam(next, team, name, now), team, color, now);
  }
  next = changeStartAndRules(next, settings, overshoot, now);
  next = changePauses(next, settings.pauses, now);
  return next === match ? match : { ...next, revision: match.revision + 1 };
}

/** El punto de partida y las reglas a la vez, o ninguno si juntos no valen (`startAndRulesProblem`). */
function changeStartAndRules(
  match: LiveMatch,
  { rules, initialState }: LiveSettings,
  overshoot: OvershootChoice,
  now: Date,
): LiveMatch {
  const withRules = (from: LiveMatch) =>
    sameRules(from.rules, rules) ? from : changeRules(from, rules, overshoot, now);
  if (!initialState || sameInitialState(liveLog(match).initialState, initialState)) return withRules(match);
  if (startAndRulesProblem(match, initialState, rules)) return match;
  if (hasScoring(match)) {
    return validRules(match, rules)
      ? changeInitialState(withRules(match), initialState, now)
      : withRules(changeInitialState(match, initialState, now));
  }
  // Sin nada anotado no hay sets cerrados ni puntos que corregir: se cambian los dos sin más.
  const moved = withInitialState(match, initialState, rules);
  return { ...changed(moved, moved.events, now), bestOf: rules.bestOf, rules, redo: [] };
}

/** Cuenta atrás informativa: no se guarda, sale de la hora del evento que la arranca. */
export interface Countdown {
  readonly eventId: string;
  readonly durationMs: number;
  /** Hora, en milisegundos, a la que llega a cero. */
  readonly endsAt: number;
}

const TIMEOUT_MS = 30_000;
const SET_BREAK_MS = 180_000;

/** Límites de las pausas, en milisegundos: tiempo muerto de 10 a 300 s y descanso de 1 a 15 min. */
export const PAUSE_LIMITS = {
  timeoutMs: { min: 10_000, max: 300_000 },
  setBreakMs: { min: 60_000, max: 900_000 },
} as const;

export const DEFAULT_PAUSES: LivePauses = { timeoutMs: TIMEOUT_MS, setBreakMs: SET_BREAK_MS };

/** Las pausas del partido: las suyas o, si no las cambió nunca, las de por defecto (P1). */
export function matchPauses({ pauses }: Pick<ScoredMatch, 'pauses'>): LivePauses {
  return pauses ?? DEFAULT_PAUSES;
}

/** Motivo por el que unas pausas no valen, o `null` si valen. */
export function pausesProblem({ timeoutMs, setBreakMs }: LivePauses): string | null {
  const { timeoutMs: timeout, setBreakMs: rest } = PAUSE_LIMITS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < timeout.min || timeoutMs > timeout.max) {
    return `El tiempo muerto debe ser un número entero de segundos, de ${timeout.min / 1000} a ${timeout.max / 1000}.`;
  }
  if (!Number.isInteger(setBreakMs) || setBreakMs < rest.min || setBreakMs > rest.max) {
    return `El descanso debe ser un número entero de minutos, de ${rest.min / 60_000} a ${rest.max / 60_000}.`;
  }
  return null;
}

/** El último tiempo muerto, mientras no se haya reanudado el juego. */
export function timeoutCountdown(match: ScoredMatch): (Countdown & { team: TeamId }) | null {
  const event = [...match.events].reverse().find(({ type }) => ['timeout', 'point', 'set_end'].includes(type));
  if (event?.type !== 'timeout') return null;
  return { ...countdown(event, matchPauses(match).timeoutMs), team: event.team };
}

/** El descanso tras cerrar un set, hasta que empieza el siguiente. No lo hay al acabar el partido. */
export function setBreakCountdown(match: ScoredMatch): Countdown | null {
  const last = match.events.at(-1);
  if (last?.type !== 'set_end' || viewLiveMatch(match).phase !== 'between_sets') return null;
  return countdown(last, matchPauses(match).setBreakMs);
}

/** `mm:ss` de lo que queda, redondeando hacia arriba: empieza en la duración de la pausa y acaba en 00:00. */
export function formatCountdown(remainingMs: number): string {
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

/** Anota lo que ha confirmado la nube: la versión enviada, que puede ser anterior a la actual. */
export function markSent(match: LiveMatch, sent: Pick<LiveMatch, 'revision' | 'events'>): LiveMatch {
  if (match.sent && match.sent.revision >= sent.revision) return match;
  return { ...match, sent: { revision: sent.revision, eventIds: sent.events.map((e) => e.id) } };
}

/** Eventos registrados o deshechos desde el último envío confirmado. */
export function unsentChanges({ events, sent }: LiveMatch): number {
  const sentIds = new Set(sent?.eventIds);
  const currentIds = new Set(events.map((event) => event.id));
  const added = events.filter((event) => !sentIds.has(event.id)).length;
  const removed = [...sentIds].filter((id) => !currentIds.has(id)).length;
  return added + removed;
}

/** Credenciales de un partido que aún no está en la nube. */
export function newCloudLink(): CloudLink {
  return { editKey: newEditKey(), code: null, lost: null };
}

/** Lo que falta por enviar a la nube. */
export function hasUnsentChanges({ revision, sent }: LiveMatch): boolean {
  return sent === null || sent.revision < revision;
}

/** Guarda el código de lectura que ha dado la nube. */
export function withReadCode(match: LiveMatch, code: string): LiveMatch {
  if (match.cloud.code === code) return match;
  return { ...match, cloud: { ...match.cloud, code } };
}

/** La nube ya no tiene el partido: se marca para el «Histórico» (D1 de `historico-en-el-movil`). */
export function markGone(match: LiveMatch, now = new Date()): LiveMatch {
  if (match.cloud.gone) return match;
  return { ...match, cloud: { ...match.cloud, gone: now.toISOString() } };
}

/** El partido está en el «Histórico»: solo en este dispositivo. */
export function isGone(match: Pick<LiveMatch, 'cloud'>): boolean {
  return match.cloud.gone !== undefined;
}

/**
 * Otro dispositivo anota: este pasa a solo lectura y descarta los eventos que no ha enviado, para
 * no mostrar un marcador que no existe en la nube. Lo deshecho tras el último envío no se recupera.
 */
export function loseControl(match: LiveMatch): LiveMatch {
  if (match.cloud.lost) return match;
  const sentIds = new Set(match.sent?.eventIds);
  return {
    ...match,
    events: match.events.filter((event, index) => index === 0 || sentIds.has(event.id)),
    cloud: { ...match.cloud, lost: { discarded: unsentChanges(match) } },
    redo: [],
  };
}

/**
 * El partido tal como lo tiene la nube, al tomar el control con el enlace de edición: se sigue
 * anotando desde ahí, y lo que había en este dispositivo se sustituye.
 */
export function fromCloudRecord(id: string, editKey: string, { code, match }: CloudMatchRecord): LiveMatch {
  // La nube no dice de qué equipo se lleva la rotación: el de los últimos dorsales (D4).
  const lineup = [...match.events].reverse().find((event) => event.type === 'lineup');
  return {
    ...match,
    // Un registro anterior a las reglas en la nube no las trae (D2).
    rules: (match.rules as MatchRules | undefined) ?? defaultLiveRules(match.bestOf),
    id,
    sent: { revision: match.revision, eventIds: match.events.map((event) => event.id) },
    cloud: { editKey, code, lost: null },
    redo: [],
    swapped: false,
    ...(lineup?.type === 'lineup' && { rotation: { team: lineup.team } }),
  };
}

function validRules(match: LiveMatch, rules: MatchRules): boolean {
  const playAllSets = rules.playAllSets === true;
  const toggled = playAllSets !== (match.rules.playAllSets === true);
  return (
    !(playAllSets && isFriendly(rules.bestOf)) &&
    !(toggled && livePlayAllSetsProblem(match, rules.bestOf, playAllSets)) &&
    rules.sets.length === ruleCount(rules.bestOf) &&
    rules.sets.every((set) => validateSetRules(set).length === 0) &&
    rulesStartProblem(match, rules) === null &&
    canChangeBestOf(match, rules.bestOf, playAllSets)
  );
}

/** Los eventos con el `set_start` del set en curso, si lo hay, con las reglas de su posición. */
function withCurrentSetRules(match: LiveMatch, rules: MatchRules): readonly MatchEvent[] {
  const { phase } = viewLiveMatch(match);
  if (phase !== 'playing' && phase !== 'set_won') return match.events;
  const current = [...match.events].reverse().find((event) => event.type === 'set_start');
  return match.events.map((event) => {
    if (event !== current || event.type !== 'set_start') return event;
    const { targetPoints, minLead, maxTimeouts } = setRules(rules, event.payload.setNumber)!;
    return { ...event, payload: { ...event.payload, targetPoints, minLead, maxTimeouts } };
  });
}

/** Guarda las pausas solo si difieren de las que ya tiene el partido; las de por defecto, no (P1). */
function changePauses(match: LiveMatch, pauses: LivePauses, now: Date): LiveMatch {
  const current = matchPauses(match);
  if (current.timeoutMs === pauses.timeoutMs && current.setBreakMs === pauses.setBreakMs) return match;
  const isDefault = pauses.timeoutMs === TIMEOUT_MS && pauses.setBreakMs === SET_BREAK_MS;
  const changed: LiveMatch = { ...match, pauses, updatedAt: now.toISOString() };
  if (!isDefault) return changed;
  // Quedan las de por defecto: el partido queda como si nunca se hubieran tocado.
  delete (changed as { pauses?: LivePauses }).pauses;
  return changed;
}

function sameRules(a: MatchRules, b: MatchRules): boolean {
  return (
    a.bestOf === b.bestOf &&
    (a.playAllSets === true) === (b.playAllSets === true) &&
    a.sets.length === b.sets.length &&
    a.sets.every((set, index) => {
      const { targetPoints, minLead, maxTimeouts } = b.sets[index]!;
      return set.targetPoints === targetPoints && set.minLead === minLead && set.maxTimeouts === maxTimeouts;
    })
  );
}

function setStartEvent(match: LiveMatch, setNumber: number, serving: TeamId): NewEvent {
  const payload = { ...proposeSet(liveLog(match), setNumber), serving };
  return { type: 'set_start', videoTimeMs: null, payload };
}

function countdown(event: MatchEvent, durationMs: number): Countdown {
  return { eventId: event.id, durationMs, endsAt: Date.parse(event.recordedAt) + durationMs };
}

/**
 * Quién saca: en juego, el que saca; entre sets, el que empezará el siguiente si nadie lo elige.
 * Con el set ganado o el partido terminado, nadie.
 */
export function servingTeam(match: LiveMatch): TeamId | null {
  const { phase, state } = viewLiveMatch(match);
  if (phase === 'between_sets') return alternateServe(match);
  return phase === 'playing' ? (state.set?.serving ?? null) : null;
}

/** El saque que toca por turno si nadie lo elige: el contrario al del set anterior. */
function alternateServe({ events, firstServe }: LiveMatch): TeamId {
  const start = [...events].reverse().find((event) => event.type === 'set_start');
  const previous = start?.type === 'set_start' ? start.payload.serving : firstServe;
  return previous === 'A' ? 'B' : 'A';
}

/** Un evento nuevo descarta lo que quedaba por rehacer. */
export function addEvent(match: LiveMatch, event: NewEvent, now: Date): LiveMatch {
  return { ...changed(match, [...match.events, createEvent(event, now)], now), redo: [] };
}

function withTeam(match: LiveMatch, team: TeamId, value: LiveTeam, now: Date): LiveMatch {
  return {
    ...match,
    teams: { ...match.teams, [team]: value },
    revision: match.revision + 1,
    updatedAt: now.toISOString(),
  };
}

function changed(match: LiveMatch, events: readonly MatchEvent[], now: Date): LiveMatch {
  return { ...match, events, revision: match.revision + 1, updatedAt: now.toISOString() };
}
