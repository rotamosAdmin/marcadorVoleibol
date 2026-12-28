// La rotación de un equipo mientras se anota (`rotaciones-en-directo`): dorsales, cambios y
// correcciones. El estado sale siempre de los eventos; aquí solo se añaden. Funciones puras.
import { rotateLineup, rotateLineupBack, substitutionProblem, validateLineup } from './court-rotation';
import { addEvent, liveLog, servingTeam, startNextSet, viewLiveMatch, type LiveMatch } from './live-match';
import { replay } from './match-state';
import type { Lineup, Substitution, TeamId } from './project';

/** De qué equipo se lleva la rotación aquí; `null` si de ninguno. */
export function rotationTeam({ rotation }: LiveMatch): TeamId | null {
  return rotation?.team ?? null;
}

/**
 * Lleva la rotación de ese equipo, o de ninguno. Solo en este dispositivo: no sube la revisión ni
 * borra lo registrado (D4).
 */
export function setRotationTeam(match: LiveMatch, team: TeamId | null): LiveMatch {
  if (rotationTeam(match) === team) return match;
  if (team) return { ...match, rotation: { team } };
  const without = { ...match };
  delete (without as { rotation?: LiveMatch['rotation'] }).rotation;
  return without;
}

/** Los dorsales del equipo en el set en curso; `null` entre sets o si no se han puesto. */
export function currentLineup(match: LiveMatch, team: TeamId): Lineup | null {
  const { phase, state } = viewLiveMatch(match);
  if (phase !== 'playing' && phase !== 'set_won') return null;
  return state.set?.lineups?.[team] ?? null;
}

/**
 * Los dorsales que se proponen al ponerlos: los del último set anterior que los tuvo, tal como
 * estaban antes de su primer punto o, si se pusieron después, como se pusieron.
 */
export function proposedLineup(match: LiveMatch, team: TeamId): Lineup | null {
  let proposed: Lineup | null = null;
  let current: Lineup | null = null;
  let played = false;
  for (const { event, state } of replay(liveLog(match))) {
    if (event.type === 'set_start') {
      proposed = current ?? proposed;
      current = null;
      played = false;
      continue;
    }
    if (event.type === 'point') played = true;
    if (!played || current === null) current = state.set?.lineups?.[team] ?? null;
  }
  // Entre sets, el que acaba de terminar ya es el anterior.
  return viewLiveMatch(match).phase === 'between_sets' ? (current ?? proposed) : proposed;
}

/**
 * Pone o corrige los dorsales. Entre sets empieza además el siguiente, con el saque de quien le toca
 * y la misma hora: «Deshacer» quita las dos cosas de una vez (D6).
 */
export function putLineup(match: LiveMatch, team: TeamId, lineup: Lineup, now = new Date()): LiveMatch {
  if (validateLineup(lineup).length > 0) return match;
  const { phase } = viewLiveMatch(match);
  if (phase === 'between_sets') {
    return addLineup(startNextSet(match, servingTeam(match)!, now), team, lineup, now);
  }
  return phase === 'playing' ? addLineup(match, team, lineup, now) : match;
}

/** Mueve una posición, adelante o atrás, sin tocar el marcador ni el saque. */
export function correctRotation(
  match: LiveMatch,
  team: TeamId,
  direction: 'forward' | 'back',
  now = new Date(),
): LiveMatch {
  const lineup = currentLineup(match, team);
  if (!lineup) return match;
  return putLineup(match, team, direction === 'forward' ? rotateLineup(lineup) : rotateLineupBack(lineup), now);
}

/** Registra un cambio; sin efecto si no se puede hacer (`substitutionProblem`). */
export function makeSubstitution(
  match: LiveMatch,
  team: TeamId,
  substitution: Substitution,
  now = new Date(),
): LiveMatch {
  const lineup = currentLineup(match, team);
  if (!lineup || viewLiveMatch(match).phase !== 'playing' || substitutionProblem(lineup, substitution)) return match;
  return addEvent(match, { type: 'substitution', team, videoTimeMs: null, payload: substitution }, now);
}

/** Dorsales que el equipo ya ha usado en el partido y que no están en el campo ni son el líbero. */
export function benchNumbers(match: LiveMatch, team: TeamId): number[] {
  const lineup = currentLineup(match, team);
  const used = new Set<number>();
  for (const event of match.events) {
    if (event.type === 'lineup' && event.team === team) event.payload.positions.forEach((number) => used.add(number));
    if (event.type === 'substitution' && event.team === team) used.add(event.payload.out).add(event.payload.in);
  }
  return [...used]
    .filter((number) => !lineup?.positions.includes(number) && number !== lineup?.libero)
    .sort((a, b) => a - b);
}

function addLineup(match: LiveMatch, team: TeamId, { positions, libero, liberoFor }: Lineup, now: Date): LiveMatch {
  return addEvent(match, { type: 'lineup', team, videoTimeMs: null, payload: { positions, libero, liberoFor } }, now);
}
