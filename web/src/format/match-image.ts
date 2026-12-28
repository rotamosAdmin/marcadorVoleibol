// Imagen del partido (`resumen-y-estadisticas`, D5): PNG apaisado, con el tema claro u oscuro de la
// ventana desde la que se comparte (`imagen-con-el-tema`).
// Arriba, la fecha, la duración y el resultado; debajo, una tarjeta con todos los sets completos,
// como en «Estadísticas» pero sin desplazamiento; al pie, el logotipo y «Marcador · Rotamos».
// Se dibuja en `<canvas>` en el dispositivo: no hace falta conexión si el logotipo ya se cargó.
import { SHARE_BRAND, type MatchShare } from '../domain/match-share';
import { formatDuration, startNote, type SetStats, type StatsColumn } from '../domain/match-stats';
import type { TeamId } from '../domain/project';
import { readableTextColor } from '../domain/readable-color';

const TEAMS = ['A', 'B'] as const;
const FONT = '"Inter", system-ui, sans-serif';

export type ImageTheme = 'light' | 'dark';

interface Palette {
  readonly canvas: string;
  readonly surface: string;
  readonly text: string;
  readonly secondary: string;
  readonly tertiary: string;
  readonly separator: string;
  /** El círculo claro tras el logotipo: la flecha es azul marino. */
  readonly logoBackdrop: string;
  /** Contorno del círculo, solo donde el fondo es casi blanco. */
  readonly logoRing: string | null;
}

// Los colores de `.theme-light` y `.theme-dark` de la web (`tokens.css`). El separador es algo más
// marcado que en la web para que se vea en una imagen fija y reducida.
const PALETTES: Readonly<Record<ImageTheme, Palette>> = {
  dark: {
    canvas: '#000000',
    surface: '#1c1c1e',
    text: '#ffffff',
    secondary: 'rgba(235, 235, 245, 0.6)',
    tertiary: 'rgba(235, 235, 245, 0.3)',
    separator: 'rgba(84, 84, 88, 0.65)',
    logoBackdrop: '#ffffff',
    logoRing: null,
  },
  light: {
    canvas: '#f2f2f7',
    surface: '#ffffff',
    text: '#000000',
    secondary: 'rgba(60, 60, 67, 0.6)',
    tertiary: 'rgba(60, 60, 67, 0.3)',
    separator: 'rgba(60, 60, 67, 0.29)',
    logoBackdrop: '#ffffff',
    logoRing: 'rgba(60, 60, 67, 0.29)',
  },
};

const MIN_WIDTH = 1600;
const PAD = 64;
const CARD_PAD = 40;
const HEADER_HEIGHT = 150;
const SET_TITLE = 64;
const ROW = 60;
const BOX = 46;
const CELL = 54;
const FINAL_BOX = 52;
const FINAL_COLUMN = 64;
const STRIP_GAP = 28;
const SET_GAP = 40;
const FOOTER_HEIGHT = 150;
const LOGO = 72;

// Los mismos dibujos que `icons.ts`, en una retícula de 24.
const CLOCK = 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7v5l3 2';
const STOPWATCH = 'M20 13a8 8 0 1 1-16 0a8 8 0 1 1 16 0M12 9v4l2 2M9.5 2h5M12 2v3';

export async function matchImage(share: MatchShare, logo: CanvasImageSource | null, theme: ImageTheme): Promise<Blob> {
  const { stats } = share;
  const palette = PALETTES[theme];
  const longest = Math.max(0, ...stats.sets.map((set) => set.columns.length));
  const width = Math.max(MIN_WIDTH, PAD * 2 + CARD_PAD * 2 + FINAL_COLUMN + STRIP_GAP + longest * CELL);
  const setHeight = SET_TITLE + ROW * 2 + 1;
  const cardHeight = CARD_PAD * 2 + stats.sets.length * setHeight + Math.max(0, stats.sets.length - 1) * SET_GAP;
  const height = PAD + HEADER_HEIGHT + cardHeight + FOOTER_HEIGHT;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('El navegador no permite dibujar la imagen.');
  context.textBaseline = 'middle';
  context.fillStyle = palette.canvas;
  context.fillRect(0, 0, width, height);

  header(context, share, width, palette);

  const cardTop = PAD + HEADER_HEIGHT;
  context.fillStyle = palette.surface;
  roundRect(context, PAD, cardTop, width - PAD * 2, cardHeight, 28);
  context.fill();
  stats.sets.forEach((set, index) => {
    const top = cardTop + CARD_PAD + index * (setHeight + SET_GAP);
    if (index > 0) {
      context.fillStyle = palette.separator;
      context.fillRect(PAD + CARD_PAD, top - SET_GAP / 2, width - (PAD + CARD_PAD) * 2, 2);
    }
    setBlock(context, share, set, PAD + CARD_PAD, top, palette);
  });

  footer(context, logo, width, cardTop + cardHeight, palette);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se ha podido crear la imagen.'))), 'image/png'),
  );
}

/** A la izquierda, fecha, hora y duración; en el centro, `Local [3] - [1] Visitante`. */
function header(
  context: CanvasRenderingContext2D,
  { teams, setsWon, stats, draw, date, time }: MatchShare,
  width: number,
  palette: Palette,
): void {
  const top = PAD;
  let metaRight = PAD;
  if (date) {
    context.font = `700 32px ${FONT}`;
    context.fillStyle = palette.text;
    context.textAlign = 'left';
    context.fillText(date, PAD, top + 20);
    metaRight = PAD + context.measureText(date).width;
  }
  const details: [string, string][] = [];
  if (time) details.push([CLOCK, time]);
  if (stats.durationMs !== null) details.push([STOPWATCH, formatDuration(stats.durationMs)]);
  let x = PAD;
  context.font = `400 28px ${FONT}`;
  for (const [path, text] of details) {
    icon(context, path, x, top + 53, 30, palette.secondary);
    context.fillStyle = palette.secondary;
    context.fillText(text, x + 40, top + 68);
    x += 40 + context.measureText(text).width + 32;
  }
  metaRight = Math.max(metaRight, x);

  // El resultado, centrado en la imagen; los nombres se acortan para no pisar la fecha.
  const nameRoom = Math.max(160, width / 2 - metaRight - 32 - 60 - 24 - 20);
  context.font = `700 36px ${FONT}`;
  const nameA = fit(context, teams.A.name, nameRoom);
  const nameB = fit(context, teams.B.name, nameRoom);
  const middle = top + 44;
  const center = width / 2;
  scoreBox(context, String(setsWon.A), teams.A.color, center - 30 - 64, middle - 32, 64, 40, palette);
  scoreBox(context, String(setsWon.B), teams.B.color, center + 30, middle - 32, 64, 40, palette);
  context.font = `700 36px ${FONT}`;
  context.fillStyle = palette.text;
  context.textAlign = 'center';
  context.fillText('-', center, middle + 2);
  context.textAlign = 'right';
  context.fillText(nameA, center - 30 - 64 - 24, middle + 2);
  context.textAlign = 'left';
  context.fillText(nameB, center + 30 + 64 + 24, middle + 2);
  if (draw) {
    context.font = `700 30px ${FONT}`;
    context.fillStyle = palette.secondary;
    context.textAlign = 'center';
    context.fillText('Empate', center, middle + 56);
  }
}

function setBlock(
  context: CanvasRenderingContext2D,
  { teams }: MatchShare,
  set: SetStats,
  left: number,
  top: number,
  palette: Palette,
): void {
  context.textAlign = 'left';
  context.font = `700 30px ${FONT}`;
  context.fillStyle = palette.text;
  const title = `Set ${set.number}`;
  context.fillText(title, left, top + 22);
  if (set.durationMs !== null) {
    const x = left + context.measureText(title).width + 24;
    icon(context, STOPWATCH, x, top + 6, 30, palette.secondary);
    context.font = `400 28px ${FONT}`;
    context.fillStyle = palette.secondary;
    context.fillText(formatDuration(set.durationMs), x + 40, top + 24);
  }
  if (set.startScore) {
    const x = left + context.measureText(title).width + 24;
    context.font = `400 28px ${FONT}`;
    context.fillStyle = palette.secondary;
    context.fillText(startNote(set.startScore), x, top + 24);
  }

  const rowsTop = top + SET_TITLE;
  // El tanteo final, fijo a la izquierda, uno encima de otro.
  TEAMS.forEach((team, row) => {
    const y = rowsTop + row * (ROW + 1) + (ROW - FINAL_BOX) / 2;
    scoreBox(context, String(set.score?.[team] ?? ''), teams[team].color, left + (FINAL_COLUMN - FINAL_BOX) / 2, y, FINAL_BOX, 28, palette);
  });
  const stripLeft = left + FINAL_COLUMN + STRIP_GAP;
  if (set.missing) {
    // Sin otro proyecto que lo tenga: ni duración ni cronología (D4).
    context.font = `400 28px ${FONT}`;
    context.fillStyle = palette.secondary;
    context.textAlign = 'left';
    context.fillText('Sin datos', stripLeft, rowsTop + ROW);
    return;
  }
  // El filete entre las dos filas.
  context.fillStyle = palette.separator;
  context.fillRect(stripLeft, rowsTop + ROW, Math.max(CELL, set.columns.length * CELL), 1);
  set.columns.forEach((column, index) => {
    TEAMS.forEach((team, row) => {
      const x = stripLeft + index * CELL + (CELL - BOX) / 2;
      const y = rowsTop + row * (ROW + 1) + (ROW - BOX) / 2;
      cell(context, column, team, teams[team].color, x, y, palette);
    });
  });
}

function cell(
  context: CanvasRenderingContext2D,
  column: StatsColumn,
  team: TeamId,
  color: string,
  x: number,
  y: number,
  palette: Palette,
): void {
  switch (column.kind) {
    case 'point':
      if (column.team === team) scoreBox(context, String(column.score), color, x, y, BOX, 24, palette);
      return;
    case 'timeout':
      if (column.team !== team) return;
      scoreBox(context, '', color, x, y, BOX, 24, palette);
      icon(context, CLOCK, x + 8, y + 8, BOX - 16, readableTextColor(color));
      return;
    case 'correction':
      context.font = `400 24px ${FONT}`;
      context.fillStyle = palette.tertiary;
      context.textAlign = 'center';
      context.fillText(String(column.score[team]), x + BOX / 2, y + BOX / 2 + 1);
  }
}

/** Al pie, centrados, el logotipo sobre su círculo blanco y la marca. */
function footer(
  context: CanvasRenderingContext2D,
  logo: CanvasImageSource | null,
  width: number,
  cardBottom: number,
  palette: Palette,
): void {
  const middle = cardBottom + FOOTER_HEIGHT / 2;
  context.font = `700 32px ${FONT}`;
  const textWidth = context.measureText(SHARE_BRAND).width;
  const logoWidth = logo ? LOGO + 20 : 0;
  let x = (width - logoWidth - textWidth) / 2;
  if (logo) {
    context.fillStyle = palette.logoBackdrop;
    context.beginPath();
    context.arc(x + LOGO / 2, middle, LOGO / 2, 0, Math.PI * 2);
    context.fill();
    if (palette.logoRing) {
      context.strokeStyle = palette.logoRing;
      context.lineWidth = 2;
      context.stroke();
    }
    const inset = 8;
    context.drawImage(logo, x + inset, middle - LOGO / 2 + inset, LOGO - inset * 2, LOGO - inset * 2);
    x += logoWidth;
  }
  context.fillStyle = palette.text;
  context.textAlign = 'left';
  context.fillText(SHARE_BRAND, x, middle + 2);
}

/** Recuadro del color del equipo con la cifra en blanco o negro, el que mejor se lea. */
function scoreBox(
  context: CanvasRenderingContext2D,
  text: string,
  color: string,
  x: number,
  y: number,
  size: number,
  fontSize: number,
  palette: Palette,
): void {
  context.fillStyle = color;
  roundRect(context, x, y, size, size, size * 0.2);
  context.fill();
  // El contorno separa un color del fondo de su mismo tono, como en la web.
  context.strokeStyle = palette.tertiary;
  context.lineWidth = 2;
  context.stroke();
  if (!text) return;
  context.font = `700 ${fontSize}px ${FONT}`;
  context.fillStyle = readableTextColor(color);
  context.textAlign = 'center';
  context.fillText(text, x + size / 2, y + size / 2 + 1);
}

function icon(context: CanvasRenderingContext2D, path: string, x: number, y: number, size: number, color: string): void {
  context.save();
  context.translate(x, y);
  context.scale(size / 24, size / 24);
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke(new Path2D(path));
  context.restore();
}

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function fit(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 0 && context.measureText(`${chars.join('').trimEnd()}…`).width > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}
