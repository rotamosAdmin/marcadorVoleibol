// Vista previa: un fotograma, del vídeo del proyecto o a la resolución elegida, con el marcador
// donde irá.
import { EVENT_LABELS } from '../domain/event-labels';
import { initialMatchState, replay } from '../domain/match-state';
import type { MatchEvent, PerTeam, Project, ScoreboardDesign, Team } from '../domain/project';
import {
  nudgePosition,
  placeScoreboard,
  positionOf,
  type Placement,
  type Size,
} from '../domain/scoreboard-placement';
import {
  drawScoreboard,
  scoreboardSlots,
  scoreboardState,
  type ScoreboardState,
} from '../domain/scoreboard-svg';
import { formatTime } from '../domain/video-time';
import type { VideoPlayer } from '../services/video-player';
import { makeMovable } from './drag';
import { element } from '../util/element';
import { row } from './field';
import { placedScoreboard, scoreboardAssets } from './scoreboard-picture';
import { createStage } from './stage';

const RESOLUTIONS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
] as const;

const SVG = 'http://www.w3.org/2000/svg';
/** Valor de «Resolución» para ver el marcador sobre el vídeo. */
const FRAME = 'video';

type Position = ScoreboardDesign['position'];

interface Moves {
  /** Mientras se arrastra: todavía no se guarda. */
  readonly moving: (position: Position) => void;
  /** Al soltar o con una flecha. */
  readonly moved: (position: Position) => void;
  /** Si el vídeo puede ir aquí: solo cuando esta vista es la que se ve. */
  readonly ownsVideo: () => boolean;
}

/** Los equipos y los eventos no cambian mientras se está en la pantalla de diseño. */
export function createDesignPreview(
  project: Project,
  signal: AbortSignal,
  player: VideoPlayer | null,
  { moving, moved, ownsVideo }: Moves,
) {
  const { teams } = project;
  const moments = momentsOf(project);
  const slots = scoreboardSlots(project);

  const resolution = element(
    'select',
    {},
    ...RESOLUTIONS.map(({ width, height }, index) =>
      element('option', { value: String(index) }, `${width} × ${height}`),
    ),
  );
  resolution.value = '1';
  const moment = element(
    'select',
    {},
    ...moments.map(({ label }, index) => element('option', { value: String(index) }, label)),
  );

  const frame = document.createElementNS(SVG, 'svg');
  frame.setAttribute('class', 'preview-frame');
  frame.setAttribute('role', 'group');
  frame.setAttribute('aria-label', 'Vista previa del marcador sobre el vídeo');
  const picture = document.createElementNS(SVG, 'g');
  /** Encima del marcador: se puede agarrar y enfocar, y no se sustituye al redibujar. */
  const handle = document.createElementNS(SVG, 'rect');
  handle.setAttribute('class', 'preview-handle');
  handle.setAttribute('tabindex', '0');
  handle.setAttribute('role', 'button');
  handle.setAttribute(
    'aria-label',
    'Mover el marcador: arrástralo o usa las flechas; con Mayús, a saltos mayores',
  );
  frame.append(picture, handle);
  const caption = element('p', { className: 'ios-group__footer', role: 'status' });
  /** El momento del vídeo al entrar: la portada lo mueve y al volver se recupera. */
  let frameTimeS: number | null = null;

  const stack = element('div', { className: 'preview-stack' });
  stack.append(frame);
  const stage = createStage(stack);
  stage.showSource(project);
  const screen = element('div', { className: 'preview-screen' }, stage.node);

  const assetsFor = scoreboardAssets(teams);
  let design: ScoreboardDesign;
  let loaded: Awaited<ReturnType<typeof assetsFor>> | undefined;
  /** Dónde ha quedado el marcador, sin el hueco reservado, en píxeles del vídeo. */
  let shown: { video: Size; board: Placement } | undefined;

  const render = () => {
    if (!loaded) return;
    const onVideo = resolution.value === FRAME;
    const video = onVideo
      ? { width: player!.media.videoWidth, height: player!.media.videoHeight }
      : RESOLUTIONS[Number(resolution.value)]!;
    // El vídeo va debajo; si no, la cuadrícula. Solo hay uno: lo coge la vista que se ve.
    const media = player?.media;
    if (onVideo && ownsVideo()) {
      if (media!.parentNode !== stack) {
        stack.prepend(media!);
        if (frameTimeS !== null && media!.currentTime !== frameTimeS) media!.currentTime = frameTimeS;
      }
    } else if (media?.parentNode === stack) media.remove();
    stack.style.aspectRatio = `${video.width} / ${video.height}`;
    stack.style.setProperty('--ratio', String(video.width / video.height));
    stack.classList.toggle('on-video', onVideo);
    const { state } = moments[Number(moment.value)]!;
    const drawing = drawScoreboard(design, loaded.teams, state, loaded.measure, slots);
    const place = placeScoreboard(drawing, design, video);
    const factorX = place.width / drawing.width;
    const factorY = place.height / drawing.height;
    const board = {
      x: place.x + drawing.board.left * factorX,
      y: place.y + drawing.board.top * factorY,
      width: drawing.board.width * factorX,
      height: drawing.board.height * factorY,
    };
    shown = { video, board };

    frame.setAttribute('viewBox', `0 0 ${video.width} ${video.height}`);
    picture.replaceChildren(placedScoreboard(drawing, place));
    for (const [key, value] of Object.entries(board)) handle.setAttribute(key, String(value));
    // Para el letrero o para los sets que aún no se ven.
    const reserves =
      drawing.board.width < drawing.width || drawing.board.height < drawing.height;
    caption.textContent =
      `En un vídeo de ${video.width} × ${video.height}, el marcador ` +
      (reserves ? 'y el hueco que reserva miden ' : 'mide ') +
      `${place.width} × ${place.height} px y ` +
      (reserves ? 'empiezan' : 'empieza') +
      ` en (${place.x}, ${place.y}).`;
  };

  let draws = 0;
  const draw = async () => {
    const request = ++draws;
    try {
      const assets = await assetsFor(design);
      // Solo vale el último cambio.
      if (signal.aborted || request !== draws) return;
      loaded = assets;
      render();
    } catch (error) {
      console.error('No se ha podido dibujar la vista previa', error);
      caption.textContent = 'No se ha podido dibujar la vista previa.';
    }
  };

  // --- Mover el marcador (E5) ---

  const moveTo = (position: Position) => {
    design = { ...design, position };
    render();
  };

  makeMovable<{
    readonly origin: Position;
    readonly video: Size;
    readonly board: Placement;
    /** Píxeles del vídeo por píxel de pantalla. */
    readonly scale: number;
  }>(handle, {
    begin: () =>
      shown
        ? {
            origin: design.position,
            ...shown,
            scale: shown.video.width / frame.getBoundingClientRect().width,
          }
        : null,
    drag: ({ board, video, scale }, x, y) => {
      const position = positionOf(
        { ...board, x: board.x + x * scale, y: board.y + y * scale },
        video,
      );
      moveTo(position);
      moving(position);
    },
    drop: () => moved(design.position),
    cancel: ({ origin }) => {
      moveTo(origin);
      moving(origin);
    },
    nudge: (x, y, step) => {
      if (!shown) return false;
      const position = nudgePosition(design.position, shown.board, shown.video, {
        x: x * step,
        y: y * step,
      });
      moveTo(position);
      moved(position);
    },
  });

  resolution.addEventListener('change', () => void draw());
  moment.addEventListener('change', () => void draw());

  // --- El fotograma del vídeo ---

  /** En cuanto se abre, se ofrece y se elige. */
  const offerFrame = () => {
    if (player?.status !== 'ready' || resolution.querySelector(`[value="${FRAME}"]`)) return;
    const { videoWidth, videoHeight } = player.media;
    frameTimeS = player.media.currentTime;
    const label = `Fotograma del vídeo (${videoWidth} × ${videoHeight})`;
    resolution.prepend(element('option', { value: FRAME }, label));
    resolution.value = FRAME;
    void draw();
  };
  if (player) {
    // Quieto en el momento en que estaba.
    player.media.pause();
    const unsubscribe = player.subscribe(offerFrame);
    signal.addEventListener('abort', () => {
      unsubscribe();
      // Al salir, el vídeo vuelve al momento en que estaba.
      if (frameTimeS !== null && player.media.currentTime !== frameTimeS) player.media.currentTime = frameTimeS;
    });
    void player.open(project.id);
  }

  const momentRow = row('Momento', moment);
  // Con solo el estado inicial no hay nada que elegir.
  momentRow.hidden = moments.length === 1;

  return {
    screen,
    caption,
    /** Van al final de «Formato»; se reutilizan al rehacer los ajustes para no perder lo elegido. */
    resolutionRow: row('Resolución', resolution),
    momentRow,
    /** Vuelve a colocar el marcador; al volver a esta vista, el vídeo con él. */
    redraw: () => render(),
    show(next: ScoreboardDesign) {
      design = next;
      offerFrame();
      void draw();
    },
  };
}

/** El estado inicial y el que deja cada evento. */
function momentsOf(project: Project): { label: string; state: ScoreboardState }[] {
  return [
    {
      label: 'Antes del primer evento',
      state: scoreboardState(project, initialMatchState(project)),
    },
    ...replay(project).map(({ event, state, issues }) => {
      const notice = event.type === 'timeout' && issues.length === 0 ? event.team : null;
      const shown = scoreboardState(project, state, notice);
      return { label: describe(event, project.teams, shown), state: shown };
    }),
  ];
}

function describe(event: MatchEvent, teams: PerTeam<Team>, { score }: ScoreboardState): string {
  return [
    event.videoTimeMs === null ? 'Sin tiempo' : formatTime(event.videoTimeMs),
    EVENT_LABELS[event.type],
    ...('team' in event ? [teams[event.team].name] : []),
    `${score.A}-${score.B}`,
  ].join(' · ');
}
