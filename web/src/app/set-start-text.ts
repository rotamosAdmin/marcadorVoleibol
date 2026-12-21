import type { InitialState, Project, Score } from '../domain/project';
import type { SetStart } from '../domain/volleyball-rules';

/** Lo que se da por hecho si no se dice otra cosa: set 1, 0-0 y sin tiempos muertos pedidos. */
export function startsAtBeginning({ setNumber, score, timeouts }: InitialState): boolean {
  const zero = ({ A, B }: Score) => A === 0 && B === 0;
  return setNumber === 1 && zero(score) && zero(timeouts);
}

/** Antes del primer set se puede cambiar el estado inicial desde «Marcador» (D4). */
export function beforeFirstSet({ events }: Pick<Project, 'events'>): boolean {
  return !events.some((event) => event.type === 'set_start');
}

/** Lo indicado en el estado inicial si el vídeo empieza con el set ya en marcha; si no, `null`. */
export function headStartOf(proposal: SetStart | null): Score | null {
  const score = proposal?.score;
  return score && (score.A > 0 || score.B > 0) ? score : null;
}

export interface StartOptions {
  readonly title: string;
  /** «Desde 0-0»; destacado si no hay otro marcador de partida. */
  readonly zero: string;
  /** Desde el marcador de partida, destacado; `null` si es 0-0. */
  readonly headStart: string | null;
  /** El botón discreto de la línea del destacado. */
  readonly toggle: string;
}

/** Los textos de la tarjeta de inicio de set. */
export function startOptions(proposal: SetStart, firstSet: boolean): StartOptions {
  const { setNumber, score } = proposal;
  const head = headStartOf(proposal);
  return {
    title: `Set ${setNumber}`,
    zero: `Empezar el set ${setNumber} desde 0-0`,
    headStart: head && `Empezar el set ${setNumber} desde ${score.A}-${score.B}`,
    toggle: firstSet
      ? 'El vídeo no comienza con el principio del partido'
      : 'Modificar los puntos de partida',
  };
}

/** La confirmación al empezar el primer set con un marcador distinto del indicado. */
export function headStartMismatch(setNumber: number, chosen: Score, expected: Score): string {
  const from = `${chosen.A}-${chosen.B}`;
  return (
    `Vas a empezar el set ${setNumber} desde ${from}, pero en el estado inicial está indicado ` +
    `que el vídeo empieza con ${expected.A}-${expected.B}. El estado inicial pasará a indicar ${from}.`
  );
}

/** El aviso del formato cuando el estado inicial no cabe en el nuevo (D5). */
export function formatBlocked(target: string, reason: string, setsStarted: boolean): string {
  const fix = setsStarted
    ? ''
    : ' Ajústalo antes en Marcador, en «El vídeo no comienza con el principio del partido».';
  return `No se puede cambiar a ${target}. ${reason}${fix}`;
}
