// Portada y alineación antes de la grabación: reglas de los datos (F3). Función pura.
import type { Milliseconds, Player, Presentation, Project, TeamId } from './project';
import { formatTime } from './video-time';

/** Por equipo. */
export const MAX_PLAYERS = 14;
export const MAX_PLAYER_NUMBER = 99;
/** Nombres de equipos y de jugadoras y jugadores: lo mismo que en directo, y más de lo que cabe en un marcador. */
export const MAX_NAME_LENGTH = 100;
export const MIN_SCREEN_MS: Milliseconds = 3000;
export const MAX_SCREEN_MS: Milliseconds = 30_000;

/** Las dos desactivadas; la portada va primero. Es lo que se asume al leer un proyecto sin este dato. */
export const DEFAULT_PRESENTATION: Presentation = {
  cover: { enabled: false, durationMs: 8000 },
  lineup: { enabled: false, durationMs: 10_000 },
};

/** Lo que lleva un proyecto nuevo: portada activada y alineación desactivada. */
export const NEW_PROJECT_PRESENTATION: Presentation = {
  ...DEFAULT_PRESENTATION,
  cover: { ...DEFAULT_PRESENTATION.cover, enabled: true },
};

export type PresentationScreenKind = keyof Presentation;

export interface ShownScreen {
  readonly kind: PresentationScreenKind;
  readonly durationMs: Milliseconds;
}

/** Por qué no vale la lista de un equipo; vacío si vale. */
export function playerProblems(players: readonly Player[]): string[] {
  const problems: string[] = [];
  if (players.length > MAX_PLAYERS) {
    problems.push(`Como mucho, ${MAX_PLAYERS} personas por equipo.`);
  }
  const wrong = players.filter(
    ({ number }) => !Number.isInteger(number) || number < 0 || number > MAX_PLAYER_NUMBER,
  );
  if (wrong.length > 0) {
    problems.push(`Los dorsales van del 0 al ${MAX_PLAYER_NUMBER}.`);
  }
  const seen = new Set<number>();
  const repeated = new Set<number>();
  for (const { number } of players) (seen.has(number) ? repeated : seen).add(number);
  if (repeated.size > 0) {
    const list = [...repeated].join(', ');
    problems.push(
      repeated.size === 1
        ? `El dorsal ${list} está repetido: cada deportista necesita uno distinto.`
        : `Los dorsales ${list} están repetidos: cada deportista necesita uno distinto.`,
    );
  }
  return problems;
}

export function screenDurationProblem(durationMs: Milliseconds): string | null {
  const valid =
    Number.isInteger(durationMs) && durationMs >= MIN_SCREEN_MS && durationMs <= MAX_SCREEN_MS;
  return valid
    ? null
    : `Cada pantalla dura de ${MIN_SCREEN_MS / 1000} a ${MAX_SCREEN_MS / 1000} segundos.`;
}

/** Equipos con alineación, en orden. */
export function lineupTeams({ teams }: Pick<Project, 'teams'>): TeamId[] {
  return (['A', 'B'] as const).filter((team) => teams[team].players.length > 0);
}

/**
 * Las pantallas que van antes de la grabación, en orden. Una alineación vacía no se incluye, ni la
 * portada si va encima del vídeo (`coverOver`).
 */
export function shownScreens(project: Pick<Project, 'presentation' | 'teams'>): ShownScreen[] {
  const { cover, lineup } = project.presentation;
  const screens: ShownScreen[] = [];
  if (cover.enabled && !coverOver(project)) {
    screens.push({ kind: 'cover', durationMs: cover.durationMs });
  }
  if (lineup.enabled && lineupTeams(project).length > 0) {
    screens.push({ kind: 'lineup', durationMs: lineup.durationMs });
  }
  return screens;
}

/** De qué avisar antes de generar el vídeo; no impiden generarlo. */
export function presentationWarnings(project: Pick<Project, 'presentation' | 'teams'>): string[] {
  return project.presentation.lineup.enabled && lineupTeams(project).length === 0
    ? ['La alineación está activada, pero ningún equipo la ha rellenado: no se incluirá en el vídeo.']
    : [];
}

/** Lo que tarda la portada encima del vídeo en aparecer y en desaparecer. */
export const COVER_FADE_MS: Milliseconds = 500;

/** Un intervalo de la grabación: desde `fromMs` hasta `toMs`, sin incluirlo. */
export interface TimeInterval {
  readonly fromMs: Milliseconds;
  readonly toMs: Milliseconds;
}

/** Cuándo se ve la portada encima de la grabación, en tiempos de ella; `null` si no va encima (P4). */
export function coverOver({ presentation }: Pick<Project, 'presentation'>): TimeInterval | null {
  const { cover } = presentation;
  const placement = cover.design?.placement;
  if (!cover.enabled || placement?.kind !== 'over') return null;
  return { fromMs: placement.startMs, toMs: placement.startMs + cover.durationMs };
}

/** Si la portada encima del vídeo pasa del final de la grabación, que dura `videoMs`; impide generarlo. */
export function coverOverProblem(
  project: Pick<Project, 'presentation'>,
  videoMs: Milliseconds,
): string | null {
  const over = coverOver(project);
  if (!over || over.toMs <= videoMs) return null;
  return `La portada encima del vídeo termina en ${formatTime(over.toMs)}, después del final de la grabación (${formatTime(videoMs)}): adelanta su inicio o acórtala.`;
}
