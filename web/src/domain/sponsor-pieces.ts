// Piezas de patrocinio (S2, S3): límites, valores de partida y cuándo se ve cada una. Funciones puras:
// la vista previa y el paquete usan las mismas.
import { replay } from './match-state';
import { coverOver, type TimeInterval } from './presentation';
import type {
  BreaksPiece,
  Milliseconds,
  Project,
  SponsorPiece,
  SponsorPieceKind,
  SponsorWindow,
  TickerPiece,
  TickerSpeed,
} from './project';
import type { TextMeasurer } from './scoreboard-svg';
import type { Sponsor } from './sponsor';
import { drawTickerStrip, sponsorPieceSize } from './sponsor-svg';

export const MAX_SPONSOR_PIECES = 8;
/** Lo más grande que puede ser una pieza a cada lado, en unidades de diseño; el renderer no dibuja más. */
export const MAX_PIECE_SIDE = 100_000;
export const CLOSING_TITLE_MAX = 80;
const DEFAULT_CLOSING_TITLE = 'Gracias a nuestros patrocinadores';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** Mínimo y máximo de cada opción; las medidas, en unidades de diseño. */
export const PIECE_LIMITS = {
  logoSize: { min: 40, max: 400 },
  opacity: { min: 0.1, max: 1 },
  carouselEveryMs: { min: 5 * SECOND, max: 60 * SECOND },
  tickerHeight: { min: 40, max: 200 },
  tickerEveryMs: { min: MINUTE, max: 30 * MINUTE },
  tickerDurationMs: { min: 5 * SECOND, max: 10 * MINUTE },
  bumperDurationMs: { min: 5 * SECOND, max: 30 * SECOND },
  bumperEveryMs: { min: MINUTE, max: 30 * MINUTE },
  timeoutMs: { min: 10 * SECOND, max: 60 * SECOND },
  closingMs: { min: 3 * SECOND, max: 30 * SECOND },
} as const;

/** Lo que tarda una pieza en aparecer, en desaparecer y en pasar de un patrocinador a otro (S4). */
export const SPONSOR_FADE_MS: Milliseconds = 500;

export const PIECE_LABELS: Readonly<Record<SponsorPieceKind, string>> = {
  fixed: 'Logo fijo',
  carousel: 'Carrusel',
  ticker: 'Barra de desplazamiento',
  bumper: 'Cortinilla',
  breaks: 'Pausas',
  closing: 'Pantalla final',
};

/** Una pieza nueva con los valores por defecto. */
export function createSponsorPiece<Kind extends SponsorPieceKind>(
  kind: Kind,
  sponsorIds: readonly string[],
  id: string = crypto.randomUUID(),
): Extract<SponsorPiece, { kind: Kind }> {
  return { ...DEFAULTS[kind], id, sponsorIds };
}

type PieceOf<Kind extends SponsorPieceKind> = Extract<SponsorPiece, { kind: Kind }>;

const DEFAULTS: { readonly [Kind in SponsorPieceKind]: PieceOf<Kind> } = {
  fixed: {
    id: '',
    sponsorIds: [],
    kind: 'fixed',
    arrangement: 'row',
    position: { anchor: 'bottom-right', offsetX: 2, offsetY: 4 },
    size: 100,
    opacity: 1,
    window: { kind: 'all' },
  },
  carousel: {
    id: '',
    sponsorIds: [],
    kind: 'carousel',
    position: { anchor: 'bottom-left', offsetX: 2, offsetY: 4 },
    size: 120,
    everyMs: 10 * SECOND,
    window: { kind: 'all' },
  },
  ticker: {
    id: '',
    sponsorIds: [],
    kind: 'ticker',
    edge: 'bottom',
    height: 80,
    speed: 'medium',
    showSlogans: true,
    background: { color: '#0f172a', opacity: 0.8 },
    schedule: { kind: 'always' },
  },
  bumper: {
    id: '',
    sponsorIds: [],
    kind: 'bumper',
    position: { anchor: 'bottom-center', offsetX: 0, offsetY: 8 },
    durationMs: 10 * SECOND,
    everyMs: 5 * MINUTE,
  },
  breaks: {
    id: '',
    sponsorIds: [],
    kind: 'breaks',
    timeouts: true,
    betweenSets: true,
    timeoutMs: 30 * SECOND,
  },
  closing: {
    id: '',
    sponsorIds: [],
    kind: 'closing',
    title: DEFAULT_CLOSING_TITLE,
    durationMs: 8 * SECOND,
  },
};

/** Por qué no valen las piezas con los patrocinadores del proyecto; `null` si valen. */
export function sponsorPiecesProblem(
  pieces: readonly SponsorPiece[],
  sponsors: readonly Pick<Sponsor, 'id'>[],
): string | null {
  if (pieces.length > MAX_SPONSOR_PIECES) return `Como mucho, ${MAX_SPONSOR_PIECES} piezas.`;
  if (pieces.filter(({ kind }) => kind === 'closing').length > 1) {
    return 'Solo puede haber una pantalla final.';
  }
  const known = new Set(sponsors.map(({ id }) => id));
  for (const piece of pieces) {
    const label = PIECE_LABELS[piece.kind];
    if (new Set(piece.sponsorIds).size < piece.sponsorIds.length) {
      return `«${label}» repite un patrocinador.`;
    }
    if (piece.sponsorIds.some((id) => !known.has(id))) {
      return `«${label}» usa un patrocinador que no está en el proyecto.`;
    }
    if ('window' in piece && piece.window.kind === 'range' && piece.window.toMs <= piece.window.fromMs) {
      return `«${label}» termina antes de empezar.`;
    }
    if (
      piece.kind === 'ticker' &&
      piece.schedule.kind === 'every' &&
      piece.schedule.durationMs >= piece.schedule.everyMs
    ) {
      return `«${label}» dura más que el tiempo entre una vez y la siguiente.`;
    }
  }
  return null;
}

/**
 * Las piezas que no caben en lo que el renderer puede dibujar, con qué quitar: la barra y el logo fijo
 * crecen con cada patrocinador y su lema. Impiden generar el vídeo. `pieceId` es la pieza.
 */
export function pieceSizeProblems(
  project: Pick<Project, 'sponsors' | 'sponsorPieces'>,
  design: Parameters<typeof drawTickerStrip>[2],
  measure: TextMeasurer,
): { readonly pieceId: string; readonly message: string }[] {
  return (project.sponsorPieces ?? []).flatMap((piece) => {
    const own = pieceSponsors(project, piece);
    if (own.length === 0) return [];
    if (piece.kind === 'ticker') {
      const { width } = drawTickerStrip(piece, own, design, measure);
      return width > MAX_PIECE_SIDE
        ? [{ pieceId: piece.id, message: 'Demasiados patrocinadores en la barra: quita alguno o sus lemas' }]
        : [];
    }
    if (piece.kind !== 'fixed') return [];
    const { width, height } = sponsorPieceSize(piece, own);
    return Math.max(width, height) > MAX_PIECE_SIDE
      ? [{ pieceId: piece.id, message: 'Demasiados patrocinadores en el logo fijo: quita alguno' }]
      : [];
  });
}

/** Los que muestra una pieza, en el orden del proyecto. */
export function pieceSponsors(
  { sponsors = [] }: Pick<Project, 'sponsors'>,
  { sponsorIds }: Pick<SponsorPiece, 'sponsorIds'>,
): Sponsor[] {
  return sponsors.filter(({ id }) => sponsorIds.includes(id));
}

/** Lo que la pantalla final alarga el vídeo; 0 si no hay o no tiene a quién mostrar. */
export function closingMs(project: Pick<Project, 'sponsors' | 'sponsorPieces'>): Milliseconds {
  const closing = project.sponsorPieces?.find((piece) => piece.kind === 'closing');
  return closing && pieceSponsors(project, closing).length > 0 ? closing.durationMs : 0;
}

/**
 * Aviso para «Vídeo» con peso máximo: una barra siempre a la vista mueve la imagen todo el rato y con
 * el mismo peso deja menos calidad. `null` si no hay ninguna barra así.
 */
export function tickerLimitWarning(project: Pick<Project, 'sponsors' | 'sponsorPieces'>): string | null {
  const always = project.sponsorPieces?.some(
    (piece) => piece.kind === 'ticker' && piece.schedule.kind === 'always' && pieceSponsors(project, piece).length > 0,
  );
  return always
    ? 'Con peso máximo, la barra de desplazamiento siempre visible puede empeorar la calidad del vídeo. Puedes mostrarla solo a intervalos.'
    : null;
}

// --- Apariciones (S3) ---

/** Un tramo de la grabación en el que una pieza se ve siempre igual. */
export interface SponsorAppearance extends TimeInterval {
  /** Los que se ven: con la pieza, es todo lo que hace falta para dibujarla. */
  readonly sponsorIds: readonly string[];
}

export interface PieceAppearances {
  readonly piece: SponsorPiece;
  /** En orden de tiempo y sin solaparse. */
  readonly appearances: readonly SponsorAppearance[];
}

export type SponsorSource = Pick<
  Project,
  'rules' | 'initialState' | 'events' | 'presentation' | 'sponsors' | 'sponsorPieces'
>;

/**
 * Cuándo se ve cada pieza y con qué patrocinadores, en tiempos de una grabación de `durationMs`, en
 * el orden de la lista. Mientras la portada está encima no se ve ninguna, pero los turnos corren igual.
 * La pantalla final va después de la grabación: aquí no aparece nunca.
 */
export function sponsorAppearances(
  project: SponsorSource,
  durationMs: Milliseconds,
): PieceAppearances[] {
  const cover = coverOver(project);
  // Lo que queda de la grabación sin la portada.
  const open: readonly TimeInterval[] = cover
    ? [
        { fromMs: 0, toMs: Math.min(cover.fromMs, durationMs) },
        { fromMs: cover.toMs, toMs: durationMs },
      ]
    : [{ fromMs: 0, toMs: durationMs }];
  return (project.sponsorPieces ?? []).map((piece) => {
    const ids = pieceSponsors(project, piece).map(({ id }) => id);
    const all = ids.length === 0 ? [] : appearancesOf(piece, ids, project, durationMs);
    return { piece, appearances: all.flatMap((shown) => open.flatMap((limits) => clip(shown, limits))) };
  });
}

/** Lo que se ve de una pieza en un instante; `null`, nada. */
export function appearanceAt(
  { appearances }: Pick<PieceAppearances, 'appearances'>,
  timeMs: Milliseconds,
): SponsorAppearance | null {
  return appearances.find(({ fromMs, toMs }) => fromMs <= timeMs && timeMs < toMs) ?? null;
}

/** De abajo arriba: las barras, debajo de las demás; el resto, en el orden de la lista. */
export function layeredPieces<T extends { readonly piece: SponsorPiece }>(pieces: readonly T[]): T[] {
  const isTicker = ({ piece }: T) => piece.kind === 'ticker';
  return [...pieces.filter(isTicker), ...pieces.filter((piece) => !isTicker(piece))];
}

function appearancesOf(
  piece: SponsorPiece,
  ids: readonly string[],
  project: SponsorSource,
  durationMs: Milliseconds,
): SponsorAppearance[] {
  switch (piece.kind) {
    case 'fixed':
      return [{ ...windowOf(piece.window, durationMs), sponsorIds: ids }];
    case 'carousel': {
      const { fromMs, toMs } = windowOf(piece.window, durationMs);
      // Con uno solo no hay turnos.
      if (ids.length === 1) return [{ fromMs, toMs, sponsorIds: ids }];
      const end = Math.min(toMs, durationMs);
      const shown: SponsorAppearance[] = [];
      for (let turn = 0, start = fromMs; start < end; turn++, start += piece.everyMs) {
        const sponsorIds = [ids[turn % ids.length]!];
        shown.push({ fromMs: start, toMs: Math.min(start + piece.everyMs, end), sponsorIds });
      }
      return shown;
    }
    case 'ticker': {
      const { schedule } = piece;
      if (schedule.kind === 'always') return [{ fromMs: 0, toMs: durationMs, sponsorIds: ids }];
      return repeated(schedule, durationMs).map((interval) => ({ ...interval, sponsorIds: ids }));
    }
    case 'bumper':
      return repeated(piece, durationMs).map((interval, turn) => ({
        ...interval,
        sponsorIds: [ids[turn % ids.length]!],
      }));
    case 'breaks':
      return breakIntervals(piece, project).map((interval) => ({ ...interval, sponsorIds: ids }));
    case 'closing':
      return [];
  }
}

function windowOf(window: SponsorWindow, durationMs: Milliseconds): TimeInterval {
  return window.kind === 'all' ? { fromMs: 0, toMs: durationMs } : window;
}

/** Durante `durationMs` cada `everyMs`, la primera vez al cumplirse. */
function repeated(
  { everyMs, durationMs }: { readonly everyMs: Milliseconds; readonly durationMs: Milliseconds },
  endMs: Milliseconds,
): TimeInterval[] {
  const intervals: TimeInterval[] = [];
  for (let fromMs = everyMs; fromMs < endMs; fromMs += everyMs) {
    intervals.push({ fromMs, toMs: fromMs + durationMs });
  }
  return intervals;
}

/**
 * Los tiempos muertos y los descansos de la cronología. No cuentan los eventos sin tiempo ni los que
 * no tienen efecto. Un set termina con su `set_end` o, si no lo tiene, con el punto que lo decide.
 */
function breakIntervals(
  { timeouts, betweenSets, timeoutMs }: BreaksPiece,
  project: SponsorSource,
): TimeInterval[] {
  const intervals: TimeInterval[] = [];
  /** Cuándo ha terminado el último set; `null` si sigue en juego o si a su final le falta el tiempo. */
  let endedAt: Milliseconds | null = null;
  let ended = false;
  for (const { event, state, issues } of replay(project)) {
    const time = event.videoTimeMs;
    if (event.type === 'set_start' && !state.finished) {
      if (betweenSets && endedAt !== null && time !== null && time > endedAt) {
        intervals.push({ fromMs: endedAt, toMs: time });
      }
    } else if (event.type === 'timeout' && timeouts && time !== null && issues.length === 0) {
      intervals.push({ fromMs: time, toMs: time + timeoutMs });
    }
    const closes = event.type === 'set_end' && issues.length === 0;
    if (state.setResult === null) endedAt = null;
    else if (closes || !ended) endedAt = time;
    ended = state.setResult !== null;
  }
  return merged(intervals);
}

/** Sin solapes: los que se tocan se unen. */
function merged(intervals: readonly TimeInterval[]): TimeInterval[] {
  const result: TimeInterval[] = [];
  for (const interval of [...intervals].sort((a, b) => a.fromMs - b.fromMs)) {
    const last = result.at(-1);
    if (last && interval.fromMs <= last.toMs) {
      result[result.length - 1] = { fromMs: last.fromMs, toMs: Math.max(last.toMs, interval.toMs) };
    } else {
      result.push(interval);
    }
  }
  return result;
}

/** La parte de `shown` dentro de `limits`, si queda algo. */
function clip({ sponsorIds, ...shown }: SponsorAppearance, limits: TimeInterval): SponsorAppearance[] {
  const fromMs = Math.max(shown.fromMs, limits.fromMs);
  const toMs = Math.min(shown.toMs, limits.toMs);
  return fromMs < toMs ? [{ fromMs, toMs, sponsorIds }] : [];
}

// --- Movimiento de la barra (S4) ---

/** En anchos del vídeo por segundo: así tarda lo mismo a cualquier resolución. */
export const TICKER_SPEEDS: Readonly<Record<TickerSpeed, number>> = {
  slow: 1 / 20,
  medium: 1 / 12,
  fast: 1 / 8,
};

/**
 * Cuánto se ha desplazado la tira hacia la izquierda, en la misma unidad que `videoWidth` y
 * `stripWidth`. La tira se repite una tras otra hasta cubrir el vídeo, así que al dar la vuelta no hay
 * salto. `elapsedMs`, desde que aparece la barra.
 */
export function tickerOffset(
  { speed }: Pick<TickerPiece, 'speed'>,
  elapsedMs: Milliseconds,
  videoWidth: number,
  stripWidth: number,
): number {
  return ((elapsedMs / 1000) * TICKER_SPEEDS[speed] * videoWidth) % stripWidth;
}
