// Estadísticas de un partido en directo a partir de su registro (`resumen-y-estadisticas`, D1):
// fecha, duraciones y cronología punto a punto. Función pura: el marcador sale de `replay`.
import { liveLog, type ScoredMatch } from './live-match';
import { replay, type MatchStep } from './match-state';
import type { MatchEvent, MatchRules, Milliseconds, PreviousSets, Score, TeamId, Timestamp } from './project';
import { closedSetWinner, setRules, type SetState } from './volleyball-rules';

/** Una columna de la cronología. */
export type StatsColumn =
  /** `score`: tanteo de quien gana el punto, contando este. */
  | { readonly kind: 'point'; readonly team: TeamId; readonly score: number }
  /** `number`: cuál es en el set para ese equipo (1.º, 2.º…). */
  | { readonly kind: 'timeout'; readonly team: TeamId; readonly number: number }
  | { readonly kind: 'correction'; readonly score: Score };

/**
 * Lo que pasa con un dorsal mientras está en la posición 1 (D7 de `rotaciones-en-directo`): los puntos
 * de su rotación, sacando o recibiendo, y de ellos los jugados con su saque.
 */
export interface RotationRow {
  readonly number: number;
  readonly won: number;
  readonly lost: number;
  readonly serveWon: number;
  readonly serveLost: number;
  /** Puntos ganados seguidos con su saque. */
  readonly bestStreak: number;
  readonly serveErrors: number;
}

/** Las filas de los equipos que llevan la rotación, ordenadas por dorsal. */
export type RotationStats = { readonly [team in TeamId]?: readonly RotationRow[] };

export interface SetStats {
  readonly number: number;
  /**
   * Tanteo final o, a medias, el que lleva. `null` solo en un set sin datos del que se sabe quién lo
   * ganó, pero no cómo.
   */
  readonly score: Score | null;
  readonly winner: TeamId | null;
  /** Del primer punto a su cierre; `null` si no tiene puntos. */
  readonly durationMs: Milliseconds | null;
  readonly columns: readonly StatsColumn[];
  /** Fallos de saque de cada equipo; falta si no se ha registrado ninguno. */
  readonly serviceErrors?: Score;
  /** Falta si no se ha anotado ningún punto con dorsales. */
  readonly rotation?: RotationStats;
  /**
   * El tanteo con que se empezó a anotar este set, si no fue 0-0: es su primera columna. Solo en un
   * partido en directo ya comenzado (D5 de `empezar-partido-ya-comenzado`).
   */
  readonly startScore?: Score;
  /**
   * Set anterior al proyecto sin otro proyecto que lo tenga, o anterior al punto en que se empezó a
   * anotar: sin cronología ni duración.
   */
  readonly missing?: true;
}

export interface MatchStats {
  /** Hora del primer punto; `null` si no hay ninguno. */
  readonly startedAt: Timestamp | null;
  /** Del primer punto al cierre del último set, descansos incluidos. */
  readonly durationMs: Milliseconds | null;
  readonly sets: readonly SetStats[];
  /** Se empezó a anotar ya comenzado: la hora del primer punto no es la del inicio del partido. */
  readonly startedMidway?: true;
}

/** Instante de un evento en milisegundos, o `null` si no lo tiene. */
export type Clock = (event: MatchEvent) => number | null;

/** La hora real a la que se anotó: la del directo. */
export const recordedClock: Clock = (event) => Date.parse(event.recordedAt);

/** El tiempo del vídeo: el de un proyecto del estudio (`estadisticas-en-el-estudio`, D3). */
export const videoClock: Clock = (event) => event.videoTimeMs;

type Draft<T> = { -readonly [key in keyof T]: T[key] };

const TEAMS = ['A', 'B'] as const;

interface SetDraft {
  readonly number: number;
  score: Score;
  winner: TeamId | null;
  readonly columns: StatsColumn[];
  readonly timeouts: { A: number; B: number };
  readonly serviceErrors: { A: number; B: number };
  readonly rotation: { readonly [team in TeamId]: Map<number, Draft<RotationRow>> };
  /** Puntos ganados seguidos al saque por cada equipo, y de quién es el saque de esa racha. */
  readonly streaks: { [team in TeamId]?: { server: number; points: number } };
  firstPoint: MatchEvent | null;
  /** El último punto, tiempo muerto o corrección. */
  last: MatchEvent | null;
  won: MatchEvent | null;
  closed: MatchEvent | null;
}

export function matchStats(match: ScoredMatch): MatchStats {
  const log = liveLog(match);
  const drafts = collectDrafts(replay(log));
  const startedAt = drafts.find((set) => set.firstPoint)?.firstPoint!.recordedAt ?? null;
  const { durationMs, sets } = collected(drafts, [recordedClock]);
  const { setNumber, score, previousSets } = log.initialState;
  const midSet = score.A + score.B > 0;
  if (setNumber === 1 && !midSet) return { startedAt, durationMs, sets };

  // Lo jugado antes de empezar a anotar no se sabe: sin ello no hay duraciones que dar por buenas.
  const previous = Array.from({ length: setNumber - 1 }, (_, index) => missingSet(match.rules, previousSets, index + 1));
  const [first, ...rest] = sets;
  const started = first && midSet ? [{ ...first, durationMs: null, startScore: score }, ...rest] : sets;
  return { startedAt, durationMs: null, sets: [...previous, ...started], startedMidway: true };
}

/** El set `number`, jugado antes de lo que se tiene: su resultado, si se sabe, y nada más. */
export function missingSet(rules: MatchRules, previousSets: PreviousSets, number: number): SetStats {
  const score = previousSets.kind === 'results' ? (previousSets.results[number - 1] ?? null) : null;
  const rulesOfSet = setRules(rules, number);
  return {
    number,
    score,
    winner: score && rulesOfSet ? closedSetWinner(score, rulesOfSet, rules.bestOf) : null,
    durationMs: null,
    columns: [],
    missing: true,
  };
}

/** Sets de una secuencia de pasos, con la duración de todos ellos. */
export interface CollectedSets {
  /** Del primer punto al cierre del último set con puntos, descansos incluidos. */
  readonly durationMs: Milliseconds | null;
  readonly sets: readonly SetStats[];
  /** Por set: cerrado o ganado. */
  readonly ended: readonly boolean[];
}

/**
 * Los sets de una secuencia de pasos de `replay` (D1). Cada duración se mide con el primero de
 * `clocks` que da tiempo a sus dos extremos; si ninguno, es `null`.
 */
export function collectSets(steps: readonly MatchStep[], clocks: readonly Clock[]): CollectedSets {
  return collected(collectDrafts(steps), clocks);
}

function collected(drafts: readonly SetDraft[], clocks: readonly Clock[]): CollectedSets {
  const timed = drafts.filter((set) => set.firstPoint !== null);
  const first = timed[0]?.firstPoint;
  const last = timed.at(-1);
  return {
    durationMs: first && last ? span(first, endOf(last), clocks) : null,
    sets: drafts.map((set) => toStats(set, clocks)),
    ended: drafts.map((set) => set.closed !== null || set.winner !== null),
  };
}

/** Cómo se señala el tanteo de partida de un set, en la pantalla, la imagen y el PDF. */
export function startNote({ A, B }: Score): string {
  return `Empezado en ${A}-${B}`;
}

/** `25:26`, o `1:02:03` desde una hora. */
export function formatDuration(ms: Milliseconds): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const pad = (value: number) => String(value).padStart(2, '0');
  const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/** `11/12/2026`, en la hora local de quien mira. */
export function formatStartDate(at: Timestamp): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** `11:01`, en la hora local de quien mira. */
export function formatStartTime(at: Timestamp): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function collectDrafts(steps: readonly MatchStep[]): SetDraft[] {
  const drafts: SetDraft[] = [];
  let before: SetState | null = null;
  for (const step of steps) {
    collect(drafts, step, before);
    before = step.state.set;
  }
  return drafts;
}

/** `before`: el set tal como estaba antes del evento. */
function collect(drafts: SetDraft[], { event, state, issues }: MatchStep, before: SetState | null): void {
  if (event.type === 'set_start') {
    if (issues.some(({ code }) => code === 'match_finished')) return;
    const { score } = event.payload;
    drafts.push({
      number: event.payload.setNumber,
      score,
      winner: state.setWinner,
      // Empezado a mitad (un vídeo que no lo grabó entero): se parte de ese tanteo sin inventar puntos.
      columns: score.A + score.B > 0 ? [{ kind: 'correction', score }] : [],
      timeouts: { ...event.payload.timeouts },
      serviceErrors: { A: 0, B: 0 },
      rotation: { A: new Map(), B: new Map() },
      streaks: {},
      firstPoint: null,
      last: null,
      won: null,
      closed: null,
    });
    return;
  }

  const set = drafts.at(-1);
  if (!set) return;
  // Un tiempo muerto de más, ya confirmado, no cuenta en el marcador pero se pidió. Un punto en un
  // set ya ganado sin cerrar viene de bajar la meta manteniendo lo anotado: también se jugó.
  const kept = issues.every(
    ({ code }) => code === 'no_timeouts_left' || (code === 'set_finished' && !state.closed),
  );
  if (!kept) return;

  switch (event.type) {
    case 'point': {
      const { team } = event;
      const score = issues.length === 0 ? state.set!.score[team] : set.score[team] + 1;
      set.score = { ...set.score, [team]: score };
      set.columns.push({ kind: 'point', team, score });
      set.firstPoint ??= event;
      set.last = event;
      // Un punto de más, en un set ya ganado sin cerrar, no mueve el saque ni la rotación: no se sabe
      // de quién es.
      if (issues.length === 0) addRotationPoint(set, before!, team, event.payload.serviceError === true);
      break;
    }
    case 'timeout':
      set.timeouts[event.team] += 1;
      set.columns.push({ kind: 'timeout', team: event.team, number: set.timeouts[event.team] });
      set.last = event;
      break;
    case 'score_correction':
      set.score = state.set!.score;
      set.columns.push({ kind: 'correction', score: set.score });
      set.last = event;
      break;
    case 'set_end':
      if (issues.length === 0) set.closed = event;
      break;
    case 'serve_change':
    case 'lineup':
    case 'substitution':
      return;
  }
  set.winner = state.setWinner;
  set.won = state.setWinner ? (set.won ?? event) : null;
}

/** Cuenta un punto de `winner` con el saque y los dorsales que había antes de él. */
function addRotationPoint(set: SetDraft, before: SetState, winner: TeamId, serviceError: boolean): void {
  // Solo es un fallo si quien anota no sacaba (D1).
  const failed = serviceError && before.serving !== winner;
  if (failed) set.serviceErrors[before.serving] += 1;

  for (const team of TEAMS) {
    const server = before.lineups?.[team]?.positions[0];
    if (server === undefined) continue;
    const rows = set.rotation[team];
    const row = rows.get(server) ?? emptyRow(server);
    rows.set(server, row);

    const won = winner === team;
    row[won ? 'won' : 'lost'] += 1;
    if (before.serving !== team) {
      delete set.streaks[team];
      continue;
    }
    row[won ? 'serveWon' : 'serveLost'] += 1;
    if (failed) row.serveErrors += 1;
    const streak = set.streaks[team];
    const points = won ? (streak?.server === server ? streak.points : 0) + 1 : 0;
    set.streaks[team] = { server, points };
    row.bestStreak = Math.max(row.bestStreak, points);
  }
}

function emptyRow(number: number): Draft<RotationRow> {
  return { number, won: 0, lost: 0, serveWon: 0, serveLost: 0, bestStreak: 0, serveErrors: 0 };
}

/** Las del partido entero: suma los sets; la mejor racha es la mayor de ellos. */
export function matchTotals(sets: readonly SetStats[]): Pick<SetStats, 'serviceErrors' | 'rotation'> {
  const errors = { A: 0, B: 0 };
  const rows = { A: new Map<number, Draft<RotationRow>>(), B: new Map<number, Draft<RotationRow>>() };
  for (const set of sets) {
    for (const team of TEAMS) {
      errors[team] += set.serviceErrors?.[team] ?? 0;
      for (const row of set.rotation?.[team] ?? []) {
        const total = rows[team].get(row.number) ?? emptyRow(row.number);
        rows[team].set(row.number, total);
        total.won += row.won;
        total.lost += row.lost;
        total.serveWon += row.serveWon;
        total.serveLost += row.serveLost;
        total.serveErrors += row.serveErrors;
        total.bestStreak = Math.max(total.bestStreak, row.bestStreak);
      }
    }
  }
  return optionalStats(errors, rows);
}

/** Sin las claves que no tienen datos, para no mostrar tablas vacías. */
function optionalStats(
  errors: Score,
  rows: SetDraft['rotation'],
): Pick<SetStats, 'serviceErrors' | 'rotation'> {
  const rotation: { -readonly [team in TeamId]?: readonly RotationRow[] } = {};
  for (const team of TEAMS) {
    if (rows[team].size > 0) rotation[team] = [...rows[team].values()].sort((a, b) => a.number - b.number);
  }
  return {
    ...(errors.A + errors.B > 0 ? { serviceErrors: { ...errors } } : {}),
    ...(rotation.A || rotation.B ? { rotation } : {}),
  };
}

/** El `set_end` o, si falta, lo que gana el set; a medias, lo último anotado. */
function endOf({ closed, won, last, firstPoint }: SetDraft): MatchEvent {
  return closed ?? won ?? last ?? firstPoint!;
}

function toStats(set: SetDraft, clocks: readonly Clock[]): SetStats {
  return {
    number: set.number,
    score: set.score,
    winner: set.winner,
    durationMs: set.firstPoint ? span(set.firstPoint, endOf(set), clocks) : null,
    columns: set.columns,
    ...optionalStats(set.serviceErrors, set.rotation),
  };
}

/** Con el primer reloj que da tiempo a los dos eventos; `null` si ninguno. */
function span(from: MatchEvent, to: MatchEvent, clocks: readonly Clock[]): Milliseconds | null {
  for (const clock of clocks) {
    const start = clock(from);
    const end = clock(to);
    if (start !== null && end !== null) return Math.max(0, end - start);
  }
  return null;
}
