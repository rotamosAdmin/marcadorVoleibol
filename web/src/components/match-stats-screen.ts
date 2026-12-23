import type { LiveTeam } from '../domain/live-match';
import type { MatchShare } from '../domain/match-share';
import { formatDuration, type SetStats, type StatsColumn } from '../domain/match-stats';
import type { PerTeam, TeamId } from '../domain/project';
import { readableTextColor } from '../domain/readable-color';
import { element } from '../util/element';
import { backIcon, clockIcon, shareUpIcon, stopwatchIcon } from './icons';

const TEAMS = ['A', 'B'] as const;

/**
 * Pantalla «Estadísticas» (D2): barra con «Volver» y compartir, cabecera con fecha, hora, duración y
 * resultado, y una tarjeta con todos los sets. La cronología de cada set se desliza en horizontal
 * mientras su tanteo final queda fijo. Un set sin datos solo lleva su número y su tanteo.
 */
export function matchStatsScreen(share: MatchShare, backHref: string, onShare: () => void): HTMLElement {
  return element(
    'section',
    { className: 'stats', ariaLabel: 'Estadísticas del partido' },
    bar(backHref, onShare),
    head(share),
    element('div', { className: 'stats-card' }, ...share.stats.sets.map((set) => setBlock(set, share.teams))),
  );
}

function bar(backHref: string, onShare: () => void): HTMLElement {
  const share = element(
    'button',
    { type: 'button', className: 'button button--plain stats-share' },
    shareUpIcon(),
    element('span', { className: 'visually-hidden' }, 'Compartir'),
  );
  share.addEventListener('click', onShare);
  return element(
    'div',
    { className: 'stats-bar' },
    element('a', { className: 'button button--plain stats-back', href: backHref }, backIcon(), 'Volver'),
    element('h1', { className: 'stats-title' }, 'Estadísticas'),
    share,
  );
}

function head({ stats, teams, setsWon, draw, date, time }: MatchShare): HTMLElement {
  const { durationMs } = stats;
  const meta = element('div', { className: 'stats-meta numeric' });
  if (draw) meta.append(element('span', { className: 'stats-draw' }, 'Empate'));
  if (date) meta.append(element('span', {}, date));
  if (time) meta.append(iconText(clockIcon(), time, 'Hora de inicio'));
  if (durationMs !== null) meta.append(iconText(stopwatchIcon(), formatDuration(durationMs), 'Duración'));

  const side = (team: TeamId) => {
    const { name, color } = teams[team];
    // El nombre va en el color del texto: un color oscuro no se leería sobre el fondo oscuro.
    return [element('span', { className: 'stats-team' }, name), scoreBox(String(setsWon[team]), color)];
  };
  const [nameA, boxA] = side('A');
  const [nameB, boxB] = side('B');
  const result = element(
    'p',
    { className: 'stats-result numeric', ariaLabel: `Resultado: ${teams.A.name} ${setsWon.A}, ${teams.B.name} ${setsWon.B}` },
    nameA!,
    boxA!,
    element('span', { ariaHidden: 'true' }, '-'),
    boxB!,
    nameB!,
  );
  return element('div', { className: 'stats-head' }, meta, result);
}

/** Icono y texto; los lectores de pantalla oyen qué dato es. */
function iconText(icon: SVGSVGElement, text: string, label: string): HTMLElement {
  return element(
    'span',
    { className: 'stats-icon-text' },
    icon,
    element('span', { className: 'visually-hidden' }, `${label}: `),
    text,
  );
}

function scoreBox(text: string, color: string, className = ''): HTMLElement {
  const box = element('span', { className: `stats-box numeric ${className}`.trim() }, text);
  box.style.background = color;
  box.style.color = readableTextColor(color);
  return box;
}

function setBlock(set: SetStats, teams: PerTeam<LiveTeam>): HTMLElement {
  const title = element(
    'h2',
    { className: 'stats-set-title' },
    `Set ${set.number}`,
    ...(set.durationMs !== null ? [iconText(stopwatchIcon(), formatDuration(set.durationMs), 'Duración')] : []),
  );
  // Los tanteos finales, uno encima de otro, quedan fuera de la franja que se desliza.
  const final = element(
    'div',
    {
      className: 'stats-final',
      role: 'img',
      ariaLabel: set.score
        ? `Tanteo final: ${teams.A.name} ${set.score.A}, ${teams.B.name} ${set.score.B}`
        : 'Tanteo final desconocido',
    },
    ...TEAMS.map((team) => scoreBox(String(set.score?.[team] ?? ''), teams[team].color, 'stats-box--final')),
  );
  if (set.missing) {
    // Sin otro proyecto que lo tenga: ni duración ni cronología (D4).
    return element(
      'section',
      { className: 'stats-set stats-set--missing' },
      title,
      element('div', { className: 'stats-set-body' }, final, element('p', { className: 'stats-missing' }, 'Sin datos')),
    );
  }
  const strip = element(
    'div',
    {
      className: 'stats-strip',
      role: 'region',
      tabIndex: 0,
      ariaLabel: `Cronología del set ${set.number}`,
    },
    timeline(set, teams),
  );
  return element('section', { className: 'stats-set' }, title, element('div', { className: 'stats-set-body' }, final, strip));
}

/** Una tabla de dos filas, una por equipo: cada columna es un punto, un tiempo muerto o una corrección. */
function timeline(set: SetStats, teams: PerTeam<LiveTeam>): HTMLTableElement {
  const rows = TEAMS.map((team) =>
    element(
      'tr',
      {},
      element('th', { scope: 'row', className: 'visually-hidden' }, teams[team].name),
      ...set.columns.map((column) => cell(column, team, teams)),
    ),
  );
  return element('table', { className: 'stats-table' }, element('tbody', {}, ...rows));
}

function cell(column: StatsColumn, team: TeamId, teams: PerTeam<LiveTeam>): HTMLTableCellElement {
  const td = element('td', {});
  switch (column.kind) {
    case 'point':
      if (column.team === team) td.append(scoreBox(String(column.score), teams[team].color));
      break;
    case 'timeout':
      if (column.team === team) {
        td.classList.add('stats-cell--timeout');
        // Un recuadro del color del equipo, como el de los puntos, para que se lea en claro y en oscuro.
        const clock = element(
          'span',
          { className: 'stats-clock', role: 'img', ariaLabel: `Tiempo muerto de ${teams[team].name}` },
          clockIcon(),
        );
        clock.style.background = teams[team].color;
        clock.style.color = readableTextColor(teams[team].color);
        td.append(clock);
      }
      break;
    case 'correction':
      // Corregir el marcador no es de nadie: el tanteo nuevo, en gris, en las dos filas.
      td.append(
        element(
          'span',
          { className: 'stats-correction numeric', ariaLabel: `Marcador corregido a ${column.score[team]}` },
          String(column.score[team]),
        ),
      );
      break;
  }
  return td;
}
