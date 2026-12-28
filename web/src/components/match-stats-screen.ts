import type { LiveTeam } from '../domain/live-match';
import type { MatchShare } from '../domain/match-share';
import { formatDuration, matchTotals, startNote, type RotationRow, type SetStats, type StatsColumn } from '../domain/match-stats';
import type { PerTeam, Score, TeamId } from '../domain/project';
import { readableTextColor } from '../domain/readable-color';
import { element } from '../util/element';
import { backIcon, clockIcon, shareUpIcon, stopwatchIcon } from './icons';

const TEAMS = ['A', 'B'] as const;

/**
 * Pantalla «Estadísticas» (D2): barra con «Volver» y compartir, cabecera con fecha, hora, duración y
 * resultado, y una tarjeta con todos los sets. La cronología de cada set se desliza en horizontal
 * mientras su tanteo final queda fijo. Un set sin datos solo lleva su número y su tanteo. Si se han
 * registrado, cada set lleva sus fallos de saque y su rotación, y «Partido» los suma.
 */
export function matchStatsScreen(share: MatchShare, backHref: string, onShare: () => void): HTMLElement {
  const { sets } = share.stats;
  const totals = matchTotals(sets);
  const withErrors = totals.serviceErrors !== undefined;
  // Con un solo set, lo suyo es lo del partido: se ve abierto y sin repetirlo debajo.
  const single = sets.length === 1;
  const total =
    !single && (totals.serviceErrors || totals.rotation)
      ? element(
          'section',
          { className: 'stats-card stats-total' },
          element('h2', { className: 'stats-set-title' }, 'Partido'),
          ...(totals.serviceErrors ? [serviceErrors(totals.serviceErrors, share)] : []),
          ...rotationTables(totals, share),
        )
      : null;
  return element(
    'section',
    { className: 'stats', ariaLabel: 'Estadísticas del partido' },
    bar(backHref, onShare),
    head(share),
    element('div', { className: 'stats-card' }, ...sets.map((set) => setBlock(set, share, withErrors, single))),
    ...(total ? [total] : []),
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

/** `withErrors`: el partido tiene fallos de saque, y el set dice los suyos aunque sean cero. */
function setBlock(set: SetStats, share: MatchShare, withErrors: boolean, open: boolean): HTMLElement {
  const { teams } = share;
  const title = element(
    'h2',
    { className: 'stats-set-title' },
    `Set ${set.number}`,
    ...(set.durationMs !== null ? [iconText(stopwatchIcon(), formatDuration(set.durationMs), 'Duración')] : []),
    ...(set.startScore ? [element('span', { className: 'stats-start' }, startNote(set.startScore))] : []),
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
  const section = element('section', { className: 'stats-set' }, title, element('div', { className: 'stats-set-body' }, final, strip));
  if (withErrors) section.append(serviceErrors(set.serviceErrors ?? { A: 0, B: 0 }, share));
  const tables = rotationTables(set, share);
  if (tables.length > 0) {
    const summary = element('summary', {}, 'Rotación y saque', element('span', { className: 'visually-hidden' }, `, set ${set.number}`));
    section.append(element('details', { className: 'stats-rotation', open }, summary, ...tables));
  }
  return section;
}

/** «Fallos de saque» y, de cada equipo, su nombre y cuántos en su color. */
function serviceErrors(errors: Score, { teams }: MatchShare): HTMLElement {
  return element(
    'p',
    { className: 'stats-errors' },
    element('span', { className: 'stats-errors-label' }, 'Fallos de saque'),
    ...TEAMS.map((team) =>
      element(
        'span',
        { className: 'stats-errors-team' },
        element('span', { className: 'stats-team' }, teams[team].name),
        scoreBox(String(errors[team]), teams[team].color),
      ),
    ),
  );
}

/** Columnas de la tabla de rotación, agrupadas en «En su rotación» y «Al saque». */
const ROTATION_COLUMNS: readonly { key: keyof RotationRow; label: string; name: string }[] = [
  { key: 'won', label: 'Gan.', name: 'Ganados en su rotación' },
  { key: 'lost', label: 'Perd.', name: 'Perdidos en su rotación' },
  { key: 'serveWon', label: 'Gan.', name: 'Ganados al saque' },
  { key: 'serveLost', label: 'Perd.', name: 'Perdidos al saque' },
  { key: 'bestStreak', label: 'Racha', name: 'Mejor racha al saque' },
  { key: 'serveErrors', label: 'Fallos', name: 'Fallos de saque' },
];

/** Una tabla por equipo con rotación: una fila por dorsal en la posición 1. */
function rotationTables({ rotation }: Pick<SetStats, 'rotation'>, { teams, playerNames }: MatchShare): HTMLElement[] {
  return TEAMS.flatMap((team) => {
    const rows = rotation?.[team];
    if (!rows) return [];
    const { name, color } = teams[team];
    const swatch = element('span', { className: 'stats-swatch', ariaHidden: 'true' });
    swatch.style.background = color;
    const groups = element(
      'tr',
      {},
      element('th', { scope: 'col', rowSpan: 2, className: 'stats-player' }, 'Dorsal'),
      element('th', { scope: 'colgroup', colSpan: 2 }, 'En su rotación'),
      element('th', { scope: 'colgroup', colSpan: 4 }, 'Al saque'),
    );
    const headings = element(
      'tr',
      {},
      ...ROTATION_COLUMNS.map(({ label, name: full }) =>
        element('th', { scope: 'col', abbr: full, ariaLabel: full }, label),
      ),
    );
    const body = rows.map((row) => {
      const playerName = playerNames?.[team].get(row.number);
      return element(
        'tr',
        {},
        element('th', { scope: 'row', className: 'stats-player' }, playerName ? `${row.number} ${playerName}` : String(row.number)),
        ...ROTATION_COLUMNS.map(({ key }) => element('td', {}, String(row[key]))),
      );
    });
    const table = element(
      'table',
      { className: 'stats-rotation-table numeric' },
      element('caption', {}, swatch, name),
      element('thead', {}, groups, headings),
      element('tbody', {}, ...body),
    );
    // Con nombres largos puede no caber: se desliza, también con el teclado.
    return [element('div', { className: 'stats-rotation-scroll', role: 'group', tabIndex: 0, ariaLabel: `Rotación de ${name}` }, table)];
  });
}

/** Una tabla de dos filas, una por equipo: cada columna es un punto, un tiempo muerto o una corrección. */
function timeline(set: SetStats, teams: PerTeam<LiveTeam>): HTMLTableElement {
  const rows = TEAMS.map((team) =>
    element(
      'tr',
      {},
      element('th', { scope: 'row', className: 'visually-hidden' }, teams[team].name),
      ...set.columns.map((column, index) => cell(column, team, teams, index === 0 && set.startScore !== undefined)),
    ),
  );
  return element('table', { className: 'stats-table' }, element('tbody', {}, ...rows));
}

/** `start`: es el tanteo de partida, no una corrección hecha al anotar. */
function cell(column: StatsColumn, team: TeamId, teams: PerTeam<LiveTeam>, start: boolean): HTMLTableCellElement {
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
          {
            className: 'stats-correction numeric',
            ariaLabel: `${start ? 'Tanteo de partida:' : 'Marcador corregido a'} ${column.score[team]}`,
          },
          String(column.score[team]),
        ),
      );
      break;
  }
  return td;
}
