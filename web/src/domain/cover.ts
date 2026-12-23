// Modelo de la portada por elementos (P1): plantillas y cambios. Funciones puras.
// Las cajas se calculan en unidades de diseño (`INTRO_SIZE`) y se guardan en porcentaje.
import { INTRO_SIZE } from './package-format';
import {
  COVER_DATA_KINDS,
  type CoverBackground,
  type CoverBox,
  type CoverDataKind,
  type CoverDesign,
  type CoverElement,
  type CoverTemplate,
  type Color,
  type MatchInfo,
  type PerTeam,
  type ScoreboardDesign,
  type Team,
  type TeamId,
} from './project';
import { cleanText } from './scoreboard-svg';

const { width: WIDTH, height: HEIGHT } = INTRO_SIZE;

export const COVER_TEMPLATES: readonly CoverTemplate[] = ['classic', 'versus', 'lower-third'];

/** Alto de una línea respecto al tamaño de letra. */
export const LINE = 1.3;
/** Alto de la raya bajo el nombre de un equipo respecto al tamaño de letra. */
export const TEAM_BAR = 0.125;

/** Lo que el dibujo necesita de cada dato del partido. */
export interface CoverData {
  readonly match: MatchInfo;
  readonly teams: PerTeam<Team>;
}

/** Caja en unidades de diseño. */
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function toPercent({ x, y, width, height }: Rect): CoverBox {
  return {
    x: (x / WIDTH) * 100,
    y: (y / HEIGHT) * 100,
    width: (width / WIDTH) * 100,
    height: (height / HEIGHT) * 100,
  };
}

/** En unidades de diseño, entera dentro de la portada (requisito «Mover y ajustar elementos»). */
export function toDesignUnits(box: CoverBox): Rect {
  const clamped = clampBox(box);
  return {
    x: (clamped.x / 100) * WIDTH,
    y: (clamped.y / 100) * HEIGHT,
    width: (clamped.width / 100) * WIDTH,
    height: (clamped.height / 100) * HEIGHT,
  };
}

/** Pegada al borde si se sale; si es más grande que la portada, de su tamaño. */
export function clampBox({ x, y, width, height }: CoverBox): CoverBox {
  const w = Math.min(Math.max(width, 0), 100);
  const h = Math.min(Math.max(height, 0), 100);
  return {
    x: Math.min(Math.max(x, 0), 100 - w),
    y: Math.min(Math.max(y, 0), 100 - h),
    width: w,
    height: h,
  };
}

// --- Datos ---

const joined = (...texts: string[]) => texts.map(cleanText).filter(Boolean).join(' · ');

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]; // prettier-ignore

/** `2026-12-07` → `7 de diciembre de 2026`. Lo que no sea una fecha, tal cual. */
export function formatDate(date: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const month = parts && MONTHS[Number(parts[2]) - 1];
  if (!parts || !month) return date;
  return `${Number(parts[3])} de ${month} de ${parts[1]}`;
}

/** Texto de un elemento; vacío si su dato lo está o si no es de texto. */
export function elementText(
  element: Pick<CoverElement, 'kind' | 'text'>,
  { match, teams }: CoverData,
): string {
  switch (element.kind) {
    case 'competition':
      return joined(match.competition, match.category);
    case 'name':
      return cleanText(match.name);
    case 'team-A':
    case 'team-B':
      return cleanText(teams[teamOf(element.kind)].name);
    case 'versus':
      return 'vs';
    case 'datetime':
      return joined(formatDate(match.date), match.time);
    case 'venue':
      return cleanText(match.venue);
    case 'note':
      return cleanText(match.note);
    case 'text':
      return cleanText(element.text ?? '');
    default:
      return '';
  }
}

/** El color con que se dibuja un elemento si no tiene otro elegido: el que le da el diseño. */
export function defaultElementColor(kind: CoverElement['kind'], { colors }: ScoreboardDesign): Color {
  if (kind === 'band') return colors.primary;
  return kind === 'competition' || kind === 'versus' ? colors.secondary : colors.text;
}

export function teamOf(kind: 'logo-A' | 'logo-B' | 'team-A' | 'team-B'): TeamId {
  return kind.endsWith('A') ? 'A' : 'B';
}

/** Si tiene algo que dibujar: un dato vacío no se ve ni deja hueco. */
export function hasContent(
  element: CoverElement,
  data: CoverData,
  images: CoverDesign['images'],
): boolean {
  switch (element.kind) {
    case 'logo-A':
    case 'logo-B':
      return data.teams[teamOf(element.kind)].logo !== null;
    case 'image':
      return element.image !== undefined && images[element.image] !== undefined;
    case 'band':
      return true;
    default:
      return elementText(element, data) !== '';
  }
}

// --- Plantillas ---

/** Los elementos de la plantilla, todos visibles, en su orden de capas. */
export function templateElements(template: CoverTemplate, data: CoverData): CoverElement[] {
  const rects = template === 'classic' ? classic(data) : template === 'versus' ? VERSUS : LOWER_THIRD;
  return LAYERS[template].map((kind) => ({
    id: kind,
    kind,
    visible: true,
    box: toPercent(rects[kind]!),
    style: STYLES[template][kind] ?? {},
  }));
}

const STYLES: Record<CoverTemplate, Partial<Record<CoverDataKind, CoverElement['style']>>> = {
  classic: { note: { opacity: 0.8 } },
  versus: { note: { opacity: 0.8 } },
  'lower-third': {
    'team-A': { align: 'start' },
    'team-B': { align: 'end' },
    datetime: { align: 'start' },
    venue: { align: 'end' },
    note: { opacity: 0.8 },
    band: { opacity: 0.9 },
  },
};

const LAYERS: Record<CoverTemplate, readonly CoverDataKind[]> = {
  classic: ['competition', 'name', 'logo-A', 'team-A', 'versus', 'logo-B', 'team-B', 'datetime', 'venue', 'note'],
  versus: ['competition', 'name', 'logo-A', 'team-A', 'versus', 'logo-B', 'team-B', 'datetime', 'venue', 'note'],
  'lower-third': [
    'band', 'note', 'competition', 'logo-A', 'team-A', 'versus', 'logo-B', 'team-B', 'name', 'datetime', 'venue',
  ],
}; // prettier-ignore

/** Medidas de la portada de siempre, en unidades de diseño. */
const CLASSIC = {
  margin: 100,
  header: 44,
  name: 104,
  teamName: 64,
  versus: 56,
  details: 48,
  note: 40,
  /** Entre bloques. */
  gap: 40,
  logo: 280,
  /** Entre el escudo y el nombre. */
  logoGap: 24,
  /** Ancho del nombre de cada equipo; queda sitio entre los dos para «vs». */
  teamWidth: 720,
  /** Del centro de la portada al de cada equipo. */
  teamOffset: 460,
  versusWidth: 200,
} as const;

type ClassicRow = CoverDataKind | 'teams';

/** Apilados y centrados en vertical, sin hueco para los datos vacíos, como antes de los elementos. */
function classic(data: CoverData): Partial<Record<CoverDataKind, Rect>> {
  const anyLogo = data.teams.A.logo !== null || data.teams.B.logo !== null;
  const nameHeight = CLASSIC.teamName * (LINE + TEAM_BAR);
  const teamsHeight = anyLogo ? CLASSIC.logo + CLASSIC.logoGap + nameHeight : nameHeight;
  const rows: readonly { readonly kind: ClassicRow; readonly height: number }[] = [
    { kind: 'competition', height: CLASSIC.header * LINE },
    { kind: 'name', height: CLASSIC.name * LINE },
    { kind: 'teams', height: teamsHeight },
    { kind: 'datetime', height: CLASSIC.details * LINE },
    { kind: 'venue', height: CLASSIC.details * LINE },
    { kind: 'note', height: CLASSIC.note * LINE },
  ];
  const filled = (kind: ClassicRow) => kind === 'teams' || elementText({ kind }, data) !== '';

  const tops = (shown: typeof rows) => {
    const height =
      shown.reduce((sum, row) => sum + row.height, 0) + CLASSIC.gap * (shown.length - 1);
    let top = (HEIGHT - height) / 2;
    const result = new Map<ClassicRow, number>();
    for (const row of shown) {
      result.set(row.kind, top);
      top += row.height + CLASSIC.gap;
    }
    return result;
  };
  // Las filas vacías, donde irían si estuvieran todas: así tienen sitio si se rellenan después.
  const all = tops(rows);
  const shown = tops(rows.filter(({ kind }) => filled(kind)));
  const topOf = (kind: ClassicRow) => shown.get(kind) ?? all.get(kind)!;

  const line = (kind: CoverDataKind, size: number): Rect => ({
    x: CLASSIC.margin,
    y: topOf(kind),
    width: WIDTH - 2 * CLASSIC.margin,
    height: size * LINE,
  });
  const teamsTop = topOf('teams');
  const center = (team: TeamId) => WIDTH / 2 + (team === 'A' ? -1 : 1) * CLASSIC.teamOffset;
  const logo = (team: TeamId): Rect => ({
    x: center(team) - CLASSIC.logo / 2,
    y: teamsTop,
    width: CLASSIC.logo,
    height: CLASSIC.logo,
  });
  const name = (team: TeamId): Rect => ({
    x: center(team) - CLASSIC.teamWidth / 2,
    // Sin escudo, el nombre ocupa el centro del bloque.
    y: data.teams[team].logo
      ? teamsTop + CLASSIC.logo + CLASSIC.logoGap
      : teamsTop + (teamsHeight - nameHeight) / 2,
    width: CLASSIC.teamWidth,
    height: nameHeight,
  });
  const versusCenter = anyLogo
    ? teamsTop + CLASSIC.logo / 2
    : teamsTop + (CLASSIC.teamName * LINE) / 2;
  return {
    competition: line('competition', CLASSIC.header),
    name: line('name', CLASSIC.name),
    'logo-A': logo('A'),
    'team-A': name('A'),
    versus: {
      x: (WIDTH - CLASSIC.versusWidth) / 2,
      y: versusCenter - (CLASSIC.versus * LINE) / 2,
      width: CLASSIC.versusWidth,
      height: CLASSIC.versus * LINE,
    },
    'logo-B': logo('B'),
    'team-B': name('B'),
    datetime: line('datetime', CLASSIC.details),
    venue: line('venue', CLASSIC.details),
    note: line('note', CLASSIC.note),
  };
}

/** Escudos grandes a los lados, «vs» en medio y los datos arriba y abajo. */
const VERSUS: Partial<Record<CoverDataKind, Rect>> = {
  competition: { x: 100, y: 70, width: 1720, height: 44 * LINE },
  name: { x: 100, y: 140, width: 1720, height: 88 * LINE },
  'logo-A': { x: 300, y: 320, width: 360, height: 360 },
  'team-A': { x: 120, y: 710, width: 720, height: 64 * (LINE + TEAM_BAR) },
  versus: { x: 840, y: 500 - (96 * LINE) / 2, width: 240, height: 96 * LINE },
  'logo-B': { x: 1260, y: 320, width: 360, height: 360 },
  'team-B': { x: 1080, y: 710, width: 720, height: 64 * (LINE + TEAM_BAR) },
  datetime: { x: 100, y: 850, width: 1720, height: 44 * LINE },
  venue: { x: 100, y: 915, width: 1720, height: 44 * LINE },
  note: { x: 100, y: 985, width: 1720, height: 36 * LINE },
};

/** Una franja abajo, pensada para ir encima del vídeo. */
const LOWER_THIRD: Partial<Record<CoverDataKind, Rect>> = {
  band: { x: 0, y: 740, width: 1920, height: 300 },
  note: { x: 100, y: 670, width: 1720, height: 40 * LINE },
  competition: { x: 300, y: 756, width: 1320, height: 44 * LINE },
  'logo-A': { x: 60, y: 780, width: 220, height: 220 },
  'team-A': { x: 300, y: 820, width: 540, height: 64 * (LINE + TEAM_BAR) },
  versus: { x: 860, y: 829, width: 200, height: 56 * LINE },
  'logo-B': { x: 1640, y: 780, width: 220, height: 220 },
  'team-B': { x: 1080, y: 820, width: 540, height: 64 * (LINE + TEAM_BAR) },
  name: { x: 300, y: 915, width: 1320, height: 44 * LINE },
  datetime: { x: 300, y: 980, width: 650, height: 36 * LINE },
  venue: { x: 970, y: 980, width: 650, height: 36 * LINE },
};

// --- Cambios ---

/** El color de fondo del diseño. */
const DEFAULT_COVER_BACKGROUND: CoverBackground = { kind: 'color' };

/** La portada sin tocar, ya como elementos: de lo que parte el editor la primera vez. */
export function materializeCover(data: CoverData): CoverDesign {
  return {
    template: 'classic',
    placement: { kind: 'before' },
    background: DEFAULT_COVER_BACKGROUND,
    veil: { color: '#000000', opacity: 0 },
    elements: templateElements('classic', data),
    images: {},
  };
}

/**
 * Coloca los elementos de los datos según la plantilla y conserva los añadidos, delante y en su
 * orden. También sirve para «Restablecer». Lo que estaba oculto sigue oculto.
 */
export function applyTemplate(
  design: CoverDesign,
  template: CoverTemplate,
  data: CoverData,
): CoverDesign {
  const hidden = new Set(design.elements.filter(({ visible }) => !visible).map(({ id }) => id));
  const own = templateElements(template, data).map((element) =>
    hidden.has(element.id) ? { ...element, visible: false } : element,
  );
  const added = design.elements.filter(({ kind }) => !isDataKind(kind));
  return { ...design, template, elements: [...own, ...added] };
}

export function isDataKind(kind: CoverElement['kind']): kind is CoverDataKind {
  return (COVER_DATA_KINDS as readonly string[]).includes(kind);
}

/** Quita un elemento y la imagen que usaba, si ya no la usa nadie (P2). */
export function removeCoverElement(design: CoverDesign, id: string): CoverDesign {
  const elements = design.elements.filter((element) => element.id !== id);
  return pruneCoverImages({ ...design, elements });
}

/** Cambia el fondo y olvida la imagen del anterior, si ya no la usa nadie. */
export function setCoverBackground(design: CoverDesign, background: CoverBackground): CoverDesign {
  return pruneCoverImages({ ...design, background });
}

/** Las imágenes que usan los elementos y el fondo. */
export function usedCoverImages({
  elements,
  background,
}: Pick<CoverDesign, 'elements' | 'background'>): Set<string> {
  const used = new Set(elements.flatMap(({ image }) => (image === undefined ? [] : [image])));
  if (background.kind === 'image') used.add(background.image);
  return used;
}

export function pruneCoverImages(design: CoverDesign): CoverDesign {
  const used = usedCoverImages(design);
  const kept = Object.entries(design.images).filter(([id]) => used.has(id));
  if (kept.length === Object.keys(design.images).length) return design;
  return { ...design, images: Object.fromEntries(kept) };
}
