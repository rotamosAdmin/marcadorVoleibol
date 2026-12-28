// Modelo de un proyecto. Documentado en docs/formato-proyecto.md.
// Todo es inmutable: los cambios crean objetos nuevos, y de ello dependen deshacer y el guardado.
import type { Sponsor } from './sponsor';

export type TeamId = 'A' | 'B';

export type PerTeam<T> = { readonly [team in TeamId]: T };

/** Puntos de un set o sets ganados, por equipo. */
export type Score = PerTeam<number>;

/** Entero, en milisegundos desde el inicio del vídeo. */
export type Milliseconds = number;

/** Fecha y hora ISO 8601 en UTC. */
export type Timestamp = string;

export interface Project {
  readonly id: string;
  readonly createdAt: Timestamp;
  readonly updatedAt: Timestamp;
  readonly match: MatchInfo;
  readonly teams: PerTeam<Team>;
  readonly rules: MatchRules;
  readonly initialState: InitialState;
  /** El orden de la lista determina el marcador; el tiempo, cuándo se ve (D5). */
  readonly events: readonly MatchEvent[];
  readonly overlay: OverlayVisibility;
  /** Al menos uno. */
  readonly designs: readonly ScoreboardDesign[];
  readonly activeDesignId: string;
  /** Pantallas antes de la grabación (F3). */
  readonly presentation: Presentation;
  /** Partido anotado en directo del que se importó (L7); falta si no viene de la nube. */
  readonly liveSource?: LiveSource;
  /** Copias de los de la biblioteca, en el orden en que se muestran (S1); falta si no se han elegido. */
  readonly sponsors?: readonly Sponsor[];
  /** Cómo se ven en el vídeo (S2), hasta `MAX_SPONSOR_PIECES`; falta si no hay ninguna. */
  readonly sponsorPieces?: readonly SponsorPiece[];
}

/** De dónde se importó un proyecto, para preguntar si reemplazarlo al importar de nuevo. */
export interface LiveSource {
  /** Código de lectura del partido. */
  readonly code: string;
  /** Set importado; `null` si es el partido entero. */
  readonly setNumber: number | null;
}

export interface MatchInfo {
  readonly name: string;
  /** AAAA-MM-DD, o vacío. */
  readonly date: string;
  readonly competition: string;
  readonly category: string;
  /** HH:MM, o vacío. */
  readonly time: string;
  readonly venue: string;
  /** Una línea de texto libre para la portada. */
  readonly note: string;
  readonly videoDurationMs: Milliseconds | null;
}

// --- Equipos ---

export interface Team {
  readonly name: string;
  readonly abbreviation: string;
  /** Nombre para el marcador; vacío si no se usa. */
  readonly shortName: string;
  readonly colors: TeamColors;
  readonly logo: TeamLogo | null;
  /** Para la alineación, en el orden en que se muestran; hasta `MAX_PLAYERS`. */
  readonly players: readonly Player[];
}

export interface Player {
  /** Dorsal, de 0 a 99, sin repetir en el equipo. */
  readonly number: number;
  readonly name: string;
  readonly libero: boolean;
  /** Capitán o capitana: como mucho, una persona por equipo. */
  readonly captain: boolean;
}

/** Color `#rrggbb`. */
export type Color = string;

export interface TeamColors {
  readonly primary: Color;
  readonly secondary: Color;
  readonly text: Color;
}

/** Escudo ya convertido a PNG, de 1024 px como máximo (D9). */
export interface TeamLogo {
  readonly png: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

// --- Presentación ---

export interface Presentation {
  readonly cover: CoverScreen;
  readonly lineup: PresentationScreen;
}

export interface PresentationScreen {
  readonly enabled: boolean;
  /** De `MIN_SCREEN_MS` a `MAX_SCREEN_MS`. */
  readonly durationMs: Milliseconds;
}

export interface CoverScreen extends PresentationScreen {
  /** Falta si no se ha tocado: es la plantilla «Clásica», calculada con los datos de cada momento (P1). */
  readonly design?: CoverDesign;
}

export type CoverTemplate = 'classic' | 'versus' | 'lower-third';

export type CoverPlacement =
  | { readonly kind: 'before' }
  /** Encima de la grabación, desde ese momento de ella. */
  | { readonly kind: 'over'; readonly startMs: Milliseconds };

/** Lo que va detrás de los elementos (P3). */
export type CoverBackground =
  /** Sin color: el de fondo del diseño. */
  | { readonly kind: 'color'; readonly color?: Color }
  /** En grados: 0, de izquierda a derecha; 90, de arriba abajo. */
  | { readonly kind: 'gradient'; readonly from: Color; readonly to: Color; readonly angle: number }
  /** `contain`: entera, con el color de fondo del diseño alrededor; `cover`: recortada. */
  | { readonly kind: 'image'; readonly image: string; readonly fit: 'contain' | 'cover' }
  /** Sin pintar: antes de la grabación se ve su primer fotograma; encima, la grabación. */
  | { readonly kind: 'transparent' };

export interface CoverVeil {
  readonly color: Color;
  /** De 0 a 1; con 0 no se dibuja. */
  readonly opacity: number;
}

/** Elementos con su dato del partido: el texto se lee de él al dibujar, no se copia. */
export const COVER_DATA_KINDS = [
  'competition',
  'name',
  'logo-A',
  'logo-B',
  'team-A',
  'team-B',
  'versus',
  'datetime',
  'venue',
  'note',
  'band',
] as const;
export type CoverDataKind = (typeof COVER_DATA_KINDS)[number];
/** Los que añade la persona. */
type CoverAddedKind = 'text' | 'image';
export type CoverElementKind = CoverDataKind | CoverAddedKind;

/** En porcentaje del ancho y del alto de la portada, desde arriba a la izquierda. */
export interface CoverBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CoverElementStyle {
  /** Sin él, el del diseño que corresponda al elemento. */
  readonly color?: Color;
  /** De 0 a 1. */
  readonly opacity?: number;
  readonly align?: 'start' | 'middle' | 'end';
  readonly fontFamily?: FontFamily;
}

/** El tamaño de letra sale del alto de la caja y se reduce si el texto no cabe en su ancho. */
export interface CoverElement {
  /** El de su tipo, si es un dato del partido. */
  readonly id: string;
  readonly kind: CoverElementKind;
  readonly visible: boolean;
  readonly box: CoverBox;
  readonly style: CoverElementStyle;
  /** Solo en `text`. */
  readonly text?: string;
  /** Solo en `image`: clave en `CoverDesign.images`. */
  readonly image?: string;
}

/** Imagen ya convertida a PNG, de `COVER_IMAGE_MAX_SIDE` como máximo (P2). */
export type CoverImage = TeamLogo;

export interface CoverDesign {
  readonly template: CoverTemplate;
  readonly placement: CoverPlacement;
  readonly background: CoverBackground;
  readonly veil: CoverVeil;
  /** En orden de capas: el último, delante. */
  readonly elements: readonly CoverElement[];
  /** Las que usan los elementos y el fondo, y ninguna más. */
  readonly images: Readonly<Record<string, CoverImage>>;
}

// --- Reglas y sets ---

/** Al mejor de 3 o de 5 sets, o amistoso: sin número de sets fijo, termina cuando se indica (D1). */
export type BestOf = 3 | 5 | 'friendly';

/** Los formatos que terminan al ganar los sets necesarios. */
export type OfficialBestOf = Exclude<BestOf, 'friendly'>;

export interface SetRules {
  readonly targetPoints: number;
  readonly minLead: number;
  /** Tiempos muertos que puede pedir cada equipo. */
  readonly maxTimeouts: number;
}

export interface MatchRules {
  readonly bestOf: BestOf;
  /**
   * Reglas propuestas para cada set: `bestOf` elementos o, en un amistoso, uno, común a todos. Al
   * empezar un set prevalece su `set_start`.
   */
  readonly sets: readonly SetRules[];
  /**
   * Se juegan todos los sets aunque ya haya ganador: el partido termina al acabar el último (T1 de
   * `jugar-todos-los-sets`). Falta si no; nunca en un amistoso.
   */
  readonly playAllSets?: boolean;
}

/** Lo que decide quién gana el partido y cuándo termina. */
export type MatchFormat = Pick<MatchRules, 'bestOf' | 'playAllSets'>;

/** Desde dónde empieza el proyecto. */
export interface InitialState {
  readonly setNumber: number;
  readonly previousSets: PreviousSets;
  /** Marcador y saque con los que empieza el primer set del proyecto. */
  readonly score: Score;
  readonly serving: TeamId;
  /** Tiempos muertos ya pedidos en ese set. */
  readonly timeouts: Score;
}

/** Sets jugados antes de este proyecto: con su resultado, o solo cuántos ganó cada equipo. */
export type PreviousSets =
  | { readonly kind: 'results'; readonly results: readonly Score[] }
  | { readonly kind: 'won'; readonly won: Score };

// --- Eventos (D6) ---

interface EventBase {
  readonly id: string;
  /** `null` si está pendiente de completar. */
  readonly videoTimeMs: Milliseconds | null;
  readonly recordedAt: Timestamp;
}

type EmptyPayload = Readonly<Record<string, never>>;

export interface SetStartEvent extends EventBase {
  readonly type: 'set_start';
  readonly payload: SetRules & {
    readonly setNumber: number;
    readonly score: Score;
    readonly serving: TeamId;
    /** Tiempos muertos ya pedidos. */
    readonly timeouts: Score;
  };
}

interface PointEvent extends EventBase {
  readonly type: 'point';
  /** Equipo que anota. */
  readonly team: TeamId;
  readonly payload: PointPayload;
}

export interface PointPayload {
  /** El rival ha fallado el saque; si no, falta. Si quien anota ya sacaba, no cuenta (D1). */
  readonly serviceError?: true;
}

interface TimeoutEvent extends EventBase {
  readonly type: 'timeout';
  /** Equipo que lo pide. */
  readonly team: TeamId;
  readonly payload: EmptyPayload;
}

interface ServeChangeEvent extends EventBase {
  readonly type: 'serve_change';
  /** Equipo que pasa a sacar. */
  readonly team: TeamId;
  readonly payload: EmptyPayload;
}

interface ScoreCorrectionEvent extends EventBase {
  readonly type: 'score_correction';
  /** Marcador absoluto. */
  readonly payload: { readonly score: Score };
}

/**
 * Cierra el set en juego. El ganador se calcula del marcador; en un amistoso, quien va por delante,
 * o nadie si están empatados.
 */
interface SetEndEvent extends EventBase {
  readonly type: 'set_end';
  readonly payload: EmptyPayload;
}

/** Termina un amistoso, entre dos sets (D3). En otro formato no tiene efecto. */
interface MatchEndEvent extends EventBase {
  readonly type: 'match_end';
  readonly payload: EmptyPayload;
}

/** Los dorsales de un equipo en el campo (D1 de `rotaciones-en-directo`). */
export interface Lineup {
  /** Seis dorsales, de la posición 1 a la 6: quienes juegan, nunca el líbero. */
  readonly positions: readonly number[];
  readonly libero: number | null;
  /** Por quiénes entra el líbero: hasta dos dorsales de `positions`, en posiciones opuestas. */
  readonly liberoFor: readonly number[];
}

/** Dorsales puestos o corregidos, en valor absoluto. */
interface LineupEvent extends EventBase {
  readonly type: 'lineup';
  readonly team: TeamId;
  readonly payload: Lineup;
}

export interface Substitution {
  /** Dorsal de quien sale. */
  readonly out: number;
  /** Dorsal de quien entra. */
  readonly in: number;
}

interface SubstitutionEvent extends EventBase {
  readonly type: 'substitution';
  readonly team: TeamId;
  readonly payload: Substitution;
}

export type MatchEvent =
  | SetStartEvent
  | PointEvent
  | TimeoutEvent
  | ServeChangeEvent
  | ScoreCorrectionEvent
  | LineupEvent
  | SubstitutionEvent
  | SetEndEvent
  | MatchEndEvent;

export type MatchEventType = MatchEvent['type'];

// --- Marcador gráfico ---

export interface OverlayVisibility {
  readonly start: 'video_start' | 'first_set_start';
  /** `null`: hasta el final del vídeo. */
  readonly endMs: Milliseconds | null;
}

/** Lista cerrada: son las familias de `fonts/` (D2). */
export const FONT_FAMILIES = ['Inter', 'Oswald', 'Barlow Condensed', 'Rajdhani'] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export type VerticalAnchor = 'top' | 'middle' | 'bottom';
export type HorizontalAnchor = 'left' | 'center' | 'right';
export type Anchor = `${VerticalAnchor}-${HorizontalAnchor}`;

/** Qué se muestra de cada equipo; si está vacío, su nombre completo. */
export type NameStyle = 'full' | 'short' | 'abbreviation';

/** Medidas en unidades de diseño: el lado corto del vídeo mide 1080 (D8). */
/** `flat`: placas lisas. `broadcast`: con brillo, filete y nombres en mayúsculas (D8). */
export type Finish = 'flat' | 'broadcast';

export interface ScoreboardDesign {
  readonly id: string;
  readonly name: string;
  readonly layout: 'horizontal' | 'compact';
  readonly nameStyle: NameStyle;
  readonly visible: {
    readonly name: PerTeam<boolean>;
    readonly logo: PerTeam<boolean>;
    readonly score: boolean;
    readonly setsWon: boolean;
    readonly serve: boolean;
    readonly timeouts: boolean;
    readonly timeoutNotice: boolean;
    /** Resultado de los sets anteriores. Falta en lo que guardó el navegador antes de existir. */
    readonly previousSets: boolean;
  };
  readonly colors: {
    readonly primary: Color;
    readonly secondary: Color;
    readonly background: Color;
    readonly text: Color;
  };
  readonly useTeamColors: boolean;
  readonly fontFamily: FontFamily;
  readonly sizes: {
    readonly score: number;
    readonly name: number;
    readonly logo: number;
  };
  /** De 0 a 1. */
  readonly opacity: number;
  readonly border: { readonly width: number; readonly color: Color };
  readonly radius: number;
  readonly gap: number;
  /** Falta en lo que se guardó antes de existir: vale `flat`. */
  readonly finish?: Finish;
  /** Distancias al borde, de 0 a 100, en porcentaje del ancho y del alto del vídeo. */
  readonly position: {
    readonly anchor: Anchor;
    readonly offsetX: number;
    readonly offsetY: number;
  };
  /** 1 es el tamaño normal. */
  readonly scale: number;
}

// --- Piezas de patrocinio (S2). Sus límites, en `sponsor-pieces.ts` ---

/** Junto a qué borde y a qué distancia: como el marcador, en porcentaje del vídeo. */
export type SponsorPosition = ScoreboardDesign['position'];

/** En tiempos de la grabación; `toMs`, sin incluirlo. */
export type SponsorWindow =
  | { readonly kind: 'all' }
  | { readonly kind: 'range'; readonly fromMs: Milliseconds; readonly toMs: Milliseconds };

export type TickerSpeed = 'slow' | 'medium' | 'fast';

export type TickerSchedule =
  | { readonly kind: 'always' }
  /** La primera vez, al cumplirse `everyMs`. */
  | { readonly kind: 'every'; readonly everyMs: Milliseconds; readonly durationMs: Milliseconds };

interface SponsorPieceBase {
  readonly id: string;
  /** Cuáles muestra. El orden es el de los patrocinadores del proyecto, no el de esta lista. */
  readonly sponsorIds: readonly string[];
}

/** Logo fijo: uno o varios juntos. */
export interface FixedPiece extends SponsorPieceBase {
  readonly kind: 'fixed';
  readonly arrangement: 'row' | 'column';
  readonly position: SponsorPosition;
  /** Alto de cada logo, en unidades de diseño. */
  readonly size: number;
  /** De 0.1 a 1. */
  readonly opacity: number;
  readonly window: SponsorWindow;
}

/** Carrusel: de uno en uno, por turnos, en el mismo hueco. */
export interface CarouselPiece extends SponsorPieceBase {
  readonly kind: 'carousel';
  readonly position: SponsorPosition;
  /** Alto de los logos, en unidades de diseño. */
  readonly size: number;
  readonly everyMs: Milliseconds;
  readonly window: SponsorWindow;
}

/** Barra de desplazamiento, de toda la anchura del vídeo. */
export interface TickerPiece extends SponsorPieceBase {
  readonly kind: 'ticker';
  readonly edge: 'top' | 'bottom';
  /** De la franja, en unidades de diseño. */
  readonly height: number;
  readonly speed: TickerSpeed;
  readonly showSlogans: boolean;
  /** La franja; `opacity`, de 0 a 1. */
  readonly background: { readonly color: Color; readonly opacity: number };
  readonly schedule: TickerSchedule;
}

/** Cortinilla: un rótulo cada cierto tiempo, por turnos. */
export interface BumperPiece extends SponsorPieceBase {
  readonly kind: 'bumper';
  readonly position: SponsorPosition;
  readonly durationMs: Milliseconds;
  readonly everyMs: Milliseconds;
}

/** Pausas: un panel en los tiempos muertos y entre sets. */
export interface BreaksPiece extends SponsorPieceBase {
  readonly kind: 'breaks';
  readonly timeouts: boolean;
  readonly betweenSets: boolean;
  /** Lo que dura en un tiempo muerto. */
  readonly timeoutMs: Milliseconds;
}

/** Pantalla final, después de la grabación. Como mucho, una por proyecto. */
export interface ClosingPiece extends SponsorPieceBase {
  readonly kind: 'closing';
  readonly title: string;
  readonly durationMs: Milliseconds;
}

export type SponsorPiece =
  | FixedPiece
  | CarouselPiece
  | TickerPiece
  | BumperPiece
  | BreaksPiece
  | ClosingPiece;

export type SponsorPieceKind = SponsorPiece['kind'];
