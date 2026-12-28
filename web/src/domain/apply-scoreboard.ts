// Llevar la anotación de un partido importado a un proyecto ya empezado. Funciones puras.
import { DEFAULT_TEAM_NAMES } from './create-project';
import type {
  InitialState,
  MatchEvent,
  PerTeam,
  PreviousSets,
  Project,
  Team,
  TeamId,
} from './project';

export interface ApplyOptions {
  /** El equipo A importado es el B del proyecto, y al revés. */
  readonly swapTeams: boolean;
  /** Traer también nombres, abreviaturas y colores. */
  readonly useTeamNames: boolean;
}

/** Nadie ha puesto todavía nombre a los equipos: se proponen los importados. */
export function hasDefaultTeamNames({ teams }: Project): boolean {
  return teams.A.name === DEFAULT_TEAM_NAMES.A && teams.B.name === DEFAULT_TEAM_NAMES.B;
}

/**
 * El proyecto con los eventos, el estado inicial y las reglas del importado. Todo lo demás (datos
 * del partido, diseño, presentación, vídeo, escudos y alineaciones) es lo que ya tenía.
 */
export function applyScoreboard(
  project: Project,
  imported: Project,
  { swapTeams, useTeamNames }: ApplyOptions,
  now = new Date(),
): Project {
  const source = swapTeams ? swapSides(imported) : imported;
  // Sin el suyo: solo queda el del importado, si lo tiene.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { liveSource: previous, ...kept } = project;
  const team = (id: TeamId): Team => {
    if (!useTeamNames) return project.teams[id];
    const { name, abbreviation, shortName, colors } = source.teams[id];
    return { ...project.teams[id], name, abbreviation, shortName, colors };
  };
  return {
    ...kept,
    updatedAt: now.toISOString(),
    teams: { A: team('A'), B: team('B') },
    rules: source.rules,
    initialState: source.initialState,
    events: source.events,
    ...(source.liveSource && { liveSource: source.liveSource }),
  };
}

/** El mismo partido visto con los equipos cambiados. */
function swapSides(project: Project): Project {
  return {
    ...project,
    teams: swap(project.teams),
    initialState: swapInitialState(project.initialState),
    events: project.events.map(swapEvent),
  };
}

function swap<T>({ A, B }: PerTeam<T>): PerTeam<T> {
  return { A: B, B: A };
}

const other = (team: TeamId): TeamId => (team === 'A' ? 'B' : 'A');

function swapInitialState(state: InitialState): InitialState {
  return {
    ...state,
    previousSets: swapPreviousSets(state.previousSets),
    score: swap(state.score),
    serving: other(state.serving),
    timeouts: swap(state.timeouts),
  };
}

function swapPreviousSets(sets: PreviousSets): PreviousSets {
  return sets.kind === 'results'
    ? { kind: 'results', results: sets.results.map(swap) }
    : { kind: 'won', won: swap(sets.won) };
}

function swapEvent(event: MatchEvent): MatchEvent {
  switch (event.type) {
    case 'point':
    case 'timeout':
    case 'serve_change':
    case 'lineup':
    case 'substitution':
      return { ...event, team: other(event.team) };
    case 'set_start': {
      const { score, serving, timeouts } = event.payload;
      return {
        ...event,
        payload: {
          ...event.payload,
          score: swap(score),
          serving: other(serving),
          timeouts: swap(timeouts),
        },
      };
    }
    case 'score_correction':
      return { ...event, payload: { score: swap(event.payload.score) } };
    case 'set_end':
    case 'match_end':
      return event;
  }
}
