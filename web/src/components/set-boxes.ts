import type { LiveTeam } from '../domain/live-match';
import type { PerTeam, TeamId } from '../domain/project';
import { readableTextColor } from '../domain/readable-color';
import { element } from '../util/element';

/**
 * Resultado en sets: un recuadro con el color de cada equipo, en el orden de sus tarjetas. Los
 * lectores de pantalla oyen el nombre de cada equipo con sus sets.
 */
export function setBoxes(
  teams: PerTeam<LiveTeam>,
  setsWon: PerTeam<number>,
  order: readonly TeamId[] = ['A', 'B'],
): HTMLElement {
  const box = element('span', {
    className: 'set-boxes numeric',
    role: 'img',
    ariaLabel: order.map((team) => `${teams[team].name} ${setsWon[team]}`).join(', '),
  });
  for (const team of order) {
    const number = element('span', { className: 'set-box' }, String(setsWon[team]));
    number.style.background = teams[team].color;
    number.style.color = readableTextColor(teams[team].color);
    box.append(number);
  }
  return box;
}
