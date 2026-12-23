// Línea temporal del marcador: qué se ve desde cada milisegundo (D1, D4). Función pura.
import { EVENT_LABELS } from './event-labels';
import { checkEvents, type CheckedStep, type EventIssue } from './event-issues';
import { initialMatchState, replay, type MatchStep } from './match-state';
import { overlayStartMs } from './overlay-visibility';
import { coverOver, type TimeInterval } from './presentation';
import type { Milliseconds, Project, TeamId } from './project';
import { scoreboardState, type ScoreboardState } from './scoreboard-svg';
import { formatTime } from './video-time';

export type TimelineSource = Pick<
  Project,
  'rules' | 'initialState' | 'events' | 'overlay' | 'match'
> &
  /** Sin ella, como si la portada no fuera encima del vídeo. */
  Partial<Pick<Project, 'presentation'>>;

/** Lo que dura el letrero de un tiempo muerto si el juego no se reanuda antes. */
const TIMEOUT_NOTICE_MS: Milliseconds = 30_000;

export interface ScoreboardChange {
  readonly fromMs: Milliseconds;
  /** `null`: no se ve, porque la portada está encima (P4). */
  readonly state: ScoreboardState | null;
}

/** Los avisos de tiempo que impiden generar el vídeo. */
const TIME_PROBLEM_CODES: readonly EventIssue['code'][] = [
  'time_missing',
  'time_negative',
  'time_out_of_order',
];

/** Cuántos eventos se nombran en un aviso; del resto solo se dice cuántos son. */
export const MAX_NAMED_EVENTS = 5;

/** Si el evento tiene un tiempo que impide generar el vídeo. */
export function hasTimeProblem({ issues }: Pick<CheckedStep, 'issues'>): boolean {
  return issues.some(({ code }) => TIME_PROBLEM_CODES.includes(code));
}

/** Por qué no se puede generar el vídeo; vacío si se puede. */
export function timelineProblems(project: TimelineSource): string[] {
  if (project.events.length === 0) return ['No hay ningún evento registrado.'];

  const steps = checkEvents(project);
  const problems: string[] = [];
  const add = (code: EventIssue['code'], one: string, many: string) => {
    const affected = steps.flatMap((step, index) =>
      step.issues.some((issue) => issue.code === code) ? [nameEvent(step, index)] : [],
    );
    if (affected.length === 0) return;
    const head = affected.length === 1 ? `1 evento ${one}` : `${affected.length} eventos ${many}`;
    problems.push(`${head}: ${listEvents(affected)}.`);
  };
  add('time_missing', 'no tiene tiempo', 'no tienen tiempo');
  add('time_negative', 'tiene un tiempo negativo', 'tienen un tiempo negativo');
  add(
    'time_out_of_order',
    'tiene un tiempo anterior al del evento que le precede',
    'tienen un tiempo anterior al del evento que les precede',
  );

  const start = overlayStartMs(project);
  const { endMs } = project.overlay;
  // Si hay un inicio de set sin tiempo, ya se ha dicho.
  if (start === null && !project.events.some(({ type }) => type === 'set_start')) {
    problems.push('El marcador aparece con el primer inicio de set, pero no hay ninguno.');
  }
  if (start !== null && endMs !== null && endMs <= start) {
    problems.push('El marcador no llega a verse: desaparece antes de aparecer.');
  } else if (problems.length === 0 && !scoreboardChanges(project).some(({ state }) => state)) {
    problems.push('El marcador no llega a verse: solo aparece mientras está la portada encima.');
  }
  return problems;
}

/** `n.º 12 (Punto, 18:30.5)`: la posición en la cronología, el tipo y el tiempo si lo tiene. */
function nameEvent({ event }: Pick<CheckedStep, 'event'>, index: number): string {
  const time = event.videoTimeMs === null ? '' : `, ${formatTime(event.videoTimeMs)}`;
  return `n.º ${index + 1} (${EVENT_LABELS[event.type]}${time})`;
}

/** Nombra los primeros y cuenta el resto. */
function listEvents(names: readonly string[]): string {
  const rest = names.length - MAX_NAMED_EVENTS;
  if (rest > 0) return `${names.slice(0, MAX_NAMED_EVENTS).join(', ')} y ${rest} más`;
  if (names.length === 1) return names[0]!;
  return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

/**
 * Los cambios del marcador, en orden de tiempo, mientras es visible. De los simultáneos queda el
 * último de la lista. El final del letrero de un tiempo muerto es un cambio sin evento (E2). Mientras
 * la portada está encima del vídeo, no se ve. Solo tiene sentido si no hay `timelineProblems`.
 */
export function scoreboardChanges(
  project: TimelineSource,
  start = overlayStartMs(project),
): ScoreboardChange[] {
  if (start === null) return [];
  const { endMs } = project.overlay;

  const changes: ScoreboardChange[] = [];
  let current = initialMatchState(project);
  let notice: { readonly team: TeamId; readonly endMs: Milliseconds } | null = null;

  const add = (timeMs: Milliseconds) => {
    // Lo anterior a que aparezca se ve al aparecer.
    const fromMs = Math.max(start, timeMs);
    if (changes.at(-1)?.fromMs === fromMs) changes.pop();
    changes.push({ fromMs, state: scoreboardState(project, current, notice?.team) });
  };
  /** Quita el letrero si en ese momento ya ha terminado. */
  const expireNotice = (timeMs: Milliseconds) => {
    if (!notice || notice.endMs > timeMs) return;
    const { endMs: noticeEndMs } = notice;
    notice = null;
    add(noticeEndMs);
  };

  add(start);
  for (const step of replay(project)) {
    const { event, state } = step;
    if (event.videoTimeMs === null) continue;
    expireNotice(event.videoTimeMs);
    current = state;
    if (event.type === 'timeout' && step.issues.length === 0) {
      notice = { team: event.team, endMs: event.videoTimeMs + TIMEOUT_NOTICE_MS };
    } else if (resumesPlay(step)) {
      notice = null;
    }
    add(event.videoTimeMs);
  }
  expireNotice(Infinity);
  const visible = changes.filter(({ fromMs }) => endMs === null || fromMs < endMs);
  const { presentation } = project;
  return hideUnderCover(visible, presentation ? coverOver({ presentation }) : null, endMs);
}

/**
 * Deja un hueco en `changes` mientras dura `cover` (P4): el marcador desaparece al empezar y vuelve al
 * terminar con el estado de ese momento. Sin estados vacíos que no hagan falta: ni al principio ni
 * cuando ya ha desaparecido.
 */
function hideUnderCover(
  changes: readonly ScoreboardChange[],
  cover: TimeInterval | null,
  endMs: Milliseconds | null,
): ScoreboardChange[] {
  if (!cover) return [...changes];
  const before = changes.filter(({ fromMs }) => fromMs < cover.fromMs);
  const result = [...before];
  if (before.length > 0 && (endMs === null || cover.fromMs < endMs)) {
    result.push({ fromMs: cover.fromMs, state: null });
  }
  const atEnd = changes.filter(({ fromMs }) => fromMs <= cover.toMs).at(-1);
  if (atEnd && (endMs === null || cover.toMs < endMs)) {
    result.push({ fromMs: cover.toMs, state: atEnd.state });
  }
  return [...result, ...changes.filter(({ fromMs }) => fromMs > cover.toMs)];
}

/**
 * Qué se ve en cada instante, para comprobarlo antes de generar (G7); `null`, nada. Con todos los
 * tiempos es lo mismo que en el vídeo. Un evento sin tiempo se nota a partir del siguiente que lo
 * tiene, y si le falta al inicio de set con el que aparece el marcador, se ve desde el principio.
 */
export function scoreboardPreview(
  project: TimelineSource,
): (timeMs: Milliseconds) => ScoreboardState | null {
  const changes = scoreboardChanges(project, overlayStartMs(project) ?? 0).reverse();
  const { endMs } = project.overlay;
  return (timeMs) => {
    if (endMs !== null && timeMs >= endMs) return null;
    return changes.find(({ fromMs }) => fromMs <= timeMs)?.state ?? null;
  };
}

/** Pone fin a un tiempo muerto. Un inicio de set cuenta aunque sea incoherente: empieza igual. */
function resumesPlay({ event, issues }: MatchStep): boolean {
  if (event.type === 'set_start') return true;
  return (event.type === 'point' || event.type === 'set_end') && issues.length === 0;
}
