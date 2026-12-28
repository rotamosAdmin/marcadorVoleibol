import type { PerTeam } from '../domain/project';
import type { SetResult } from '../domain/volleyball-rules';
import { element } from '../util/element';

/**
 * Una fila por set terminado, con sus puntos y quién lo ganó. La usan seguir, mientras se juega,
 * e importar por código. `firstSet` es el número del primero de `sets`; los anteriores, de los que no
 * se saben los puntos, salen «Sin datos».
 */
export function setResults(
  sets: readonly Pick<SetResult, 'score' | 'winner'>[],
  teams: PerTeam<{ readonly name: string }>,
  firstSet = 1,
): HTMLUListElement {
  const unknown = Array.from({ length: firstSet - 1 }, (_, index) =>
    element('li', {}, `Set ${index + 1}: `, element('span', { className: 'muted' }, 'Sin datos')),
  );
  const rows = sets.map(({ score, winner }, index) => {
    const points = (team: 'A' | 'B') =>
      element('span', { className: team === winner ? 'set-winner' : 'set-loser' }, String(score[team]));
    return element(
      'li',
      {},
      `Set ${firstSet + index}: `,
      points('A'),
      ' – ',
      points('B'),
      element('span', { className: 'muted' }, ` · ${winner ? teams[winner].name : 'Empate'}`),
    );
  });
  return element('ul', { className: 'set-results numeric' }, ...unknown, ...rows);
}
