// Dibujo del marcador: la misma imagen para la vista previa y para el vídeo (D1, D2). Función pura.
//
// Solo usa rectángulos, textos e imágenes embebidas, que el navegador y resvg dibujan igual. En el
// navegador debe insertarse en la página: dentro de un <img> no tendría acceso a las tipografías.
import { initialMatchState, replay, type MatchLog, type MatchState } from './match-state';
import type {
  Color,
  FontFamily,
  HorizontalAnchor,
  PerTeam,
  Score,
  ScoreboardDesign,
  Team,
  TeamId,
  TeamLogo,
  VerticalAnchor,
} from './project';
import { leader, setRules, type SetResult } from './volleyball-rules';

/** Lo que cambia en el marcador durante el partido. */
export interface ScoreboardState {
  readonly score: Score;
  readonly setsWon: Score;
  readonly serving: TeamId;
  /** Tiempos muertos pedidos en el set y máximo por equipo. */
  readonly timeouts: Score;
  readonly maxTimeouts: number;
  /** Equipo que nombra el letrero de tiempo muerto; `null` si no se ve. */
  readonly timeoutNotice: TeamId | null;
  /** Sets anteriores al actual, en orden. */
  readonly resultsBefore: readonly SetResult[];
  /** Ganador del partido si ha terminado; `draw` si un amistoso ha terminado en empate (D4). */
  readonly matchEnd: MatchEnd;
}

export type MatchEnd = TeamId | 'draw' | null;

/** Lo que más llega a verse en un proyecto: el sitio que reservan todas sus imágenes. */
export interface ScoreboardSlots {
  /** Marcas de tiempos muertos por equipo. */
  readonly marks: number;
  /** Resultados de sets anteriores, sin el último del partido. */
  readonly results: number;
  /** El partido llega a terminar. */
  readonly matchEnd: boolean;
}

/** Ancho de un texto en negrita, en proporción al tamaño de letra. */
export type TextMeasurer = (text: string, fontFamily: FontFamily) => number;

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ScoreboardDrawing {
  readonly svg: string;
  /** En unidades de diseño. No depende del estado: todas las imágenes de un diseño miden igual. */
  readonly width: number;
  readonly height: number;
  /**
   * El marcador dentro de la imagen, que puede incluir además la franja del letrero y el sitio de
   * los resultados que aún no se ven.
   */
  readonly board: Box;
}

/** Altura de las mayúsculas y las cifras respecto al tamaño de letra; es la de cada archivo. */
export const CAP_HEIGHT: Record<FontFamily, number> = {
  Inter: 0.728,
  Oswald: 0.81,
  'Barlow Condensed': 0.7,
  Rajdhani: 0.643,
};

/** Hueco entre los elementos de una celda y hasta sus lados. */
const PADDING = 12;
const PADDING_Y = 8;
/** Ancho máximo del nombre y lado de la marca de saque, respecto al tamaño de letra del nombre. */
const NAME_MAX_WIDTH = 10;
const SERVE_SIZE = 0.4;
/** Lo que bajan de la línea base letras como la «g», respecto al tamaño de letra. */
const DESCENDER = 0.2;
/** Tamaño de los sets ganados respecto al de los puntos. */
const SETS_SIZE = 0.75;
/** Lado máximo de las marcas de tiempos muertos y letra del letrero, respecto a la del nombre. */
const MARK_SIZE = 0.28;
const NOTICE_SIZE = 0.7;
/** Hueco sobre las marcas y entre el marcador y el letrero. */
const MARKS_GAP = 4;
const NOTICE_GAP = 8;
const MARK_OFF_OPACITY = 0.3;
/** Cifras de los sets anteriores, respecto a las de los puntos. */
const RESULT_SIZE = 0.6;
/** Recuadro y huecos de un resultado, respecto a sus cifras. */
const RESULT_PADDING = 0.2;
const RESULT_HEIGHT = 1.1;
const RESULT_MARGIN = 0.1;
const DASH_WIDTH = 0.7;
const PAIR_GAP = 1.4;
const STRIP_PADDING = 4;
const LOSER_OPACITY = 0.55;
/** Acabado televisivo (D8): brillo arriba, sombra abajo y filete interior de cada placa. */
const GLOSS_OPACITY = 0.08;
const SHADE_OPACITY = 0.1;
const EDGE_INSET = 0.5;
const EDGE_WIDTH = 0.5;
const EDGE_OPACITY = 0.18;
/** Lo que se desvían los cálculos con decimales. */
const ROUNDING = 1e-6;

const TEAM_IDS = ['A', 'B'] as const;

/** Lo que muestra el marcador en un momento. Antes del primer set, el estado inicial. */
export function scoreboardState(
  { rules, initialState }: Pick<MatchLog, 'rules' | 'initialState'>,
  state: MatchState,
  timeoutNotice: TeamId | null = null,
): ScoreboardState {
  const { set, setsWon, resultsBefore } = state;
  const { score, serving, timeouts } = set ?? initialState;
  const { maxTimeouts } = set?.rules ?? setRules(rules, initialState.setNumber)!;
  const matchEnd = matchEndOf(state);
  return { score, setsWon, serving, timeouts, maxTimeouts, timeoutNotice, resultsBefore, matchEnd };
}

/**
 * Solo lo termina un set que se ha visto terminar: no, los sets indicados como anteriores (F1). Un
 * amistoso, desde su `match_end`, que siempre sigue a un set cerrado (D4).
 */
function matchEndOf({ finished, setResult, matchWinner }: MatchState): MatchEnd {
  if (!finished || !setResult) return null;
  return matchWinner ?? 'draw';
}

/** El mayor máximo de tiempos muertos de un proyecto: las marcas a las que hay que dejar sitio. */
export function mostTimeouts({ rules, events }: Pick<MatchLog, 'rules' | 'events'>): number {
  const started = events.flatMap((event) => (event.type === 'set_start' ? [event.payload] : []));
  return Math.max(0, ...[...rules.sets, ...started].map(({ maxTimeouts }) => maxTimeouts));
}

export function scoreboardSlots(log: MatchLog): ScoreboardSlots {
  const steps = replay(log);
  // Los resultados solo se acumulan: el último estado es el que más tiene.
  const { resultsBefore } = steps.at(-1)?.state ?? initialMatchState(log);
  return {
    marks: mostTimeouts(log),
    results: resultsBefore.length,
    // Aunque luego se corrija: hasta entonces se ve.
    matchEnd: steps.some(({ state }) => matchEndOf(state) !== null),
  };
}

/**
 * Los escudos deben venir ya reducidos; ver `withScoreboardLogos`. Con los mismos `slots` la imagen
 * mide siempre igual (E6); el marcador se pega al lado de su anclaje y el resto es transparente (S2).
 */
export function drawScoreboard(
  design: ScoreboardDesign,
  teams: PerTeam<Team>,
  state: ScoreboardState,
  measure: TextMeasurer,
  slots: ScoreboardSlots,
): ScoreboardDrawing {
  const { previousSets, timeoutNotice } = design.visible;
  const results = previousSets ? state.resultsBefore : [];
  // Terminado el partido se ve el resultado de todos los sets, tenga o no activada la opción (G1).
  const atEnd = previousSets ? design : withPreviousSets(design);
  const padded = (list: readonly SetResult[]) => [
    ...list,
    ...Array<SetResult>(Math.max(0, slots.results - list.length)).fill(BLANK_RESULT),
  ];
  const build = (earlier: readonly SetResult[], matchEnd: MatchEnd) => {
    // Terminado el partido, el último set pasa a verse como los demás (U1).
    // Un amistoso en empate puede acabar con un set ganado o empatado (D4).
    const winner = matchEnd === 'draw' ? leader(state.score) : matchEnd;
    const last = matchEnd ? [{ score: state.score, winner }] : [];
    const shown = { ...state, results: [...earlier, ...last], matchEnd };
    return buildBoard(matchEnd ? atEnd : design, teams, shown, measure, slots);
  };

  // Al terminar el partido puede crecer: la imagen mide lo que el mayor de los dos (F2).
  const all = previousSets ? padded(results) : [];
  const largest = [
    build(all, null),
    slots.matchEnd ? build(padded(state.resultsBefore), 'A') : null,
  ].filter((board) => board !== null);
  if (largest.length === 0) return wrap(1, 1, '');
  const width = Math.max(...largest.map((board) => board.width));
  const boardHeight = Math.max(...largest.map((board) => board.height));
  const board = build(state.matchEnd ? state.resultsBefore : results, state.matchEnd);

  const [vertical, horizontal] = design.position.anchor.split('-') as [
    VerticalAnchor,
    HorizontalAnchor,
  ];
  // La franja del letrero se reserva aunque no se vea, para que el marcador no se mueva (E3).
  const band = timeoutNotice || slots.matchEnd ? noticeHeight(design) + NOTICE_GAP : 0;
  const height = boardHeight + band * (vertical === 'middle' ? 2 : 1);
  const firstTop = vertical === 'top' ? 0 : band;
  // Solo puede faltar si lo único visible son resultados o el final, y aún no los hay.
  if (!board) return wrap(width, height, '', { left: 0, top: firstTop, width, height: boardHeight });

  const left = before(horizontal, width - board.width);
  const top = firstTop + before(vertical, boardHeight - board.height);
  const scoreboard = tag('g', { opacity: design.opacity }, board.draw(left, top));
  const noticeTop = vertical === 'bottom' ? top - band : top + board.height + NOTICE_GAP;
  const shown = noticeOf(design, teams, state);
  const notice = shown
    ? drawNotice(design, shown.text, shown.team, left, noticeTop, board.width, measure)
    : '';
  return wrap(width, height, scoreboard + notice, {
    left,
    top,
    width: board.width,
    height: board.height,
  });
}

/** El mismo diseño con los sets anteriores a la vista: así se dibuja el partido terminado. */
function withPreviousSets(design: ScoreboardDesign): ScoreboardDesign {
  return { ...design, visible: { ...design.visible, previousSets: true } };
}

const BLANK_RESULT: SetResult = { score: { A: 0, B: 0 }, winner: 'A' };

/** Lo que queda antes del marcador de un espacio libre. */
function before(anchor: VerticalAnchor | HorizontalAnchor, free: number): number {
  if (anchor === 'left' || anchor === 'top') return 0;
  return anchor === 'right' || anchor === 'bottom' ? free : free / 2;
}

interface Board {
  readonly width: number;
  readonly height: number;
  readonly rowHeight: number;
  /** Cifras de los sets anteriores en el horizontal. */
  readonly resultSize: number;
  readonly draw: (left: number, top: number) => string;
}

interface BoardState extends Omit<ScoreboardState, 'resultsBefore'> {
  /** Los que se ven. */
  readonly results: readonly SetResult[];
}

/** Con los sets anteriores a la vista, al terminar el partido no se ven los puntos (U2). */
function hidesScore({ visible }: ScoreboardDesign, { matchEnd }: BoardState): boolean {
  return visible.previousSets && matchEnd !== null;
}

/** El marcador sin letrero; `null` si no hay nada que mostrar. */
function buildBoard(
  design: ScoreboardDesign,
  teams: PerTeam<Team>,
  state: BoardState,
  measure: TextMeasurer,
  slots: ScoreboardSlots,
): Board | null {
  const rows = layOut(design, teams, state, measure, slots.marks).filter((row) => row.length > 0);
  const inStrip = design.layout === 'horizontal' ? state.results : [];
  if (rows.length === 0 && inStrip.length === 0) return null;

  // Como estaba justo antes de terminar el partido, para que nada cambie de tamaño (U3).
  const unfinished = { ...state, results: state.results.slice(0, -1), matchEnd: null };
  const ended = hidesScore(design, state);
  const usual = ended ? buildBoard(design, teams, unfinished, measure, slots) : null;

  const { border, radius, gap } = design;
  const inset = border.width + gap;
  const cells = rows.flat();
  const hosts = cells.filter((cell) => cell.marks !== null);
  const markSide = Math.min(
    design.sizes.name * MARK_SIZE,
    ...hosts.map((cell) => cell.marks!.space / marksWidth(slots.marks, 1)),
  );
  const marksStrip = hosts.length > 0 ? MARKS_GAP + markSide : 0;
  // El escudo sube para quedar, con sus marcas, centrado; el resto no se mueve del centro.
  const lift = marksStrip / 2;
  // Las marcas de los dos equipos van a la misma altura, bajo el que más baje.
  const marksTop =
    MARKS_GAP +
    Math.max(...hosts.map(({ marks }) => marks!.below - (marks!.lifted ? lift : 0)));
  const marksBottom = hosts.length > 0 ? marksTop + markSide : 0;
  const ownRowHeight =
    Math.max(marksBottom * 2, ...cells.map((cell) => cell.height)) + PADDING_Y * 2;
  const rowHeight = Math.max(ownRowHeight, usual?.rowHeight ?? 0);
  const rowWidth = (row: readonly Cell[]) =>
    row.reduce((sum, cell) => sum + cell.width, gap * (row.length - 1));
  const rowsHeight = rows.length * (rowHeight + gap) - gap;

  // Al terminar, el «-» entre los sets ganados necesita un hueco mínimo (D2).
  const dashSize = design.sizes.score * SETS_SIZE;
  const dashed = design.layout === 'horizontal' && state.matchEnd !== null && separates(rows[0] ?? []);
  const dashExtra = dashed ? Math.max(0, dashSize * DASH_WIDTH + PADDING * 2 - gap) : 0;
  const bareWidth = Math.ceil(Math.max(...rows.map(rowWidth)) + inset * 2);
  const rowsWidth = bareWidth + Math.ceil(dashExtra);
  let width = rowsWidth;
  let height = Math.ceil(rowsHeight + inset * 2);
  let resultSize = design.sizes.score * RESULT_SIZE;
  const heightFor = (size: number) => Math.ceil(rowsHeight + inset * 2 + gap + stripHeight(size));
  const widthOf = (count: number) => pairsWidth(count, resultSize, design, measure);
  const sidesFor = (boardWidth: number) =>
    Math.max(
      inset + STRIP_PADDING,
      cornerInset(radius, boardWidth, heightFor(resultSize), inset + STRIP_PADDING),
    );
  if (usual) {
    resultSize = usual.resultSize;
  } else if (design.layout === 'horizontal' && design.visible.previousSets && !ended) {
    // Sin nada más, no hay un ancho al que ajustarse.
    if (rows.length === 0) width = Math.ceil(widthOf(inStrip.length) + (inset + PADDING) * 2);
    // Con el tamaño para todos los que llegue a haber, para que no encojan al añadirse.
    const most = Math.max(slots.results + (slots.matchEnd ? 1 : 0), inStrip.length);
    const count = rows.length === 0 ? inStrip.length : most;
    if (count > 0) {
      resultSize *= Math.min(1, Math.max(1, width - sidesFor(width) * 2) / widthOf(count));
    }
  }
  if (inStrip.length > 0) {
    if (ended) {
      // Sin los puntos, la fila puede ser más estrecha que los resultados.
      const needed = widthOf(inStrip.length) + sidesFor(Infinity) * 2;
      width = Math.max(width, Math.ceil(needed - ROUNDING));
    }
    height = heightFor(resultSize);
  }

  const draw = (left: number, top: number) => {
    const background = { x: left, y: top, width, height, rx: radius };
    const parts = [
      tag('rect', { ...background, fill: design.colors.background }),
      finishOf(design, background),
    ];
    // Esquinas concéntricas con las del fondo.
    const cellRadius = Math.max(0, radius - inset);
    rows.forEach((row, index) => {
      const y = top + inset + index * (rowHeight + gap);
      const center = y + rowHeight / 2;
      let x = left + inset;
      let team: TeamId = 'A';
      for (const cell of row) {
        if (cell.team !== team) {
          // Si los resultados ocupan más que la fila, lo que sobra queda entre los dos equipos.
          if (design.layout === 'horizontal') {
            const hole = gap + width - bareWidth;
            // El «-» va en el centro del hueco entre los sets ganados, sea cual sea su ancho (D1, D3).
            if (dashed) {
              parts.push(
                label('-', x - gap + hole / 2, center, dashSize, design.fontFamily, design.colors.text, 'middle', LOSER_OPACITY),
              );
            }
            x += width - bareWidth;
          }
          team = cell.team;
        }
        if (cell.fill !== null) {
          const box = { x, y, width: cell.width, height: rowHeight, rx: cellRadius };
          parts.push(tag('rect', { ...box, fill: cell.fill }), finishOf(design, box));
        }
        parts.push(cell.draw(x, center, lift));
        // Terminado el partido, las marcas conservan su sitio pero ya no se dibujan (D2).
        if (cell.marks && state.matchEnd === null) {
          parts.push(drawMarks(cell.marks, state, x, center + marksTop, markSide));
        }
        x += cell.width + gap;
      }
    });
    if (inStrip.length > 0) {
      const centerY = top + inset + rowsHeight + gap + stripHeight(resultSize) / 2;
      parts.push(drawPairs(inStrip, left + width / 2, centerY, resultSize, design, teams, measure));
    }
    if (border.width > 0) {
      const half = border.width / 2;
      parts.push(
        tag('rect', {
          x: left + half,
          y: top + half,
          width: width - border.width,
          height: height - border.width,
          rx: Math.max(0, radius - half),
          fill: 'none',
          stroke: border.color,
          'stroke-width': border.width,
        }),
      );
    }
    return parts.join('');
  };
  return { width, height, rowHeight, resultSize, draw };
}

/** Si la fila tiene los sets ganados de los dos equipos, uno junto al otro, para separarlos (D4). */
function separates(row: readonly Cell[]): boolean {
  const first = row.findIndex((cell) => cell.team === 'B');
  return first > 0 && row[first - 1]!.team === 'A';
}

// --- Acabado televisivo (D8) ---

interface Plate {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx: number;
}

/**
 * Lo que se dibuja sobre una placa con el acabado televisivo; nada con el plano. Sin degradados ni
 * recortes, que `safe_svg.py` no admite: cada mitad es la unión de un rectángulo con las esquinas de
 * la placa y una franja recta, en un grupo para que la opacidad no se sume donde se solapan.
 */
function finishOf(design: ScoreboardDesign, plate: Plate): string {
  if (design.finish !== 'broadcast' || plate.width <= 0 || plate.height <= 0) return '';
  const { x, y, width, height } = plate;
  // Como en SVG, cada radio se limita por su cuenta.
  const rx = Math.min(plate.rx, width / 2);
  const ry = Math.min(plate.rx, height / 2);
  const half = height / 2;
  // Si el radio pasa de un cuarto del alto, las dos mitades se solapan en el centro: queda un tono
  // intermedio, como en un degradado.
  const halfOf = (top: boolean, fill: Color, opacity: number) => {
    const corners =
      ry > 0
        ? tag('rect', { x, y: top ? y : y + height - ry * 2, width, height: ry * 2, rx, ry, fill })
        : '';
    const band = half - ry;
    const straight =
      band > 0
        ? tag('rect', { x, y: top ? y + ry : y + half, width, height: band, fill })
        : '';
    return tag('g', { opacity }, corners + straight);
  };
  const edge =
    width > EDGE_INSET * 2 && height > EDGE_INSET * 2
      ? tag('rect', {
          x: x + EDGE_INSET,
          y: y + EDGE_INSET,
          width: width - EDGE_INSET * 2,
          height: height - EDGE_INSET * 2,
          rx: Math.max(0, rx - EDGE_INSET),
          ry: Math.max(0, ry - EDGE_INSET),
          fill: 'none',
          stroke: '#ffffff',
          'stroke-width': EDGE_WIDTH,
          opacity: EDGE_OPACITY,
        })
      : '';
  return (
    halfOf(true, '#ffffff', GLOSS_OPACITY) + halfOf(false, '#000000', SHADE_OPACITY) + edge
  );
}

// --- Sets anteriores (S3) ---

/** Hueco de dos cifras. */
function resultSlot(size: number, { fontFamily }: ScoreboardDesign, measure: TextMeasurer): number {
  return digitWidth(fontFamily, measure) * 2 * size;
}

function resultWidth(size: number, design: ScoreboardDesign, measure: TextMeasurer): number {
  return resultSlot(size, design, measure) + size * RESULT_PADDING * 2;
}

/** Los puntos de un equipo en un set, en un recuadro si lo ganó y atenuados si no. */
function drawResult(
  id: TeamId,
  { score, winner }: SetResult,
  centerX: number,
  centerY: number,
  size: number,
  design: ScoreboardDesign,
  teams: PerTeam<Team>,
  measure: TextMeasurer,
): string {
  const { fontFamily, radius } = design;
  const text = String(score[id]);
  const fitted = fit(size, resultSlot(size, design, measure), measure(text, fontFamily));
  const number = (color: Color, opacity?: number) =>
    label(text, centerX, centerY, fitted, fontFamily, color, 'middle', opacity);
  if (id !== winner) return number(design.colors.text, LOSER_OPACITY);

  const { primary, text: color } = colorsOf(design, teams[id]);
  const width = resultWidth(size, design, measure);
  const height = size * RESULT_HEIGHT;
  const box = { x: centerX - width / 2, y: centerY - height / 2, width, height };
  return tag('rect', { ...box, rx: Math.min(radius, height / 4), fill: primary }) + number(color);
}

/** Ancho de las parejas «A-B» del horizontal. */
function pairsWidth(
  count: number,
  size: number,
  design: ScoreboardDesign,
  measure: TextMeasurer,
): number {
  const pair = resultWidth(size, design, measure) * 2 + size * DASH_WIDTH;
  return pair * count + size * PAIR_GAP * (count - 1);
}

function stripHeight(size: number): number {
  return size * RESULT_HEIGHT + STRIP_PADDING * 2;
}

function drawPairs(
  results: readonly SetResult[],
  centerX: number,
  centerY: number,
  size: number,
  design: ScoreboardDesign,
  teams: PerTeam<Team>,
  measure: TextMeasurer,
): string {
  const pair = pairsWidth(1, size, design, measure);
  const fromDash = (resultWidth(size, design, measure) + size * DASH_WIDTH) / 2;
  const first = centerX - pairsWidth(results.length, size, design, measure) / 2 + pair / 2;
  return results
    .map((result, index) => {
      const x = first + index * (pair + size * PAIR_GAP);
      const number = (id: TeamId, at: number) =>
        drawResult(id, result, at, centerY, size, design, teams, measure);
      const { fontFamily, colors } = design;
      return (
        number('A', x - fromDash) +
        label('-', x, centerY, size, fontFamily, colors.text, 'middle', LOSER_OPACITY) +
        number('B', x + fromDash)
      );
    })
    .join('');
}

/** Lo que se come de cada lado una esquina redondeada, a esa distancia del borde inferior. */
function cornerInset(radius: number, width: number, height: number, distance: number): number {
  // Como en SVG, cada radio se limita por su cuenta.
  const rx = Math.min(radius, width / 2);
  const ry = Math.min(radius, height / 2);
  if (distance >= ry) return 0;
  return rx * (1 - Math.sqrt(1 - (1 - distance / ry) ** 2));
}

// --- Tiempos muertos y letrero ---

/** Ancho de una fila de marcas, con medio lado entre ellas. */
function marksWidth(count: number, side: number): number {
  return side * (count + (count - 1) * 0.5);
}

/** `x` es el borde izquierdo de la celda e `y`, el superior de las marcas. */
function drawMarks(
  { team, color, center }: Marks,
  state: BoardState,
  x: number,
  y: number,
  side: number,
): string {
  const { maxTimeouts } = state;
  const left = center - marksWidth(maxTimeouts, side) / 2;
  return Array.from({ length: maxTimeouts }, (_, index) =>
    tag('rect', {
      x: x + left + index * side * 1.5,
      y,
      width: side,
      height: side,
      fill: color,
      ...(index >= state.timeouts[team] && { opacity: MARK_OFF_OPACITY }),
    }),
  ).join('');
}

function noticeHeight({ sizes }: ScoreboardDesign): number {
  return Math.ceil(sizes.name * NOTICE_SIZE * 1.6);
}

/** El del final del partido se ve aunque el diseño oculte el de tiempo muerto (F4). */
function noticeOf(
  design: ScoreboardDesign,
  teams: PerTeam<Team>,
  { matchEnd, timeoutNotice }: ScoreboardState,
): { readonly text: string; readonly team: Team | null } | null {
  // Con empate, con los colores generales del diseño (D4).
  if (matchEnd) return { text: 'FIN DEL PARTIDO', team: matchEnd === 'draw' ? null : teams[matchEnd] };
  if (!design.visible.timeoutNotice || !timeoutNotice) return null;
  const team = teams[timeoutNotice];
  return { text: `TIEMPO MUERTO · ${scoreboardName(team, design)}`, team };
}

/** Del ancho del marcador; si el texto no cabe, se reduce. */
function drawNotice(
  design: ScoreboardDesign,
  text: string,
  team: Team | null,
  x: number,
  y: number,
  width: number,
  measure: TextMeasurer,
): string {
  const { fontFamily, radius } = design;
  const { primary, text: color } = team ? colorsOf(design, team) : design.colors;
  const height = noticeHeight(design);
  const padding = Math.min(PADDING, width / 10);
  const size = fit(
    design.sizes.name * NOTICE_SIZE,
    width - padding * 2,
    measure(text, fontFamily),
  );
  return (
    tag('rect', { x, y, width, height, rx: Math.min(radius, height / 2), fill: primary }) +
    label(text, x + width / 2, y + height / 2, size, fontFamily, color, 'middle')
  );
}

// --- Distribución ---

interface Item {
  readonly width: number;
  readonly height: number;
  readonly draw: (x: number, centerY: number) => string;
  /** Lo que las marcas pueden tener encima. */
  readonly anchor?: Anchor;
}

interface Anchor {
  /** Centro, desde la izquierda, y ancho. */
  readonly center: number;
  readonly width: number;
  /** Lo que baja desde el centro de la fila. */
  readonly below: number;
  /** Sube para quedar centrado junto con las marcas. */
  readonly lifted?: boolean;
}

interface Marks {
  readonly team: TeamId;
  readonly color: Color;
  /** Centro del grupo, desde la izquierda de la celda, y ancho en el que tiene que caber. */
  readonly center: number;
  readonly space: number;
  /** De lo que tienen encima; ver `Anchor`. */
  readonly below: number;
  readonly lifted: boolean;
}

interface Cell extends Omit<Item, 'draw' | 'anchor'> {
  readonly team: TeamId;
  /** `lift`: lo que sube el escudo. */
  readonly draw: (x: number, centerY: number, lift: number) => string;
  /** `null`: se ve el fondo del marcador. */
  readonly fill: Color | null;
  /** Marcas de tiempos muertos que van bajo su contenido. */
  readonly marks: Marks | null;
}

/** Filas de celdas: una en el horizontal, con B en espejo, y una por equipo en el compacto. */
function layOut(
  design: ScoreboardDesign,
  teams: PerTeam<Team>,
  state: BoardState,
  measure: TextMeasurer,
  markSlots: number,
): Cell[][] {
  const { visible, fontFamily, sizes, colors } = design;
  const compact = design.layout === 'compact';
  const showScore = visible.score && !hidesScore(design, state);
  const showMarks = visible.timeouts && markSlots > 0;
  const teamColors = (id: TeamId) => colorsOf(design, teams[id]);

  const names = {
    A: scoreboardName(teams.A, design),
    B: scoreboardName(teams.B, design),
  };
  const nameSlot = Math.min(
    sizes.name * NAME_MAX_WIDTH,
    Math.max(
      0,
      ...TEAM_IDS.filter((id) => visible.name[id]).map(
        (id) => measure(names[id], fontFamily) * sizes.name,
      ),
    ),
  );

  const logoItem = (logo: TeamLogo): Item => ({
    width: sizes.logo,
    height: sizes.logo,
    anchor: { center: sizes.logo / 2, width: sizes.logo, below: sizes.logo / 2, lifted: true },
    draw: (x, y) =>
      tag('image', {
        x,
        y: y - sizes.logo / 2,
        width: sizes.logo,
        height: sizes.logo,
        href: logoUrl(logo),
      }),
  });

  const nameItem = (name: string, color: Color): Item => {
    const size = fit(sizes.name, nameSlot, measure(name, fontFamily));
    const textWidth = measure(name, fontFamily) * size;
    return {
      width: nameSlot,
      height: sizes.name * 1.2,
      anchor: {
        center: (compact ? textWidth : nameSlot) / 2,
        width: textWidth,
        below: size * (CAP_HEIGHT[fontFamily] / 2 + DESCENDER),
      },
      draw: (x, y) =>
        compact
          ? label(name, x, y, size, fontFamily, color, 'start')
          : label(name, x + nameSlot / 2, y, size, fontFamily, color, 'middle'),
    };
  };

  /** Ocupa su sitio aunque el equipo no saque o el partido haya terminado (D2). */
  const serveItem = (id: TeamId, color: Color): Item => {
    const side = sizes.name * SERVE_SIZE;
    return {
      width: side,
      height: side,
      draw: (x, y) =>
        state.serving === id && state.matchEnd === null
          ? tag('rect', { x, y: y - side / 2, width: side, height: side, rx: side / 2, fill: color })
          : '',
    };
  };

  const teamItems = (id: TeamId): Item[] => {
    const { logo } = teams[id];
    const { text } = teamColors(id);
    return [
      ...(visible.logo[id] && logo ? [logoItem(logo)] : []),
      ...(visible.name[id] && names[id] ? [nameItem(names[id], text)] : []),
      ...(visible.serve ? [serveItem(id, text)] : []),
    ];
  };
  const items = { A: teamItems('A'), B: teamItems('B') };
  const naturalWidth = (id: TeamId) =>
    items[id].reduce((sum, item) => sum + item.width + PADDING, PADDING);
  const widest = Math.max(naturalWidth('A'), naturalWidth('B'));

  const teamCell = (id: TeamId, mirrored: boolean): Cell => {
    // En el compacto las dos filas van alineadas.
    const natural = compact ? widest : naturalWidth(id);
    // Sin nada más, hay que dejar sitio a las marcas.
    const empty = natural === PADDING;
    const width = empty ? sizes.name + PADDING * 2 : natural;
    const ordered = mirrored ? [...items[id]].reverse() : items[id];
    let next = PADDING;
    const placed = ordered.map((item, index) => {
      // El saque es el último; en el compacto va pegado a la derecha.
      const toRight = compact && visible.serve && index === ordered.length - 1;
      const left = toRight ? width - PADDING - item.width : next;
      next += item.width + PADDING;
      return { item, left };
    });
    // Las marcas van bajo el escudo; sin él, bajo el nombre y, sin ninguno, en el centro.
    const [anchored] = items[id].flatMap((item) => placed.filter((p) => p.item === item && item.anchor));
    const anchor = anchored?.item.anchor;
    return {
      team: id,
      width,
      height: Math.max(0, ...items[id].map((item) => item.height)),
      fill: teamColors(id).primary,
      marks: showMarks
        ? {
            team: id,
            color: teamColors(id).text,
            center: anchor ? anchored.left + anchor.center : width / 2,
            space: anchor ? anchor.width + PADDING * 2 : width - PADDING * 2,
            // Sin escudo ni nombre, bajo el saque; sin nada, las marcas solas quedan centradas.
            below: anchor?.below ?? Math.max(0, ...items[id].map((item) => item.height / 2)),
            lifted: anchor?.lifted ?? items[id].length === 0,
          }
        : null,
      draw: (x, y, lift) =>
        placed
          .map(({ item, left }) => item.draw(x + left, item.anchor?.lifted ? y - lift : y))
          .join(''),
    };
  };

  // Los números tienen un ancho fijo para que el marcador no cambie de tamaño durante el partido.
  const numberCell = (
    id: TeamId,
    value: number,
    digits: number,
    size: number,
    fill: Color | null,
    color: Color,
    withMarks: boolean,
  ): Cell => {
    const slot = digitWidth(fontFamily, measure) * digits * size;
    const width = slot + PADDING * 2;
    const text = String(value);
    const fitted = fit(size, slot, measure(text, fontFamily));
    return {
      team: id,
      width,
      height: size * 1.1,
      fill,
      marks: withMarks
        ? {
            team: id,
            color,
            center: width / 2,
            space: slot,
            // Con el tamaño sin reducir, para que no se muevan al cambiar el número.
            below: (size * CAP_HEIGHT[fontFamily]) / 2,
            lifted: false,
          }
        : null,
      draw: (x, y) => label(text, x + width / 2, y, fitted, fontFamily, color, 'middle'),
    };
  };

  /** Todas del mismo ancho, para que las columnas coincidan en las dos filas. */
  const resultCell = (id: TeamId, result: SetResult): Cell => {
    const size = sizes.score * RESULT_SIZE;
    const width = resultWidth(size, design, measure) + size * RESULT_MARGIN * 2;
    return {
      team: id,
      width,
      height: size * RESULT_HEIGHT,
      fill: null,
      marks: null,
      draw: (x, y) => drawResult(id, result, x + width / 2, y, size, design, teams, measure),
    };
  };

  const teamCells = (id: TeamId, mirrored: boolean): Cell[] => {
    const { secondary, text } = teamColors(id);
    const hasItems =
      items[id].length > 0 ||
      (compact && (items.A.length || items.B.length) > 0) ||
      (showMarks && !visible.score && !visible.setsWon);
    // Sin celda del equipo, las marcas van bajo sus puntos o, si no se ven, bajo sus sets.
    const underNumbers = showMarks && !hasItems;
    const setsSize = sizes.score * SETS_SIZE;
    const cells = [
      ...(hasItems ? [teamCell(id, mirrored)] : []),
      // Al terminar el partido se ven siempre; lo demás va como si no estuvieran (F3).
      ...(visible.setsWon || state.matchEnd
        ? [numberCell(id, state.setsWon[id], 1, setsSize, secondary, text, underNumbers && !showScore)]
        : []),
      ...(compact ? state.results.map((result) => resultCell(id, result)) : []),
      ...(showScore ? [numberCell(id, state.score[id], 2, sizes.score, null, colors.text, underNumbers)] : []),
    ];
    return mirrored ? cells.reverse() : cells;
  };

  return compact
    ? [teamCells('A', false), teamCells('B', false)]
    : [[...teamCells('A', false), ...teamCells('B', true)]];
}

function colorsOf(design: ScoreboardDesign, team: Team) {
  return design.useTeamColors ? team.colors : design.colors;
}

/** La de la cifra más ancha. */
function digitWidth(fontFamily: FontFamily, measure: TextMeasurer): number {
  return Math.max(...[...'0123456789'].map((digit) => measure(digit, fontFamily)));
}

/**
 * El elegido en el diseño o, si el equipo no lo tiene, el completo. Con el acabado televisivo, en
 * mayúsculas: antes de medirlo, para que se ajuste igual que cualquier otro texto.
 */
function scoreboardName(team: Team, { nameStyle, finish }: ScoreboardDesign): string {
  const options = { full: team.name, short: team.shortName, abbreviation: team.abbreviation };
  const name = cleanText(options[nameStyle]) || cleanText(team.name);
  return finish === 'broadcast' ? name.toLocaleUpperCase('es') : name;
}

/** Sin los caracteres que XML no admite ni espacios repetidos, que el SVG no muestra. */
export function cleanText(text: string): string {
  return text
    .replace(/[^\t\n\r\u{20}-\u{d7ff}\u{e000}-\u{fffd}\u{10000}-\u{10ffff}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tamaño de letra con el que el texto cabe en el ancho dado. */
export function fit(size: number, maxWidth: number, textWidth: number): number {
  return textWidth * size > maxWidth ? maxWidth / textWidth : size;
}

// --- SVG ---

function wrap(
  width: number,
  height: number,
  content: string,
  board: Box = { left: 0, top: 0, width, height },
): ScoreboardDrawing {
  const svg = tag(
    'svg',
    { xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: `0 0 ${width} ${height}` },
    content,
  );
  return { svg, width, height, board };
}

export function label(
  text: string,
  x: number,
  centerY: number,
  size: number,
  fontFamily: FontFamily,
  fill: Color,
  anchor: 'start' | 'middle' | 'end',
  opacity?: number,
): string {
  return tag(
    'text',
    {
      x,
      // Se calcula la línea base porque resvg y los navegadores no la alinean igual.
      y: centerY + (size * CAP_HEIGHT[fontFamily]) / 2,
      'font-family': fontFamily,
      'font-weight': '700',
      'font-size': size,
      'text-anchor': anchor,
      // Sin ajuste a píxeles: el ancho es el medido, a cualquier resolución.
      'text-rendering': 'geometricPrecision',
      fill,
      ...(opacity !== undefined && { opacity }),
    },
    escapeXml(text),
  );
}

/** Los atributos se escapan aquí; el contenido ya debe ser SVG. */
export function tag(
  name: string,
  attributes: Readonly<Record<string, string | number>>,
  content = '',
): string {
  const list = Object.entries(attributes).map(([key, value]) => {
    const text = typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : value;
    return ` ${key}="${escapeXml(text)}"`;
  });
  return content ? `<${name}${list.join('')}>${content}</${name}>` : `<${name}${list.join('')}/>`;
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const logoUrls = new WeakMap<TeamLogo, string>();

/** Se recuerda porque la vista previa se redibuja con cada cambio. */
export function logoUrl(logo: TeamLogo): string {
  let url = logoUrls.get(logo);
  if (url === undefined) {
    let binary = '';
    for (const byte of logo.png) binary += String.fromCharCode(byte);
    url = `data:image/png;base64,${btoa(binary)}`;
    logoUrls.set(logo, url);
  }
  return url;
}
