// Valores propuestos para un evento que se inserta a mano en la cronología. Funciones puras.
import type { NewEvent } from './event-list';
import { currentState } from './match-state';
import type { Project } from './project';
import { proposeSet } from './volleyball-rules';

/** Valores propuestos para cada tipo de evento al insertarlo en `index`. */
export function draftsAt(project: Project, index: number): NewEvent[] {
  const log = { ...project, events: project.events.slice(0, index) };
  const { set, nextSet, setsPlayedBefore } = currentState(log);
  const { bestOf } = project.rules;
  const setNumber = nextSet ?? (bestOf === 'friendly' ? setsPlayedBefore + 2 : bestOf);
  const videoTimeMs = null;
  return [
    { type: 'point', team: 'A', videoTimeMs, payload: {} },
    { type: 'timeout', team: 'A', videoTimeMs, payload: {} },
    { type: 'serve_change', team: set?.serving === 'A' ? 'B' : 'A', videoTimeMs, payload: {} },
    {
      type: 'score_correction',
      videoTimeMs,
      payload: { score: set?.score ?? project.initialState.score },
    },
    { type: 'set_start', videoTimeMs, payload: proposeSet(log, setNumber) },
    { type: 'set_end', videoTimeMs, payload: {} },
    // Solo un amistoso lo termina la persona; en los demás no tendría efecto.
    ...(bestOf === 'friendly' ? [{ type: 'match_end', videoTimeMs, payload: {} } as const] : []),
  ];
}
