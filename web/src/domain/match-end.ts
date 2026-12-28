// Lo que enseña la ventana de fin de partido (`resumen-y-estadisticas`, D3): el ganador primero y los
// parciales en ese mismo orden.
import type { PerTeam, Score, TeamId } from './project';

/** Un amistoso terminado con los mismos sets: no hay ganador (D4). */
export function isDraw(finished: boolean, winner: TeamId | null): boolean {
  return finished && winner === null;
}

/** El título de la ventana de fin de partido. */
export function matchEndTitle(draw: boolean): string {
  return draw ? 'Empate' : 'Partido terminado';
}

export interface MatchEnd {
  /** El ganador y, después, el otro equipo; con empate, el local primero. */
  readonly order: readonly [TeamId, TeamId];
  /**
   * Un parcial por set, `25-20`, con los puntos en el orden de los equipos. Si de los primeros no se
   * saben, cada uno lleva su número: «Set 1: sin datos», «Set 2: 25-19».
   */
  readonly partials: readonly string[];
}

export function matchEndResult(
  setsWon: PerTeam<number>,
  sets: readonly { readonly score: Score }[],
  firstSet = 1,
): MatchEnd {
  const order = setsWon.B > setsWon.A ? (['B', 'A'] as const) : (['A', 'B'] as const);
  const scores = sets.map(({ score }) => `${score[order[0]]}-${score[order[1]]}`);
  if (firstSet === 1) return { order, partials: scores };
  const unknown = Array.from({ length: firstSet - 1 }, () => 'sin datos');
  return { order, partials: [...unknown, ...scores].map((partial, index) => `Set ${index + 1}: ${partial}`) };
}
