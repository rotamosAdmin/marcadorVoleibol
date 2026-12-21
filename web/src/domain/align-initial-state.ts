// El estado inicial sigue al inicio del primer set (D1 y D2 de `saque-inicial-desde-cronologia`).
import type { InitialState, MatchEvent, Score } from './project';
import { validateSetStart } from './volleyball-rules';

const sameScore = (a: Score, b: Score) => a.A === b.A && a.B === b.B;

/**
 * Devuelve el proyecto con el saque, el marcador y los tiempos muertos del estado inicial tomados
 * del primer inicio de set, o el mismo objeto si no hay nada que cambiar. No alinea si ese inicio es
 * de otro set o su contenido no es válido; nunca toca el número de set ni los sets anteriores.
 */
export function alignInitialState<P extends { readonly initialState: InitialState; readonly events: readonly MatchEvent[] }>(
  project: P,
): P {
  const { initialState, events } = project;
  const start = events.find((event) => event.type === 'set_start');
  if (start?.type !== 'set_start') return project;
  const { payload } = start;
  if (payload.setNumber !== initialState.setNumber) return project;
  if (payload.serving !== 'A' && payload.serving !== 'B') return project;
  if (validateSetStart(payload).length > 0) return project;
  const { serving, score, timeouts } = payload;
  if (
    serving === initialState.serving &&
    sameScore(score, initialState.score) &&
    sameScore(timeouts, initialState.timeouts)
  ) {
    return project;
  }
  return {
    ...project,
    initialState: { ...initialState, serving, score: { ...score }, timeouts: { ...timeouts } },
  };
}
