// Validación de los archivos de origen del paquete; la del partido en directo, en `cloud-match.ts`.
// Solo pasa lo que el modelo conoce: lo demás se descarta. Se admite todo lo que la aplicación permite
// guardar, también eventos por completar.
import { normalizeReadCode } from '../domain/live-cloud';
import { usedCoverImages } from '../domain/cover';
import {
  coverImageFile,
  LOGO_FILES,
  sponsorImageFile,
  type CoverDesignFile,
  type CoverImagePath,
  type ImageFile,
  type PresentationFile,
  type ProjectFile,
  type ScoreboardFile,
  type SponsorFile,
  type SponsorImagePath,
  type TeamFile,
} from '../domain/package-format';
import {
  COVER_DATA_KINDS,
  FONT_FAMILIES,
  type Anchor,
  type CoverBackground,
  type CoverBox,
  type CoverElement,
  type CoverElementStyle,
  type CoverPlacement,
  type CoverVeil,
  type InitialState,
  type LiveSource,
  type Player,
  type PresentationScreen,
  type PreviousSets,
  type ScoreboardDesign,
  type SponsorPiece,
  type SponsorPosition,
  type SponsorWindow,
  type TeamId,
  type TickerPiece,
  type TickerSchedule,
} from '../domain/project';
import { isSponsorId, SPONSOR_NAME_MAX, SPONSOR_SLOGAN_MAX } from '../domain/sponsor';
import {
  CLOSING_TITLE_MAX,
  PIECE_LIMITS,
  sponsorPiecesProblem,
} from '../domain/sponsor-pieces';
import {
  MAX_NAME_LENGTH,
  MAX_PLAYER_NUMBER,
  MAX_SCREEN_MS,
  MIN_SCREEN_MS,
  playerProblems,
} from '../domain/presentation';
import { validateInitialState } from '../domain/volleyball-rules';
import { PackageError } from './package-error';
import {
  check,
  color,
  filled,
  flag,
  id,
  integer,
  invalid,
  isObject,
  list,
  listById,
  measure,
  nullable,
  number,
  object,
  oneOf,
  optional,
  percent,
  perTeam,
  score,
  string,
  teamId,
  text,
  timestamp,
  variant,
  withoutMissing,
  type Parser,
} from './parsers';
import { event, matchRules } from './cloud-match';

export function parseProjectFile(value: unknown): ProjectFile {
  const project = projectFile(value, 'project.json');
  const [reason] = validateInitialState(project.rules, project.initialState);
  if (reason) throw new PackageError(`El estado inicial del proyecto no es válido. ${reason}`);
  for (const team of ['A', 'B'] as const) {
    const { name, players } = project.teams[team];
    const [problem] = playerProblems(players);
    if (problem) throw new PackageError(`La alineación de ${name || `el equipo ${team}`} no es válida. ${problem}`);
  }
  const problem = sponsorPiecesProblem(project.sponsorPieces ?? [], project.sponsors ?? []);
  if (problem) throw new PackageError(`Los patrocinadores del proyecto no son válidos. ${problem}`);
  return project;
}

export function parseScoreboardFile(value: unknown, activeDesignId: string): ScoreboardFile {
  const file = scoreboardFile(value, 'design/scoreboard.json');
  if (!file.designs.some((design) => design.id === activeDesignId)) {
    throw new PackageError('El paquete no contiene el diseño de marcador que usa el proyecto.');
  }
  return file;
}

// --- project.json ---

type LogoFile = NonNullable<TeamFile['logo']>;

/** Los nombres no pasan de `MAX_NAME_LENGTH`. */
const shortText = string((value) => value.length <= MAX_NAME_LENGTH);

const player = object<Player>({
  number: integer(0, MAX_PLAYER_NUMBER),
  name: shortText,
  libero: flag,
  captain: optional(flag, false),
});

const screen = object<PresentationScreen>({
  enabled: flag,
  durationMs: integer(MIN_SCREEN_MS, MAX_SCREEN_MS),
});

// --- Portada personalizada (P1, P2) ---

/** Forma parte del nombre de su archivo en el paquete. */
const imageId = string((value) => /^[a-z\d-]{1,40}$/.test(value));
/** Sin tamaño no se vería ni se podría seleccionar. */
const side = check<number>((value) => typeof value === 'number' && value > 0 && value <= 100);
const absent = check<undefined>((value) => value === undefined);

const coverElementBase = {
  id,
  visible: flag,
  box: object<CoverBox>({ x: percent, y: percent, width: side, height: side }),
  style: withoutMissing(
    object<CoverElementStyle>({
      color: optional<string | undefined>(color, undefined),
      opacity: optional<number | undefined>(number(0, 1), undefined),
      align: optional<CoverElementStyle['align']>(oneOf('start', 'middle', 'end'), undefined),
      fontFamily: optional<CoverElementStyle['fontFamily']>(oneOf(...FONT_FAMILIES), undefined),
    }),
  ),
  text: absent,
  image: absent,
};

const coverElement = withoutMissing(
  variant<CoverElement>('kind', {
    ...Object.fromEntries(
      COVER_DATA_KINDS.map((kind) => [
        kind,
        // Los de los datos se identifican por su tipo: no puede haber dos.
        object<CoverElement>({ ...coverElementBase, id: oneOf(kind), kind: oneOf(kind) }),
      ]),
    ),
    text: object<CoverElement>({ ...coverElementBase, kind: oneOf('text'), text }),
    image: object<CoverElement>({ ...coverElementBase, kind: oneOf('image'), image: imageId }),
  }),
);

type BackgroundOf<Kind extends CoverBackground['kind']> = Extract<CoverBackground, { kind: Kind }>;

const coverBackground = withoutMissing(
  variant<CoverBackground>('kind', {
    color: object<BackgroundOf<'color'>>({
      kind: oneOf('color'),
      color: optional<string | undefined>(color, undefined),
    }),
    gradient: object<BackgroundOf<'gradient'>>({
      kind: oneOf('gradient'),
      from: color,
      to: color,
      angle: number(0, 360),
    }),
    image: object<BackgroundOf<'image'>>({
      kind: oneOf('image'),
      image: imageId,
      fit: oneOf('contain', 'cover'),
    }),
    transparent: object<BackgroundOf<'transparent'>>({ kind: oneOf('transparent') }),
  }),
);

const coverPlacement = variant<CoverPlacement>('kind', {
  before: object<Extract<CoverPlacement, { kind: 'before' }>>({ kind: oneOf('before') }),
  over: object<Extract<CoverPlacement, { kind: 'over' }>>({
    kind: oneOf('over'),
    startMs: integer(0),
  }),
});

const coverImages: Parser<CoverDesignFile['images']> = (value, path) => {
  if (!isObject(value) || Array.isArray(value)) throw invalid(path);
  const images = Object.entries(value).map(([key, image]) => {
    const where = `${path} → ${key}`;
    const parse = object<ImageFile<CoverImagePath>>({
      file: oneOf(coverImageFile(imageId(key, where))),
      width: integer(1),
      height: integer(1),
    });
    return [key, parse(image, where)] as const;
  });
  return Object.fromEntries(images);
};

const coverDesignFields = object<CoverDesignFile>({
  template: oneOf('classic', 'versus', 'lower-third'),
  placement: coverPlacement,
  background: coverBackground,
  veil: object<CoverVeil>({ color, opacity: number(0, 1) }),
  elements: listById(coverElement),
  images: coverImages,
});

/** Con justo las imágenes que se usan: ni falta ninguna ni sobra (P2). */
const coverDesign: Parser<CoverDesignFile> = (value, path) => {
  const design = coverDesignFields(value, path);
  const used = usedCoverImages(design);
  const stored = Object.keys(design.images);
  if (stored.length !== used.size || stored.some((key) => !used.has(key))) {
    throw invalid(`${path} → images`);
  }
  return design;
};

const coverScreen = withoutMissing(
  object<PresentationFile['cover']>({
    enabled: flag,
    durationMs: integer(MIN_SCREEN_MS, MAX_SCREEN_MS),
    design: optional<CoverDesignFile | undefined>(coverDesign, undefined),
  }),
);

const teamFile = (team: TeamId) =>
  object<TeamFile>({
    name: shortText,
    abbreviation: shortText,
    shortName: shortText,
    colors: object<TeamFile['colors']>({ primary: color, secondary: color, text: color }),
    logo: nullable(
      object<LogoFile>({
        file: oneOf<LogoFile['file']>(LOGO_FILES[team]),
        width: integer(1),
        height: integer(1),
      }),
    ),
    players: list(player),
  });


// --- Patrocinadores (S1, S2) ---

const anchor = oneOf<Anchor>(
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
);
const position = object<SponsorPosition>({ anchor, offsetX: percent, offsetY: percent });

const sponsorFields = object<SponsorFile>({
  id: check<string>(isSponsorId),
  name: string((value) => value.trim() !== '' && value.length <= SPONSOR_NAME_MAX),
  slogan: string((value) => value.length <= SPONSOR_SLOGAN_MAX),
  updatedAt: timestamp,
  logo: object<ImageFile<SponsorImagePath>>({
    file: check<SponsorImagePath>((value) => typeof value === 'string'),
    width: integer(1),
    height: integer(1),
  }),
});

const sponsor: Parser<SponsorFile> = (value, path) => {
  const parsed = sponsorFields(value, path);
  if (parsed.logo.file !== sponsorImageFile(parsed.id)) throw invalid(`${path} → logo → file`);
  return parsed;
};

const within = ({ min, max }: { readonly min: number; readonly max: number }) => number(min, max);
const msWithin = ({ min, max }: { readonly min: number; readonly max: number }) => integer(min, max);

type PieceOf<Kind extends SponsorPiece['kind']> = Extract<SponsorPiece, { kind: Kind }>;

const pieceBase = { id, sponsorIds: list(text) };

const sponsorWindow = variant<SponsorWindow>('kind', {
  all: object<Extract<SponsorWindow, { kind: 'all' }>>({ kind: oneOf('all') }),
  range: object<Extract<SponsorWindow, { kind: 'range' }>>({
    kind: oneOf('range'),
    fromMs: integer(0),
    toMs: integer(1),
  }),
});

const sponsorPiece = variant<SponsorPiece>('kind', {
  fixed: object<PieceOf<'fixed'>>({
    ...pieceBase,
    kind: oneOf('fixed'),
    arrangement: oneOf('row', 'column'),
    position,
    size: within(PIECE_LIMITS.logoSize),
    opacity: within(PIECE_LIMITS.opacity),
    window: sponsorWindow,
  }),
  carousel: object<PieceOf<'carousel'>>({
    ...pieceBase,
    kind: oneOf('carousel'),
    position,
    size: within(PIECE_LIMITS.logoSize),
    everyMs: msWithin(PIECE_LIMITS.carouselEveryMs),
    window: sponsorWindow,
  }),
  ticker: object<PieceOf<'ticker'>>({
    ...pieceBase,
    kind: oneOf('ticker'),
    edge: oneOf('top', 'bottom'),
    height: within(PIECE_LIMITS.tickerHeight),
    speed: oneOf('slow', 'medium', 'fast'),
    showSlogans: flag,
    background: object<TickerPiece['background']>({ color, opacity: number(0, 1) }),
    schedule: variant<TickerSchedule>('kind', {
      always: object<Extract<TickerSchedule, { kind: 'always' }>>({ kind: oneOf('always') }),
      every: object<Extract<TickerSchedule, { kind: 'every' }>>({
        kind: oneOf('every'),
        everyMs: msWithin(PIECE_LIMITS.tickerEveryMs),
        durationMs: msWithin(PIECE_LIMITS.tickerDurationMs),
      }),
    }),
  }),
  bumper: object<PieceOf<'bumper'>>({
    ...pieceBase,
    kind: oneOf('bumper'),
    position,
    durationMs: msWithin(PIECE_LIMITS.bumperDurationMs),
    everyMs: msWithin(PIECE_LIMITS.bumperEveryMs),
  }),
  breaks: object<PieceOf<'breaks'>>({
    ...pieceBase,
    kind: oneOf('breaks'),
    timeouts: flag,
    betweenSets: flag,
    timeoutMs: msWithin(PIECE_LIMITS.timeoutMs),
  }),
  closing: object<PieceOf<'closing'>>({
    ...pieceBase,
    kind: oneOf('closing'),
    title: string((value) => value.length <= CLOSING_TITLE_MAX),
    durationMs: msWithin(PIECE_LIMITS.closingMs),
  }),
});

const projectFile = withoutMissing(object<ProjectFile>({
  id,
  createdAt: timestamp,
  updatedAt: timestamp,
  match: object<ProjectFile['match']>({
    name: filled,
    date: text,
    competition: text,
    category: text,
    time: string((value) => value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value)),
    venue: text,
    note: text,
    videoDurationMs: nullable(integer(1)),
  }),
  teams: object<ProjectFile['teams']>({ A: teamFile('A'), B: teamFile('B') }),
  rules: matchRules,
  initialState: object<InitialState>({
    setNumber: integer(1),
    previousSets: variant<PreviousSets>('kind', {
      results: object<Extract<PreviousSets, { kind: 'results' }>>({
        kind: oneOf('results'),
        results: list(score),
      }),
      won: object<Extract<PreviousSets, { kind: 'won' }>>({ kind: oneOf('won'), won: score }),
    }),
    score,
    serving: teamId,
    timeouts: score,
  }),
  events: listById(event),
  overlay: object<ProjectFile['overlay']>({
    start: oneOf('video_start', 'first_set_start'),
    endMs: nullable(integer(0)),
  }),
  activeDesignId: id,
  presentation: object<PresentationFile>({ cover: coverScreen, lineup: screen }),
  liveSource: optional<LiveSource | undefined>(
    object<LiveSource>({ code: string((value) => normalizeReadCode(value) === value), setNumber: nullable(integer(1)) }),
    undefined,
  ),
  sponsors: optional<readonly SponsorFile[] | undefined>(listById(sponsor), undefined),
  sponsorPieces: optional<readonly SponsorPiece[] | undefined>(listById(sponsorPiece), undefined),
}));

// --- design/scoreboard.json ---

const design = object<ScoreboardDesign>({
  id,
  name: text,
  layout: oneOf('horizontal', 'compact'),
  nameStyle: oneOf('full', 'short', 'abbreviation'),
  visible: object<ScoreboardDesign['visible']>({
    name: perTeam(flag),
    logo: perTeam(flag),
    score: flag,
    setsWon: flag,
    serve: flag,
    timeouts: flag,
    timeoutNotice: flag,
    previousSets: optional(flag, false),
  }),
  colors: object<ScoreboardDesign['colors']>({
    primary: color,
    secondary: color,
    background: color,
    text: color,
  }),
  useTeamColors: flag,
  fontFamily: oneOf(...FONT_FAMILIES),
  sizes: object<ScoreboardDesign['sizes']>({ score: measure, name: measure, logo: measure }),
  opacity: number(0, 1),
  border: object<ScoreboardDesign['border']>({ width: measure, color }),
  radius: measure,
  gap: measure,
  finish: optional(oneOf('flat', 'broadcast'), 'flat'),
  position,
  scale: number(0.01, 100),
});

const scoreboardFile = object<ScoreboardFile>({ designs: listById(design) });

