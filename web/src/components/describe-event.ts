import type { MatchEvent, Project } from '../domain/project';

/** «punto de Leonas», sin el tiempo. */
export function describeEvent(event: MatchEvent, { teams }: Pick<Project, 'teams'>): string {
  switch (event.type) {
    case 'set_start':
      return `inicio del set ${event.payload.setNumber}`;
    case 'point':
      return `punto de ${teams[event.team].name}${event.payload.serviceError ? ' por fallo de saque' : ''}`;
    case 'timeout':
      return `tiempo muerto de ${teams[event.team].name}`;
    case 'serve_change':
      return `saque para ${teams[event.team].name}`;
    case 'score_correction':
      return `corrección a ${event.payload.score.A}-${event.payload.score.B}`;
    case 'lineup':
      return `dorsales de ${teams[event.team].name}`;
    case 'substitution':
      return `cambio de ${teams[event.team].name}: entra el ${event.payload.in} por el ${event.payload.out}`;
    case 'set_end':
      return 'final de set';
    case 'match_end':
      return 'fin del partido';
  }
}
