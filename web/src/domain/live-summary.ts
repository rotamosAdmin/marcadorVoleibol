// Resumen público de un partido en directo (L5): lo que ve quien lo sigue. Lo calcula quien anota y
// se envía con el registro. Solo lleva datos que `live-sharing` permite publicar.
import type { CloudMatch } from './live-cloud';
import { viewLiveMatch, type LivePhase, type LiveTeam } from './live-match';
import type { BestOf, PerTeam, Score, TeamId, Timestamp } from './project';
import { MAX_FRIENDLY_SETS, type SetResult } from './volleyball-rules';

export interface LiveSummary {
  readonly teams: PerTeam<LiveTeam>;
  readonly bestOf: BestOf;
  /** Se juegan todos los sets: puede haber `winner` sin que el partido haya terminado. Falta si no. */
  readonly playAllSets?: boolean;
  readonly phase: LivePhase;
  /** Set en juego o, si no hay, el último. */
  readonly setNumber: number;
  /** Del set en juego o del último. */
  readonly score: Score;
  readonly setsWon: Score;
  /** Sets terminados, en orden; sin ganador, los empatados de un amistoso. */
  readonly sets: readonly SetResult[];
  /**
   * Número del primero de `sets`, o del primero que entre; falta si es el 1. Los anteriores se jugaron
   * antes de empezar a anotar y no se saben sus puntos (D4 de `empezar-partido-ya-comenzado`).
   */
  readonly firstSet?: number;
  /** Pedidos en el set, sin contar los que superan el límite. */
  readonly timeouts: Score;
  /** Permitidos en el set. Falta en los resúmenes guardados antes: entonces eran 2. */
  readonly maxTimeouts?: number;
  readonly serving: TeamId;
  /**
   * Quien tiene los sets necesarios, aunque queden sets si se juegan todos; `null` si aún nadie los
   * tiene o si un amistoso acaba en empate (D4).
   */
  readonly winner: TeamId | null;
  /** Hora de la última modificación. */
  readonly updatedAt: Timestamp;
}

export function summarizeLiveMatch(match: CloudMatch): LiveSummary {
  const { phase, state, results, firstSet } = viewLiveMatch(match);
  // Siempre hay set: el registro nace con el inicio del set 1.
  const set = state.set!;
  const team = ({ name, color }: LiveTeam): LiveTeam => ({ name, color });
  return {
    teams: { A: team(match.teams.A), B: team(match.teams.B) },
    bestOf: match.bestOf,
    ...(match.rules.playAllSets && { playAllSets: true }),
    phase,
    setNumber: set.setNumber,
    score: set.score,
    setsWon: state.setsWon,
    sets: results.map(({ score, winner }) => ({ score, winner })),
    ...(firstSet > 1 && { firstSet }),
    timeouts: set.timeouts,
    maxTimeouts: set.rules.maxTimeouts,
    serving: set.serving,
    winner: state.matchWinner,
    updatedAt: match.updatedAt,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isScore = (value: unknown): value is Score =>
  isRecord(value) && Number.isInteger(value.A) && Number.isInteger(value.B);
const isTeam = (value: unknown): boolean =>
  isRecord(value) && typeof value.name === 'string' && typeof value.color === 'string';
const isTeamId = (value: unknown): value is TeamId => value === 'A' || value === 'B';
/** Con tope: quien lo sigue dibuja una fila por cada set anterior. */
const isSetNumber = (value: unknown): boolean =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_FRIENDLY_SETS + 1;

/** Comprueba la forma de lo que llega por la red antes de dibujarlo. */
export function isLiveSummary(value: unknown): value is LiveSummary {
  return (
    isRecord(value) &&
    isRecord(value.teams) &&
    isTeam(value.teams.A) &&
    isTeam(value.teams.B) &&
    (value.bestOf === 3 || value.bestOf === 5 || value.bestOf === 'friendly') &&
    (value.playAllSets === undefined || typeof value.playAllSets === 'boolean') &&
    ['playing', 'set_won', 'between_sets', 'finished'].includes(value.phase as string) &&
    Number.isInteger(value.setNumber) &&
    isScore(value.score) &&
    isScore(value.setsWon) &&
    Array.isArray(value.sets) &&
    value.sets.every(
      (set) => isRecord(set) && isScore(set.score) && (set.winner === null || isTeamId(set.winner)),
    ) &&
    (value.firstSet === undefined || isSetNumber(value.firstSet)) &&
    isScore(value.timeouts) &&
    (value.maxTimeouts === undefined || Number.isInteger(value.maxTimeouts)) &&
    isTeamId(value.serving) &&
    (value.winner === null || isTeamId(value.winner)) &&
    typeof value.updatedAt === 'string'
  );
}
