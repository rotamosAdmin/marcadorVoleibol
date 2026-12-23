import type { PerTeam } from '../domain/project';
import type { SetResult } from '../domain/volleyball-rules';
import { element } from '../util/element';

/**
 * Una fila por set terminado, con sus puntos y quién lo ganó. La usan seguir, mientras se juega,
 * e importar por código.
 */
export function setResults(
  sets: readonly Pick<SetResult, 'score' | 'winner'>[],
  teams: PerTeam<{ readonly name: string }>,
): HTMLUListElement {
  const rows = sets.map(({ score, winner }, index) => {
    const points = (team: 'A' | 'B') =>
      element('span', { className: team === winner ? 'set-winner' : 'set-loser' }, String(score[team]));
    return element(
      'li',
      {},
      `Set ${index + 1}: `,
      points('A'),
      ' – ',
      points('B'),
      element('span', { className: 'muted' }, ` · ${winner ? teams[winner].name : 'Empate'}`),
    );
  });
  return element('ul', { className: 'set-results numeric' }, ...rows);
}
