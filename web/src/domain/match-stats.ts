// Estadísticas de un partido en directo a partir de su registro (`resumen-y-estadisticas`, D1):
// fecha, duraciones y cronología punto a punto. Función pura: el marcador sale de `replay`.
import { liveLog, type ScoredMatch } from './live-match';
import { replay, type MatchStep } from './match-state';
import type { MatchEvent, Milliseconds, Score, TeamId, Timestamp } from './project';

/** Una columna de la cronología. */
export type StatsColumn =
  /** `score`: tanteo de quien gana el punto, contando este. */
  | { readonly kind: 'point'; readonly team: TeamId; readonly score: number }
  /** `number`: cuál es en el set para ese equipo (1.º, 2.º…). */
  | { readonly kind: 'timeout'; readonly team: TeamId; readonly number: number }
  | { readonly kind: 'correction'; readonly score: Score };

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
  /** Set anterior al proyecto sin otro proyecto que lo tenga: sin cronología ni duración (D4). */
  readonly missing?: true;
}

export interface MatchStats {
  /** Hora del primer punto; `null` si no hay ninguno. */
  readonly startedAt: Timestamp | null;
  /** Del primer punto al cierre del último set, descansos incluidos. */
  readonly durationMs: Milliseconds | null;
  readonly sets: readonly SetStats[];
}

/** Instante de un evento en milisegundos, o `null` si no lo tiene. */
export type Clock = (event: MatchEvent) => number | null;

/** La hora real a la que se anotó: la del directo. */
export const recordedClock: Clock = (event) => Date.parse(event.recordedAt);

/** El tiempo del vídeo: el de un proyecto del estudio (`estadisticas-en-el-estudio`, D3). */
export const videoClock: Clock = (event) => event.videoTimeMs;

interface SetDraft {
  readonly number: number;
  score: Score;
  winner: TeamId | null;
  readonly columns: StatsColumn[];
  readonly timeouts: { A: number; B: number };
  firstPoint: MatchEvent | null;
  /** El último punto, tiempo muerto o corrección. */
  last: MatchEvent | null;
  won: MatchEvent | null;
  closed: MatchEvent | null;
}

export function matchStats(match: ScoredMatch): MatchStats {
  const drafts = collectDrafts(replay(liveLog(match)));
  return {
    startedAt: drafts.find((set) => set.firstPoint)?.firstPoint!.recordedAt ?? null,
    ...collected(drafts, [recordedClock]),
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
  for (const step of steps) collect(drafts, step);
  return drafts;
}

function collect(drafts: SetDraft[], { event, state, issues }: MatchStep): void {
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
