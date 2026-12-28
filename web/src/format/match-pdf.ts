// PDF del partido (`resumen-y-estadisticas`, D5): A4 vertical en blanco, con el título, la fecha,
// el resultado y, por set, su duración y su cronología en tablas de dos filas que no se parten.
import { matchTitle, SHARE_BRAND, SHARE_SITE, type MatchShare } from '../domain/match-share';
import { formatDuration, startNote, type StatsColumn } from '../domain/match-stats';
import type { TeamId } from '../domain/project';
import { readableTextColor } from '../domain/readable-color';
import { A4, fitText, PdfDocument, type PdfPage } from './pdf-writer';

/** El logotipo, ya en JPEG sobre blanco. */
export interface PdfLogo {
  readonly jpeg: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** Columnas de cronología por tabla, como mucho. */
export const COLUMNS_PER_BLOCK = 22;

const TEAMS = ['A', 'B'] as const;
const MARGIN = 40;
const CONTENT_WIDTH = A4.width - MARGIN * 2;
const FOOTER_HEIGHT = 34;
/** Lo más abajo que llega el contenido: debajo va el pie. */
const CONTENT_BOTTOM = A4.height - MARGIN - FOOTER_HEIGHT;

const TEXT = '#000000';
const MUTED = '#6e6e73';
const LINE = '#d1d1d6';
const OUTLINE = '#8e8e93';

const NAME_COLUMN = 118;
const CELL = (CONTENT_WIDTH - NAME_COLUMN) / COLUMNS_PER_BLOCK;
const BOX = 15;
const ROW = 19;
const BLOCK_HEIGHT = ROW * 2 + 1;
const BLOCK_GAP = 8;
const SET_TITLE_HEIGHT = 24;

export function matchPdf(share: MatchShare, logo: PdfLogo | null): Uint8Array<ArrayBuffer> {
  const { teams, stats } = share;
  const document = new PdfDocument(`${SHARE_BRAND}: ${matchTitle(teams)}`);
  const logoName = logo ? document.addJpeg(logo.jpeg, logo.width, logo.height) : null;

  let page = document.addPage();
  let y = MARGIN;
  /** Pasa de página si lo que sigue, de `height` puntos, no cabe entero. */
  const room = (height: number) => {
    if (y + height <= CONTENT_BOTTOM) return;
    page = document.addPage();
    y = MARGIN;
  };

  page.text(SHARE_BRAND, MARGIN, y + 20, { font: 'bold', size: 22 });
  y += 30;
  const meta = [
    ...[share.date, share.time].filter((text) => text !== null),
    ...(stats.durationMs !== null ? [`Duración ${formatDuration(stats.durationMs)}`] : []),
    ...(share.draw ? ['Empate'] : []),
  ];
  if (meta.length > 0) page.text(meta.join(' · '), MARGIN, y + 12, { size: 11, color: MUTED });
  y += 28;

  y = resultTable(page, share, y) + 18;

  for (const set of stats.sets) {
    if (set.missing) {
      // Sin otro proyecto que lo tenga: su resultado ya está en la tabla; aquí, que no hay cronología (D4).
      room(SET_TITLE_HEIGHT);
      page.text(`Set ${set.number}`, MARGIN, y + 13, { font: 'bold', size: 13 });
      page.text('Sin datos', MARGIN + 60, y + 13, { size: 11, color: MUTED });
      y += SET_TITLE_HEIGHT + 10;
      continue;
    }
    const blocks = chunks(set.columns, COLUMNS_PER_BLOCK);
    // El título va con su primera tabla: no se queda solo al pie de una página.
    room(SET_TITLE_HEIGHT + BLOCK_HEIGHT);
    const duration = set.durationMs !== null ? ` · ${formatDuration(set.durationMs)}` : '';
    const start = set.startScore ? ` · ${startNote(set.startScore)}` : '';
    page.text(`Set ${set.number}${duration}${start}`, MARGIN, y + 13, { font: 'bold', size: 13 });
    y += SET_TITLE_HEIGHT;
    blocks.forEach((columns, index) => {
      if (index > 0) room(BLOCK_HEIGHT);
      timelineBlock(page, share, columns, y);
      y += BLOCK_HEIGHT + BLOCK_GAP;
    });
    y += 10;
  }

  // El pie, cuando ya se sabe cuántas páginas hay.
  const { pages } = document;
  pages.forEach((current, index) => footer(current, index + 1, pages.length, logoName));
  return document.toBytes();
}

/** Una tabla con el color, el nombre, los sets ganados y los puntos de cada set. */
function resultTable(page: PdfPage, { teams, setsWon, stats }: MatchShare, top: number): number {
  const setColumn = 38;
  const wonColumn = 44;
  const nameWidth = CONTENT_WIDTH - wonColumn - setColumn * stats.sets.length;
  const right = MARGIN + CONTENT_WIDTH;
  const header = top + 10;
  page.text('Sets', MARGIN + nameWidth + wonColumn / 2, header, { size: 9, color: MUTED, align: 'center' });
  stats.sets.forEach((set, index) => {
    const x = MARGIN + nameWidth + wonColumn + setColumn * (index + 0.5);
    page.text(`Set ${set.number}`, x, header, { size: 9, color: MUTED, align: 'center' });
  });
  let y = top + 16;
  page.line(MARGIN, y, right, y, LINE, 0.75);
  for (const team of TEAMS) {
    const { name, color } = teams[team];
    const middle = y + 13;
    page.rect(MARGIN, middle - 6, 12, 12, { fill: color, stroke: OUTLINE, lineWidth: 0.5 });
    page.text(fitText(name, nameWidth - 26, 12, 'bold'), MARGIN + 20, middle + 4, { font: 'bold', size: 12 });
    page.text(String(setsWon[team]), MARGIN + nameWidth + wonColumn / 2, middle + 5, {
      font: 'bold',
      size: 15,
      align: 'center',
    });
    stats.sets.forEach((set, index) => {
      const won = set.winner === team;
      page.text(String(set.score?.[team] ?? ''), MARGIN + nameWidth + wonColumn + setColumn * (index + 0.5), middle + 4, {
        font: won ? 'bold' : 'regular',
        size: 11,
        color: won ? TEXT : MUTED,
        align: 'center',
      });
    });
    y += 26;
    page.line(MARGIN, y, right, y, LINE, 0.75);
  }
  return y;
}

/** Dos filas, una por equipo: el color y el nombre a la izquierda y una celda por columna. */
function timelineBlock(page: PdfPage, { teams }: MatchShare, columns: readonly StatsColumn[], top: number): void {
  TEAMS.forEach((team, row) => {
    const { name, color } = teams[team];
    const middle = top + ROW * row + ROW / 2 + row;
    page.rect(MARGIN, middle - 4, 8, 8, { fill: color, stroke: OUTLINE, lineWidth: 0.5 });
    page.text(fitText(name, NAME_COLUMN - 20, 9), MARGIN + 13, middle + 3, { size: 9 });
    columns.forEach((column, index) => cell(page, column, team, color, MARGIN + NAME_COLUMN + CELL * (index + 0.5), middle));
  });
  // El filete entre las dos filas.
  page.line(MARGIN + NAME_COLUMN, top + ROW + 0.5, MARGIN + NAME_COLUMN + CELL * columns.length, top + ROW + 0.5, LINE, 0.75);
}

function cell(page: PdfPage, column: StatsColumn, team: TeamId, color: string, cx: number, cy: number): void {
  switch (column.kind) {
    case 'point':
      if (column.team !== team) return;
      teamBox(page, color, cx, cy);
      page.text(String(column.score), cx, cy + 3, { font: 'bold', size: 8, color: readableTextColor(color), align: 'center' });
      return;
    case 'timeout': {
      if (column.team !== team) return;
      teamBox(page, color, cx, cy);
      const ink = readableTextColor(color);
      page.circle(cx, cy, 4.6, { stroke: ink, lineWidth: 1 });
      page.polyline([[cx, cy - 2.8], [cx, cy], [cx + 1.8, cy + 1.2]], ink, 1);
      // El reloj no es texto: «T1» se puede buscar y copiar.
      page.text(`T${column.number}`, cx, cy + 3, { size: 6, align: 'center', invisible: true });
      return;
    }
    case 'correction':
      page.text(String(column.score[team]), cx, cy + 3, { size: 8, color: MUTED, align: 'center' });
  }
}

/** Recuadro del color del equipo; el contorno separa el blanco del papel. */
function teamBox(page: PdfPage, color: string, cx: number, cy: number): void {
  page.rect(cx - BOX / 2, cy - BOX / 2, BOX, BOX, { fill: color, stroke: OUTLINE, lineWidth: 0.4 });
}

function footer(page: PdfPage, number: number, total: number, logo: string | null): void {
  const top = A4.height - MARGIN - FOOTER_HEIGHT + 10;
  const right = MARGIN + CONTENT_WIDTH;
  page.line(MARGIN, top, right, top, LINE, 0.75);
  const middle = top + 14;
  let x = MARGIN;
  if (logo) {
    page.image(logo, x, middle - 9, 18, 18);
    x += 24;
  }
  page.text(SHARE_BRAND, x, middle + 3.5, { font: 'bold', size: 9 });
  page.text(SHARE_SITE, A4.width / 2, middle + 3.5, { size: 9, color: MUTED, align: 'center' });
  page.text(`Página ${number} de ${total}`, right, middle + 3.5, { size: 9, color: MUTED, align: 'right' });
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) result.push(items.slice(start, start + size));
  return result.length > 0 ? result : [[]];
}
