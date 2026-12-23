// Búsqueda en la cronología por tipo, equipo, set, tiempo o marcador.
import type { MatchStep } from './match-state';
import type { MatchEventType, TeamId } from './project';
import { parseTime } from './video-time';

/** `null` o vacío: no filtra por ese criterio. */
export interface EventFilter {
  readonly type: MatchEventType | null;
  readonly team: TeamId | null;
  readonly setNumber: number | null;
  /** Un marcador (`18-20`) o un tiempo (`18:30`). */
  readonly text: string;
}

type StepMatcher = (step: Pick<MatchStep, 'event' | 'state'>) => boolean;

export interface EventSearch {
  readonly matches: StepMatcher;
  /** Si el texto no se entiende; entonces no filtra por él. */
  readonly error: string;
}

const SCORE = /^(\d{1,3})\s*-\s*(\d{1,3})$/;

export function searchEvents({ type, team, setNumber, text }: EventFilter): EventSearch {
  const byText = textMatcher(text.trim());
  const matches: StepMatcher = (step) =>
    (type === null || step.event.type === type) &&
    (team === null || ('team' in step.event && step.event.team === team)) &&
    (setNumber === null || step.state.set?.setNumber === setNumber) &&
    (typeof byText === 'string' || byText(step));
  return { matches, error: typeof byText === 'string' ? byText : '' };
}

/** Devuelve el motivo si el texto no se entiende. */
function textMatcher(text: string): StepMatcher | string {
  if (!text) return () => true;

  const score = SCORE.exec(text);
  if (score) {
    const [A, B] = [Number(score[1]), Number(score[2])];
    return ({ state }) => state.set?.score.A === A && state.set.score.B === B;
  }

  const time = parseTime(text);
  if (!time.ok) return 'Escribe un tiempo (18:30) o un marcador (18-20).';
  // Sin milisegundos se busca en todo ese segundo, como lo muestra el reproductor.
  const precision = /[.,]/.test(text) ? 1 : 1000;
  return ({ event }) =>
    event.videoTimeMs !== null && event.videoTimeMs - (event.videoTimeMs % precision) === time.ms;
}
