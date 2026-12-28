import type { LiveTeam } from '../domain/live-match';
import { matchEndResult, matchEndTitle } from '../domain/match-end';
import type { PerTeam, Score } from '../domain/project';
import { readableTextColor } from '../domain/readable-color';
import { element } from '../util/element';
import { barChartIcon, shareUpIcon } from './icons';

/**
 * Ventana de fin de partido, al anotar y al seguir: el título, el resultado en grande, los parciales
 * y, debajo, «Estadísticas» y «Compartir». Con `draw`, el título es «Empate».
 */
export function matchEnd(
  teams: PerTeam<LiveTeam>,
  sets: readonly { readonly score: Score }[],
  setsWon: PerTeam<number>,
  statsHref: string,
  onShare: () => void,
  draw = false,
  firstSet = 1,
): HTMLElement {
  const { order, partials } = matchEndResult(setsWon, sets, firstSet);
  const boxes = order.map((team) => {
    const { name, color } = teams[team];
    const box = element(
      'p',
      { className: 'match-end__team' },
      element('span', { className: 'match-end__name' }, name),
      element('strong', { className: 'match-end__won numeric' }, String(setsWon[team])),
    );
    box.style.background = color;
    box.style.color = readableTextColor(color);
    return box;
  });
  // Cada parcial va entero: la línea solo se parte por las barras.
  const line = element('p', { className: 'match-end__partials numeric' });
  partials.forEach((partial, index) => {
    if (index > 0) line.append(' / ');
    line.append(element('span', {}, partial));
  });
  const card = element(
    'div',
    { className: 'match-end__card' },
    element('div', { className: 'match-end__teams' }, ...boxes),
    line,
  );
  const stats = element('a', { className: 'button button--tinted', href: statsHref }, barChartIcon(), 'Estadísticas');
  const share = element('button', { type: 'button', className: 'button button--tinted' }, shareUpIcon(), 'Compartir');
  share.addEventListener('click', onShare);
  return element(
    'section',
    { className: 'match-end', ariaLabel: 'Resultado final' },
    element('h1', { className: 'match-end__title' }, matchEndTitle(draw)),
    card,
    element(
      'div',
      { className: 'match-end__actions' },
      stats,
      share,
    ),
  );
}
