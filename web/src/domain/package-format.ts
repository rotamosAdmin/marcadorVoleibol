// Contenido de los archivos del ZIP (D7). Documentado en docs/formato-proyecto.md.
import type {
  Color,
  CoverDesign,
  CoverScreen,
  Milliseconds,
  PerTeam,
  Presentation,
  Project,
  ScoreboardDesign,
  SponsorPosition,
  Team,
  Timestamp,
} from './project';
import type { Sponsor } from './sponsor';

/** La que se sabe leer. Al exportar se usa `packageVersion`. */
export const SCHEMA_VERSION = 8;

/** Desde qué versión existe cada cosa que puede usar un proyecto (P5). */
export const VERSION_OF = {
  /** Todo lo anterior al amistoso. */
  base: 3,
  /** Amistoso y fin del partido (D6 de `partido-amistoso`). */
  friendly: 4,
  /** Portada personalizada: `presentation.cover.design`. */
  coverDesign: 5,
  /** Alguna pieza de patrocinio: `sponsorPieces` (S5 de `patrocinadores-en-el-video`). */
  sponsorPieces: 6,
  /** Se juegan todos los sets: `rules.playAllSets` (T5 de `jugar-todos-los-sets`). */
  playAllSets: 7,
  /** Dorsales, cambios o fallos de saque en `events` (D8 de `rotaciones-en-directo`). */
  rotation: 8,
} as const;

/**
 * Versión con que se escribe un proyecto (D6, P5): la más baja con todo lo que usa, para que las
 * versiones anteriores sigan abriendo lo que entienden.
 */
export function packageVersion({
  rules,
  events,
  presentation,
  sponsorPieces = [],
}: Pick<Project, 'rules' | 'events' | 'presentation' | 'sponsorPieces'>): number {
  const friendly = rules.bestOf === 'friendly' || events.some(({ type }) => type === 'match_end');
  const rotation = events.some(
    (event) =>
      event.type === 'lineup' ||
      event.type === 'substitution' ||
      (event.type === 'point' && event.payload.serviceError),
  );
  return Math.max(
    VERSION_OF.base,
    friendly ? VERSION_OF.friendly : 0,
    presentation.cover.design ? VERSION_OF.coverDesign : 0,
    sponsorPieces.length > 0 ? VERSION_OF.sponsorPieces : 0,
    rules.playAllSets ? VERSION_OF.playAllSets : 0,
    rotation ? VERSION_OF.rotation : 0,
  );
}

export const LOGO_FILES = {
  A: 'assets/team_a_logo.png',
  B: 'assets/team_b_logo.png',
} as const;

/** Las imágenes de la portada (P2). El identificador solo lleva minúsculas, cifras y guiones. */
export function coverImageFile(id: string): CoverImagePath {
  return `assets/cover/${id}.png`;
}

export type CoverImagePath = `assets/cover/${string}.png`;

/** Los logos de los patrocinadores del proyecto (S5). Su identificador cumple `isSponsorId`. */
export function sponsorImageFile(id: string): SponsorImagePath {
  return `assets/sponsors/${id}.png`;
}

export type SponsorImagePath = `assets/sponsors/${string}.png`;

/** `project.json`: el proyecto, con escudos, imágenes y diseños en sus propios archivos. */
export type ProjectFile = Omit<Project, 'teams' | 'designs' | 'presentation' | 'sponsors'> & {
  readonly teams: PerTeam<TeamFile>;
  readonly presentation: PresentationFile;
  readonly sponsors?: readonly SponsorFile[];
};

export type SponsorFile = Omit<Sponsor, 'logo'> & { readonly logo: ImageFile<SponsorImagePath> };

/** Una imagen PNG del paquete y sus medidas. */
export interface ImageFile<Path extends string = string> {
  readonly file: Path;
  readonly width: number;
  readonly height: number;
}

export type TeamFile = Omit<Team, 'logo'> & {
  readonly logo: ImageFile<(typeof LOGO_FILES)[keyof typeof LOGO_FILES]> | null;
};

export type PresentationFile = Omit<Presentation, 'cover'> & {
  readonly cover: Omit<CoverScreen, 'design'> & { readonly design?: CoverDesignFile };
};

export type CoverDesignFile = Omit<CoverDesign, 'images'> & {
  readonly images: Readonly<Record<string, ImageFile<CoverImagePath>>>;
};

/** `design/scoreboard.json` */
export interface ScoreboardFile {
  readonly designs: readonly ScoreboardDesign[];
}

/** `overlay/timeline.json`: derivado; lo único que necesita el renderer (D1). */
export interface TimelineFile {
  readonly renderable: boolean;
  /** Por qué no es apto para vídeo; vacío si lo es. */
  readonly problems: readonly string[];
  /** Tamaño de todos los SVG, en unidades de diseño. */
  readonly size: { readonly width: number; readonly height: number };
  readonly position: ScoreboardDesign['position'];
  readonly scale: number;
  /** En orden de tiempo. Antes del primero no se ve el marcador. */
  readonly states: readonly TimelineState[];
  /** Cuándo desaparece; `null`: al final del vídeo. */
  readonly endMs: Milliseconds | null;
  /** Pantallas antes de la grabación (F1); sin ninguna si no hay presentación. */
  readonly intro: IntroFile;
  /** Imágenes a pantalla completa encima de la grabación, como la portada (P4). Falta si no hay. */
  readonly layers?: readonly LayerFile[];
  /** Piezas de patrocinio encima de la grabación y debajo del marcador (S5). Falta si no hay. */
  readonly sponsors?: {
    /** De abajo arriba. */
    readonly pieces: readonly SponsorPieceFile[];
  };
  /** Pantalla final, después de la grabación (S4). Falta si no hay. */
  readonly closing?: ClosingFile;
  /** SHA-256 en hexadecimal de los archivos de los que deriva. */
  readonly sources: {
    readonly 'project.json': string;
    readonly 'design/scoreboard.json': string;
  };
}

export interface IntroFile {
  /** Alrededor de las pantallas si el vídeo no es 16:9. */
  readonly background: Color;
  /** En orden. Cada una mide `INTRO_SIZE`. */
  readonly screens: readonly IntroScreenFile[];
}

interface IntroScreenFile {
  /** Ruta en el ZIP, p. ej. `overlay/intro/0001.svg`. */
  readonly frame: string;
  readonly durationMs: Milliseconds;
  /** Sin fondo: detrás y alrededor se ve el primer fotograma de la grabación (P3). Falta si no. */
  readonly transparent?: true;
}

/** Encima de la grabación y del marcador, en tiempos de la grabación, con fundido de entrada y salida. */
export interface LayerFile {
  /** Ruta en el ZIP, p. ej. `overlay/layers/0001.svg`, de `INTRO_SIZE`. */
  readonly frame: string;
  readonly fromMs: Milliseconds;
  /** Sin incluirlo. */
  readonly toMs: Milliseconds;
  readonly fadeMs: Milliseconds;
}

export type SponsorPieceFile = SponsorFramesFile | SponsorTickerFile;

/** Una pieza de imágenes quietas, que se coloca como el marcador a escala 1. */
interface SponsorFramesFile {
  readonly kind: 'frames';
  /** De todas sus imágenes, en unidades de diseño. */
  readonly size: { readonly width: number; readonly height: number };
  readonly position: SponsorPosition;
  /** De entrada, de salida y entre una imagen y la siguiente; 0, sin fundido. */
  readonly fadeMs: Milliseconds;
  /** Como los del marcador; `frame: null`, no se ve. El último dura hasta el final de la grabación. */
  readonly states: readonly TimelineState[];
}

/** La barra de desplazamiento: una tira que se repite, sobre una franja de todo el ancho. */
interface SponsorTickerFile {
  readonly kind: 'ticker';
  /** Ruta en el ZIP de la tira, una sola vez y sin fondo. */
  readonly strip: string;
  /** De la tira, en unidades de diseño; su alto es el de la franja. */
  readonly size: { readonly width: number; readonly height: number };
  readonly edge: 'top' | 'bottom';
  /** En anchos del vídeo por segundo, hacia la izquierda. */
  readonly speed: number;
  readonly background: { readonly color: Color; readonly opacity: number };
  /** Cuándo se ve. En cada uno empieza desde el principio. */
  readonly intervals: readonly {
    readonly fromMs: Milliseconds;
    /** Sin incluirlo; `null`: hasta el final de la grabación. */
    readonly toMs: Milliseconds | null;
  }[];
}

interface ClosingFile {
  /** Ruta en el ZIP, de `INTRO_SIZE`. Alrededor, `intro.background`. */
  readonly frame: string;
  readonly durationMs: Milliseconds;
}

/** De todas las pantallas de la presentación, en unidades de diseño. */
export const INTRO_SIZE = { width: 1920, height: 1080 } as const;

export interface TimelineState {
  readonly fromMs: Milliseconds;
  /** Ruta en el ZIP, p. ej. `overlay/frames/0001.svg`; `null`: no se ve, porque la portada está encima. */
  readonly frame: string | null;
}

/** `metadata/version.json` */
export interface VersionFile {
  readonly schema_version: number;
  readonly application: string;
  readonly version: string;
  readonly createdAt: Timestamp;
}
