// Paquete ZIP de un proyecto (D7). Documentado en docs/formato-proyecto.md.
import { APP_NAME, APP_VERSION } from '../domain/app-info';
import { activeDesign } from '../domain/designs';
import { initialMatchState } from '../domain/match-state';
import {
  INTRO_LOGO_SIZE,
  drawPresentationScreen,
} from '../domain/presentation-svg';
import { COVER_FADE_MS, coverOver, shownScreens } from '../domain/presentation';
import {
  coverImageFile,
  LOGO_FILES,
  packageVersion,
  sponsorImageFile,
  type CoverDesignFile,
  type ProjectFile,
  type ScoreboardFile,
  type TeamFile,
  type IntroFile,
  type LayerFile,
  type SponsorFile,
  type SponsorPieceFile,
  type TimelineFile,
  type TimelineState,
  type VersionFile,
} from '../domain/package-format';
import type {
  CoverDesign,
  Milliseconds,
  PerTeam,
  Presentation,
  Project,
  ScoreboardDesign,
  SponsorPiece,
  Team,
  TeamId,
  TeamLogo,
} from '../domain/project';
import { drawScoreboard, scoreboardSlots, scoreboardState, type TextMeasurer } from '../domain/scoreboard-svg';
import type { Sponsor } from '../domain/sponsor';
import {
  layeredPieces,
  pieceSponsors,
  SPONSOR_FADE_MS,
  sponsorAppearances,
  TICKER_SPEEDS,
  type SponsorAppearance,
} from '../domain/sponsor-pieces';
import {
  drawClosing,
  drawSponsorPiece,
  drawTickerStrip,
  piecePosition,
  sponsorLogoBox,
  sponsorPieceSize,
} from '../domain/sponsor-svg';
import { scoreboardChanges, timelineProblems } from '../domain/timeline';
import { createZip, type ZipFile } from './zip-writer';

export interface ExportOptions {
  readonly measure: TextMeasurer;
  readonly now?: Date;
  /** La de la aplicación, salvo en las pruebas de los paquetes de `fixtures/`, que no deben cambiar con cada versión. */
  readonly version?: string;
  /** Prepara los escudos para el marcador: en el navegador, `withScoreboardLogos`. */
  readonly reduceLogos: (
    teams: PerTeam<Team>,
    design: ScoreboardDesign,
  ) => Promise<PerTeam<Team>>;
  /** Prepara un logo de patrocinador para verse dentro de esa caja, en unidades de diseño: en el navegador, `withLogoIn`. */
  readonly reduceLogo: (
    logo: TeamLogo,
    box: { readonly width: number; readonly height: number },
  ) => Promise<TeamLogo>;
}

/**
 * Hasta dónde se calculan las piezas de patrocinio si no se sabe lo que dura la grabación; lo que pase
 * de su final no se ve.
 */
const UNKNOWN_VIDEO_MS: Milliseconds = 6 * 60 * 60 * 1000;

/**
 * Exporta también los proyectos incompletos, marcados como no aptos para vídeo: antes de llamar,
 * hay que avisar de los `timelineProblems`.
 */
export async function exportProject(project: Project, options: ExportOptions): Promise<Blob> {
  return createZip(await packageFiles(project, options));
}

export async function packageFiles(
  project: Project,
  {
    measure,
    now = new Date(),
    reduceLogos,
    reduceLogo,
    version = APP_VERSION,
  }: ExportOptions,
): Promise<ZipFile[]> {
  const design = activeDesign(project);
  const scoreboard: ScoreboardFile = { designs: project.designs };
  const versionFile: VersionFile = {
    schema_version: packageVersion(project),
    application: APP_NAME,
    version,
    createdAt: now.toISOString(),
  };
  const projectFile = json('project.json', toProjectFile(project));
  const scoreboardFile = json('design/scoreboard.json', scoreboard);

  const problems = timelineProblems(project);
  const renderable = problems.length === 0;
  const teams = await reduceLogos(project.teams, design);
  const { size, states, frames } = drawOverlay(project, teams, renderable, measure);
  const introTeams = await reduceLogos(project.teams, {
    ...design,
    sizes: { ...design.sizes, logo: INTRO_LOGO_SIZE },
    scale: 1,
  });
  const intro = drawIntro(project, introTeams, renderable, measure);
  const sponsors = renderable ? await drawSponsors(project, reduceLogo, measure) : null;
  const timeline: TimelineFile = {
    renderable,
    problems,
    size,
    position: design.position,
    scale: design.scale,
    states,
    endMs: project.overlay.endMs,
    intro: intro.file,
    // Solo si hay: los paquetes sin portada encima no cambian.
    ...(intro.layers.length > 0 && { layers: intro.layers }),
    ...sponsors?.timeline,
    sources: {
      'project.json': await sha256(projectFile.bytes),
      'design/scoreboard.json': await sha256(scoreboardFile.bytes),
    },
  };

  return [
    json('metadata/version.json', versionFile),
    projectFile,
    scoreboardFile,
    ...logoFiles(project.teams),
    ...coverImageFiles(project),
    ...sponsorImageFiles(project),
    json('overlay/timeline.json', timeline),
    ...frames,
    ...intro.screens,
    ...intro.layerFrames,
    ...(sponsors?.frames ?? []),
  ];
}

/** Nombre para el archivo, válido en Windows: `2026-12-07 Final.zip`. */
export function exportFileName({ match }: Pick<Project, 'match'>): string {
  const name = `${match.date} ${match.name}`
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Por caracteres completos, para no partir un emoji.
  const short = [...name].slice(0, 80).join('').trim();
  return `${short || 'partido'}.zip`;
}

export function toProjectFile(project: Project): ProjectFile {
  const { id, createdAt, updatedAt, match, teams, rules } = project;
  const { initialState, events, overlay, activeDesignId } = project;
  return {
    id,
    createdAt,
    updatedAt,
    match,
    teams: { A: toTeamFile(teams.A, 'A'), B: toTeamFile(teams.B, 'B') },
    rules,
    initialState,
    events,
    overlay,
    activeDesignId,
    presentation: toPresentationFile(project.presentation),
    ...(project.liveSource && { liveSource: project.liveSource }),
    ...(project.sponsors && { sponsors: project.sponsors.map(toSponsorFile) }),
    ...(project.sponsorPieces && { sponsorPieces: project.sponsorPieces }),
  };
}

function toSponsorFile({ logo, ...sponsor }: Sponsor): SponsorFile {
  return {
    ...sponsor,
    logo: { file: sponsorImageFile(sponsor.id), width: logo.width, height: logo.height },
  };
}

/** Los logos de los patrocinadores del proyecto (S5), también los que no usa ninguna pieza. */
function sponsorImageFiles({ sponsors = [] }: Pick<Project, 'sponsors'>): ZipFile[] {
  return sponsors.map(({ id, logo }) => ({ name: sponsorImageFile(id), bytes: logo.png }));
}

function toPresentationFile({ cover, lineup }: Presentation): ProjectFile['presentation'] {
  const { design, ...screen } = cover;
  return { cover: design ? { ...screen, design: toCoverDesignFile(design) } : screen, lineup };
}

function toCoverDesignFile(design: CoverDesign): CoverDesignFile {
  const images = Object.entries(design.images).map(([id, { width, height }]) => [
    id,
    { file: coverImageFile(id), width, height },
  ]);
  return { ...design, images: Object.fromEntries(images) };
}

/** Las imágenes de la portada (P2). */
function coverImageFiles({ presentation }: Pick<Project, 'presentation'>): ZipFile[] {
  const images = presentation.cover.design?.images ?? {};
  return Object.entries(images).map(([id, { png }]) => ({ name: coverImageFile(id), bytes: png }));
}

function toTeamFile(team: Team, id: TeamId): TeamFile {
  const { logo } = team;
  return {
    ...team,
    logo: logo && { file: LOGO_FILES[id], width: logo.width, height: logo.height },
  };
}

function logoFiles(teams: PerTeam<Team>): ZipFile[] {
  return (['A', 'B'] as const).flatMap((id) => {
    const { logo } = teams[id];
    return logo ? [{ name: LOGO_FILES[id], bytes: logo.png }] : [];
  });
}

/** Una imagen por marcador distinto. Si no es apto para vídeo, ninguna. */
function drawOverlay(
  project: Project,
  teams: PerTeam<Team>,
  renderable: boolean,
  measure: TextMeasurer,
): { size: TimelineFile['size']; states: TimelineState[]; frames: ZipFile[] } {
  const design = activeDesign(project);
  const initial = scoreboardState(project, initialMatchState(project));
  const slots = scoreboardSlots(project);
  const { width, height } = drawScoreboard(design, teams, initial, measure, slots);

  const names = new Map<string, string>();
  const states: TimelineState[] = [];
  for (const { fromMs, state } of renderable ? scoreboardChanges(project) : []) {
    if (!state) {
      states.push({ fromMs, frame: null });
      continue;
    }
    const { svg } = drawScoreboard(design, teams, state, measure, slots);
    const number = String(names.size + 1).padStart(4, '0');
    const frame = names.get(svg) ?? `overlay/frames/${number}.svg`;
    names.set(svg, frame);
    if (states.at(-1)?.frame !== frame) states.push({ fromMs, frame });
  }
  const frames = [...names].map(([svg, name]) => ({ name, bytes: encode(svg) }));
  return { size: { width, height }, states, frames };
}

/**
 * Las pantallas de la presentación que se ven: antes de la grabación o, la portada, encima (P4). Si no
 * es apto para vídeo, ninguna, como el marcador.
 */
function drawIntro(
  project: Project,
  teams: PerTeam<Team>,
  renderable: boolean,
  measure: TextMeasurer,
): { file: IntroFile; screens: ZipFile[]; layers: LayerFile[]; layerFrames: ZipFile[] } {
  const design = activeDesign(project);
  const cover = project.presentation.cover.design;
  const source = { match: project.match, teams, design, ...(cover && { cover }) };
  const shown = renderable ? shownScreens(project) : [];
  const screens = shown.map(({ kind }, index) => ({
    name: `overlay/intro/${String(index + 1).padStart(4, '0')}.svg`,
    bytes: encode(drawPresentationScreen(kind, source, measure)),
  }));
  const over = renderable ? coverOver(project) : null;
  const layerFrames = over
    ? [{ name: 'overlay/layers/0001.svg', bytes: encode(drawPresentationScreen('cover', source, measure)) }]
    : [];
  const transparent = cover?.background.kind === 'transparent';
  return {
    file: {
      background: design.colors.background,
      screens: shown.map(({ kind, durationMs }, index) => ({
        frame: screens[index]!.name,
        durationMs,
        // Sin fondo: deja ver el primer fotograma (P3).
        ...(kind === 'cover' && transparent && { transparent: true as const }),
      })),
    },
    screens,
    layers: over
      ? [{ frame: layerFrames[0]!.name, fromMs: over.fromMs, toMs: over.toMs, fadeMs: COVER_FADE_MS }]
      : [],
    layerFrames,
  };
}

/** Las piezas de patrocinio y la pantalla final (S5). Las que no llegan a verse no se incluyen. */
async function drawSponsors(
  project: Project,
  reduceLogo: NonNullable<ExportOptions['reduceLogo']>,
  measure: TextMeasurer,
): Promise<{ timeline: Pick<TimelineFile, 'sponsors' | 'closing'>; frames: ZipFile[] }> {
  const design = activeDesign(project);
  const durationMs = project.match.videoDurationMs ?? UNKNOWN_VIDEO_MS;
  const frames: ZipFile[] = [];
  const addFrame = (svg: string): string => {
    const name = `overlay/sponsors/${String(frames.length + 1).padStart(4, '0')}.svg`;
    frames.push({ name, bytes: encode(svg) });
    return name;
  };
  /** Los de una pieza, con los logos al tamaño en que se ven en ella. */
  const sponsorsOf = (piece: SponsorPiece): Promise<Sponsor[]> => {
    const own = pieceSponsors(project, piece);
    const box = sponsorLogoBox(piece, own.length);
    return Promise.all(own.map(async (one) => ({ ...one, logo: await reduceLogo(one.logo, box) })));
  };

  const pieces: SponsorPieceFile[] = [];
  for (const { piece, appearances } of layeredPieces(sponsorAppearances(project, durationMs))) {
    if (piece.kind === 'closing' || appearances.length === 0) continue;
    const own = await sponsorsOf(piece);
    if (piece.kind === 'ticker') {
      const { svg, width, height } = drawTickerStrip(piece, own, design, measure);
      pieces.push({
        kind: 'ticker',
        strip: addFrame(svg),
        size: { width, height },
        edge: piece.edge,
        speed: TICKER_SPEEDS[piece.speed],
        background: piece.background,
        intervals: appearances.map(({ fromMs, toMs }) => ({
          fromMs,
          toMs: toMs < durationMs ? toMs : null,
        })),
      });
      continue;
    }
    const names = new Map<string, string>();
    const frameOf = ({ sponsorIds }: SponsorAppearance): string => {
      const key = sponsorIds.join(' ');
      let name = names.get(key);
      if (name === undefined) {
        const shown = own.filter(({ id }) => sponsorIds.includes(id));
        names.set(key, (name = addFrame(drawSponsorPiece(piece, shown, own, design, measure).svg)));
      }
      return name;
    };
    pieces.push({
      kind: 'frames',
      size: sponsorPieceSize(piece, own),
      position: piecePosition(piece),
      // El logo fijo está o no está; lo demás va cambiando.
      fadeMs: piece.kind === 'fixed' ? 0 : SPONSOR_FADE_MS,
      states: sponsorStates(appearances, frameOf, durationMs),
    });
  }

  const closing = project.sponsorPieces?.find((piece) => piece.kind === 'closing');
  const thanked = closing ? await sponsorsOf(closing) : [];
  return {
    timeline: {
      ...(pieces.length > 0 && { sponsors: { pieces } }),
      ...(closing &&
        thanked.length > 0 && {
          closing: {
            frame: addFrame(drawClosing(closing, thanked, design, measure).svg),
            durationMs: closing.durationMs,
          },
        }),
    },
    frames,
  };
}

/** Los tramos como cambios: entre dos que no se tocan, y tras el último si termina antes que la grabación, nada. */
function sponsorStates(
  appearances: readonly SponsorAppearance[],
  frameOf: (appearance: SponsorAppearance) => string,
  durationMs: Milliseconds,
): TimelineState[] {
  return appearances.flatMap((shown, index) => {
    const state = { fromMs: shown.fromMs, frame: frameOf(shown) };
    const nextMs = appearances[index + 1]?.fromMs ?? durationMs;
    return shown.toMs < nextMs ? [state, { fromMs: shown.toMs, frame: null }] : [state];
  });
}

function json(name: string, content: object): ZipFile {
  return { name, bytes: encode(`${JSON.stringify(content, null, 2)}\n`) };
}

function encode(text: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(text);
}

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
