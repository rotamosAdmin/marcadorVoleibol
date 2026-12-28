import type { MatchEventType } from './project';

/** Cómo se llama cada tipo de evento en pantalla. */
export const EVENT_LABELS: Record<MatchEventType, string> = {
  set_start: 'Inicio de set',
  point: 'Punto',
  timeout: 'Tiempo muerto',
  serve_change: 'Cambio de saque',
  score_correction: 'Corrección',
  lineup: 'Dorsales',
  substitution: 'Cambio',
  set_end: 'Final de set',
  match_end: 'Fin del partido',
};
