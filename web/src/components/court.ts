// El campo visto desde detrás del equipo: la red arriba, las posiciones 4, 3 y 2 delante y 5, 6 y 1 detrás.
import type { CourtPlayer } from '../domain/court-rotation';
import { element } from '../util/element';

/** Posiciones en el orden en que se ven y se leen. */
export const COURT_ORDER = [4, 3, 2, 5, 6, 1] as const;

export function netLine(): HTMLElement {
  return element('p', { className: 'court-net' }, 'Red');
}

/**
 * Un dorsal en su posición. Se destaca a quien saca y se marca con «L» al líbero; lo que la vista da por
 * el sitio y el relleno, los lectores de pantalla lo tienen en texto. `null`, sin dorsales puestos.
 */
export function courtCell<K extends 'button' | 'span'>(
  tag: K,
  position: number,
  player: CourtPlayer | null,
  serving: boolean,
): HTMLElementTagNameMap[K] {
  const hidden = (text: string) => element('span', { className: 'visually-hidden' }, text);
  const libero = player !== null && player.number !== player.starter;
  const serves = player !== null && serving && position === 1;
  const cell = element(tag, {}, hidden(`Posición ${position}: `), player ? String(player.number) : '–');
  cell.className = 'court-cell numeric';
  cell.classList.toggle('court-cell--serving', serves);
  if (libero) cell.append(element('span', { className: 'court-cell__libero', ariaHidden: 'true' }, 'L'), hidden(', líbero'));
  if (serves) cell.append(hidden(', al saque'));
  cell.append(hidden('. '));
  return cell;
}
