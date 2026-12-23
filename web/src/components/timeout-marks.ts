import { element } from '../util/element';
import { clockIcon } from './icons';

/** Marcas de tiempos muertos: un reloj y un círculo por cada uno permitido, relleno si se ha pedido. */
export function timeoutMarks(taken: number, max: number): Element[] {
  return [
    clockIcon(),
    ...Array.from({ length: max }, (_, index) =>
      element('span', { className: index < taken ? 'live-mark used' : 'live-mark' }),
    ),
  ];
}
