// Vista previa de los patrocinadores (S6): las piezas sobre un fotograma del vídeo del proyecto, con el
// marcador, una barra de tiempo para ver qué se ve en cada momento y los avisos de solape. Dibuja con las
// mismas funciones que el paquete (`sponsorAppearances`, `drawSponsorPiece`…), así que lo que se ve es lo que
// saldrá en el vídeo.
import { activeDesign } from '../domain/designs';
import { coverOver } from '../domain/presentation';
import type { Milliseconds, Project, SponsorPiece, SponsorPosition } from '../domain/project';
import {
  nudgePosition,
  placeScoreboard,
  positionOf,
  type Placement,
  type Size,
} from '../domain/scoreboard-placement';
import { drawScoreboard, scoreboardSlots, type TextMeasurer } from '../domain/scoreboard-svg';
import { changeSponsorPiece } from '../domain/sponsor-edit';
import {
  appearanceAt,
  closingMs,
  layeredPieces,
  pieceSizeProblems,
  PIECE_LABELS,
  pieceSponsors,
  sponsorAppearances,
  tickerOffset,
  type PieceAppearances,
} from '../domain/sponsor-pieces';
import {
  drawClosing,
  drawSponsorPiece,
  drawTickerStrip,
  piecePosition,
  type PlacedPiece,
} from '../domain/sponsor-svg';
import { pieceBox, sponsorWarnings } from '../domain/sponsor-warnings';
import { scoreboardPreview } from '../domain/timeline';
import { formatTime } from '../domain/video-time';
import type { ProjectStore } from '../services/project-store';
import type { VideoPlayer } from '../services/video-player';
import { makeMovable } from './drag';
import { element } from '../util/element';
import { row } from './field';
import { placedScoreboard, scoreboardAssets } from './scoreboard-picture';
import { createStage } from './stage';

const SVG = 'http://www.w3.org/2000/svg';
/** Sin vídeo, un fotograma de este tamaño. */
const NEUTRAL: Size = { width: 1920, height: 1080 };
/** Sin vídeo ni eventos, cuánto se puede recorrer. */
const MIN_RECORDING_MS: Milliseconds = 5 * 60_000;
const MAX_JUMPS = 80;
const MAX_STRIPS = 200;

/** Las que se dibujan a su tamaño en el vídeo: todas menos la barra y la pantalla final. */
const isPlaced = (piece: SponsorPiece): piece is PlacedPiece => piece.kind !== 'ticker' && piece.kind !== 'closing';
/** Las que además se pueden arrastrar: «Pausas» va siempre en el centro. */
type MovablePiece = Extract<SponsorPiece, { kind: 'fixed' | 'carousel' | 'bumper' }>;
const isMovable = (piece: SponsorPiece): piece is MovablePiece => isPlaced(piece) && piece.kind !== 'breaks';

/** Lo que dura la grabación para la vista previa: la del vídeo, la guardada o la del último evento. */
function previewRecordingMs(project: Project, player: VideoPlayer | null): Milliseconds {
  const known = player?.durationMs ?? project.match.videoDurationMs;
  if (known !== null && known !== undefined && known > 0) return known;
  const lastEvent = Math.max(0, ...project.events.map((event) => event.videoTimeMs ?? 0));
  return Math.max(MIN_RECORDING_MS, lastEvent + 60_000);
}

function parsed(svg: string): SVGElement {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement as unknown as SVGElement;
  return document.importNode(root, true);
}

/** El dibujo como un `<svg>` anidado en el sitio y con el tamaño indicados, en píxeles del vídeo. */
function placed(svg: string, { x, y, width, height }: Placement): SVGElement {
  const node = parsed(svg);
  for (const [name, value] of Object.entries({ x, y, width, height })) node.setAttribute(name, String(value));
  return node;
}

interface TickerLayer {
  readonly piece: Extract<SponsorPiece, { kind: 'ticker' }>;
  readonly strips: readonly SVGElement[];
  readonly stripPx: number;
  readonly videoWidth: number;
  /** Cuánto lleva ya la barra a la vista en el momento elegido. */
  readonly elapsedMs: Milliseconds;
}

export function createSponsorPreview(store: ProjectStore, signal: AbortSignal, player: VideoPlayer | null) {
  const stored = () => store.state.project!;
  /** Mientras se arrastra una pieza: su posición, que todavía no se ha guardado. */
  let working: { readonly id: string; readonly position: SponsorPosition } | null = null;
  const project = (): Project =>
    working ? changeSponsorPiece(stored(), working.id, { position: working.position }) : stored();

  let timeMs: Milliseconds = 0;
  let loaded: { measure: TextMeasurer; teams: Project['teams'] } | undefined;
  let tickers: TickerLayer[] = [];
  let animationFrame = 0;
  let animationStart = performance.now();
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  // --- Piezas del DOM ---

  const frame = document.createElementNS(SVG, 'svg');
  frame.setAttribute('class', 'preview-frame');
  frame.setAttribute('role', 'group');
  frame.setAttribute('aria-label', 'Vista previa de los patrocinadores sobre el vídeo');
  const picture = document.createElementNS(SVG, 'g');
  /** Encima de todo y siempre los mismos: se pueden agarrar y enfocar mientras se redibuja. */
  const handles = document.createElementNS(SVG, 'g');
  frame.append(picture, handles);
  const stack = element('div', { className: 'preview-stack' }, frame);
  const stage = createStage(stack);

  const slider = element('input', {
    type: 'range',
    min: '0',
    step: '1000',
    value: '0',
    ariaLabel: 'Momento del vídeo',
  });
  const clock = element('output', { className: 'sponsor-preview__time' }, '00:00');
  const jump = element('select', { ariaLabel: 'Ir a una aparición' });
  const caption = element('p', { className: 'ios-group__footer', role: 'status' });
  const warnings = element('ul', { className: 'warnings', ariaLabel: 'Avisos de solape' });

  const node = element(
    'div',
    { className: 'sponsor-preview' },
    stage.node,
    element('div', { className: 'sponsor-preview__bar' }, slider, clock),
  );
  /** Lo que no hace falta tener siempre a la vista. */
  const below = [element('div', { className: 'ios-list' }, row('Ir a', jump)), caption];

  // --- Lo que se ve ---

  const videoSize = (): Size =>
    player?.status === 'ready' && player.media.videoWidth > 0
      ? { width: player.media.videoWidth, height: player.media.videoHeight }
      : NEUTRAL;

  let stateFor: { source: Project; at: ReturnType<typeof scoreboardPreview> } | undefined;
  const scoreboardAt = (at: Milliseconds) => {
    const source = stored();
    if (stateFor?.source !== source) stateFor = { source, at: scoreboardPreview(source) };
    return stateFor.at(at);
  };

  function render() {
    if (!loaded || signal.aborted) return;
    const current = project();
    const video = videoSize();
    const recording = previewRecordingMs(current, player);
    const closing = closingMs(current);
    const design = activeDesign(current);
    const look = design;
    const { measure } = loaded;
    const onClosing = closing > 0 && timeMs >= recording;
    const onVideo = player?.status === 'ready';

    stack.style.aspectRatio = `${video.width} / ${video.height}`;
    stack.style.setProperty('--ratio', String(video.width / video.height));
    stack.classList.toggle('on-video', onVideo);
    if (onVideo && !onClosing) {
      if (player.media.parentNode !== stack) stack.prepend(player.media);
      const seconds = Math.min(timeMs, recording) / 1000;
      if (Math.abs(player.media.currentTime - seconds) > 0.005) player.media.currentTime = seconds;
    } else if (player?.media.parentNode === stack) {
      player.media.remove();
    }
    frame.setAttribute('viewBox', `0 0 ${video.width} ${video.height}`);

    const layers: SVGElement[] = [];
    tickers = [];
    if (onClosing) {
      const piece = current.sponsorPieces!.find(({ kind }) => kind === 'closing')!;
      const drawing = drawClosing(piece as Extract<SponsorPiece, { kind: 'closing' }>, pieceSponsors(current, piece), look, measure);
      layers.push(placed(drawing.svg, { x: 0, y: 0, ...video }));
    } else {
      const shown = sponsorAppearances(current, recording).flatMap((pieceAppearances) => {
        const appearance = appearanceAt(pieceAppearances, timeMs);
        return appearance ? [{ ...pieceAppearances, appearance }] : [];
      });
      for (const { piece, appearance } of layeredPieces(shown)) {
        const sponsors = pieceSponsors(current, piece);
        const visible = sponsors.filter(({ id }) => appearance.sponsorIds.includes(id));
        if (piece.kind === 'ticker') {
          layers.push(tickerLayer(piece, visible, appearance.fromMs, video, look, measure));
        } else if (isPlaced(piece)) {
          const drawing = drawSponsorPiece(piece, visible, sponsors, look, measure);
          const box = placeScoreboard(drawing, { position: piecePosition(piece), scale: 1 }, video);
          layers.push(placed(drawing.svg, box));
        }
      }
      const state = scoreboardAt(timeMs);
      if (state) {
        const drawing = drawScoreboard(design, loaded.teams, state, measure, scoreboardSlots(current));
        layers.push(placedScoreboard(drawing, placeScoreboard(drawing, design, video)) as SVGElement);
      }
    }
    picture.replaceChildren(...layers);
    placeHandles(current, video, onClosing);
    updateMotion();

    clock.textContent = formatTime(timeMs).replace(/\.000$/, '');
    slider.ariaValueText = `${clock.textContent}${onClosing ? ', pantalla final' : ''}`;
    const cover = coverOver(current);
    caption.textContent =
      cover && timeMs >= cover.fromMs && timeMs < cover.toMs
        ? 'La portada va encima del vídeo en este momento: no se ve ninguna pieza.'
        : player && player.status !== 'ready'
          ? 'Sin vídeo se ve un fondo neutro.'
          : '';
  }

  /** La barra, con el fondo y la tira repetida; su movimiento lo pone `updateMotion`. */
  function tickerLayer(
    piece: Extract<SponsorPiece, { kind: 'ticker' }>,
    sponsors: Project['sponsors'] & object,
    fromMs: Milliseconds,
    video: Size,
    look: Parameters<typeof drawTickerStrip>[2],
    measure: TextMeasurer,
  ): SVGElement {
    const unit = Math.min(video.width, video.height) / 1080;
    const height = Math.round(piece.height * unit);
    const strip = drawTickerStrip(piece, sponsors, look, measure);
    const stripPx = (strip.width * height) / strip.height;
    const copies = Math.min(MAX_STRIPS, Math.ceil(video.width / stripPx) + 1);
    const strips = Array.from({ length: copies }, () => placed(strip.svg, { x: 0, y: 0, width: stripPx, height }));
    const bar = document.createElementNS(SVG, 'svg');
    for (const [name, value] of Object.entries({
      x: 0,
      y: piece.edge === 'top' ? 0 : video.height - height,
      width: video.width,
      height,
    })) {
      bar.setAttribute(name, String(value));
    }
    const background = document.createElementNS(SVG, 'rect');
    background.setAttribute('width', '100%');
    background.setAttribute('height', '100%');
    background.setAttribute('fill', piece.background.color);
    background.setAttribute('opacity', String(piece.background.opacity));
    bar.append(background, ...strips);
    tickers.push({ piece, strips, stripPx, videoWidth: video.width, elapsedMs: timeMs - fromMs });
    return bar;
  }

  /** Las barras se mueven con la misma fórmula que en el vídeo; con «reducir movimiento», quietas. */
  function updateMotion() {
    const extra = reduceMotion ? 0 : performance.now() - animationStart;
    for (const { piece, strips, stripPx, videoWidth, elapsedMs } of tickers) {
      const offset = tickerOffset(piece, elapsedMs + extra, videoWidth, stripPx);
      strips.forEach((strip, index) => strip.setAttribute('x', String(index * stripPx - offset)));
    }
    if (tickers.length > 0 && !reduceMotion && animationFrame === 0) {
      animationFrame = requestAnimationFrame(function step() {
        animationFrame = 0;
        if (signal.aborted || tickers.length === 0) return;
        updateMotion();
      });
    }
  }
  signal.addEventListener('abort', () => cancelAnimationFrame(animationFrame));

  // --- Mover las piezas con posición ---

  const handleNodes = new Map<string, SVGRectElement>();

  function placeHandles(current: Project, video: Size, onClosing: boolean) {
    const wanted = new Map<string, { piece: MovablePiece; box: Placement }>();
    if (!onClosing) {
      for (const piece of current.sponsorPieces ?? []) {
        const box = isMovable(piece) ? pieceBox(current, piece, video) : null;
        if (isMovable(piece) && box) wanted.set(piece.id, { piece, box });
      }
    }
    for (const [id, handle] of handleNodes) {
      if (wanted.has(id)) continue;
      handle.remove();
      handleNodes.delete(id);
    }
    for (const [id, { piece, box }] of wanted) {
      const handle = handleNodes.get(id) ?? createHandle(id);
      for (const [name, value] of Object.entries(box)) handle.setAttribute(name, String(value));
      handle.setAttribute(
        'aria-label',
        `Mover «${PIECE_LABELS[piece.kind]}»: arrástrala o usa las flechas; con Mayús, a saltos mayores`,
      );
      if (!handle.parentNode) handles.append(handle);
    }
  }

  function createHandle(id: string): SVGRectElement {
    const handle = document.createElementNS(SVG, 'rect');
    handle.setAttribute('class', 'preview-handle');
    handle.setAttribute('tabindex', '0');
    handle.setAttribute('role', 'button');
    handleNodes.set(id, handle);

    const target = () => {
      const current = project();
      const piece = current.sponsorPieces?.find((candidate) => candidate.id === id);
      const video = videoSize();
      const box = piece && isMovable(piece) ? pieceBox(current, piece, video) : null;
      return piece && isMovable(piece) && box ? { piece, box, video } : null;
    };
    const commit = (position: SponsorPosition) => {
      working = null;
      store.update((current) => changeSponsorPiece(current, id, { position }));
      render();
    };

    makeMovable<{ box: Placement; video: Size; scale: number }>(handle, {
      begin: () => {
        const found = target();
        return found
          ? {
              box: found.box,
              video: found.video,
              scale: found.video.width / frame.getBoundingClientRect().width,
            }
          : null;
      },
      drag: ({ box, video, scale }, dx, dy) => {
        working = { id, position: positionOf({ ...box, x: box.x + dx * scale, y: box.y + dy * scale }, video) };
        render();
      },
      drop: () => {
        if (working) commit(working.position);
      },
      cancel: () => {
        working = null;
        render();
      },
      nudge: (x, y, step) => {
        const found = target();
        if (!found) return false;
        commit(nudgePosition(found.piece.position, found.box, found.video, { x: x * step, y: y * step }));
      },
    });
    return handle;
  }

  // --- Barra de tiempo ---

  function setTime(next: Milliseconds) {
    timeMs = next;
    slider.value = String(next);
    animationStart = performance.now();
    render();
  }
  slider.addEventListener('input', () => setTime(Number(slider.value)));
  jump.addEventListener('change', () => {
    if (jump.value !== '') setTime(Number(jump.value));
    jump.value = '';
  });

  // --- Poner al día con el proyecto ---

  function range(current: Project) {
    const recording = previewRecordingMs(current, player);
    const total = recording + closingMs(current);
    slider.max = String(total);
    if (timeMs > total) timeMs = total;
    slider.value = String(timeMs);
    return recording;
  }

  function jumps(current: Project, recording: Milliseconds): [number, string][] {
    const list: [number, string][] = sponsorAppearances(current, recording).flatMap(
      ({ piece, appearances }: PieceAppearances) =>
        appearances.map(({ fromMs }): [number, string] => [fromMs, `${PIECE_LABELS[piece.kind]} · ${formatTime(fromMs).replace(/\.000$/, '')}`]),
    );
    if (closingMs(current) > 0) list.push([recording, `${PIECE_LABELS.closing} · ${formatTime(recording).replace(/\.000$/, '')}`]);
    return list.sort((a, b) => a[0] - b[0]).slice(0, MAX_JUMPS);
  }

  let requests = 0;
  const assetsFor = (current: Project) => scoreboardAssets(current.teams)(activeDesign(current));
  let assetsKey: { teams: Project['teams']; design: unknown } | undefined;
  let assetsPromise: ReturnType<typeof assetsFor> | undefined;

  async function refresh() {
    const request = ++requests;
    const current = project();
    stage.showSource(current);
    try {
      const design = activeDesign(current);
      if (!assetsPromise || assetsKey?.teams !== current.teams || assetsKey.design !== design) {
        assetsKey = { teams: current.teams, design };
        assetsPromise = assetsFor(current);
      }
      loaded = await assetsPromise;
      if (signal.aborted || request !== requests) return;
      const recording = range(current);
      jump.replaceChildren(
        element('option', { value: '' }, 'Elige una aparición'),
        ...jumps(current, recording).map(([at, text]) => element('option', { value: String(at) }, text)),
      );
      jump.value = '';
      render();
      showWarnings(current, recording);
    } catch (error) {
      console.error('No se ha podido dibujar la vista previa de los patrocinadores', error);
      caption.textContent = 'No se ha podido dibujar la vista previa.';
    }
  }

  function showWarnings(current: Project, recording: Milliseconds) {
    let notes: string[] = [];
    try {
      const { measure } = loaded!;
      notes = [
        ...pieceSizeProblems(current, activeDesign(current), measure),
        ...sponsorWarnings(current, recording, videoSize(), measure),
      ].map(({ pieceId, message }) => {
        const piece = current.sponsorPieces?.find(({ id }) => id === pieceId);
        return `${piece ? `«${PIECE_LABELS[piece.kind]}»: ` : ''}${message}.`;
      });
    } catch (error) {
      console.error('No se han podido calcular los avisos de solape', error);
    }
    warnings.replaceChildren(...notes.map((text) => element('li', {}, text)));
    warnings.hidden = notes.length === 0;
  }

  signal.addEventListener('abort', store.subscribe(() => void refresh()));
  if (player) {
    // Quieto en el momento elegido.
    player.media.pause();
    signal.addEventListener('abort', player.subscribe(() => void refresh()));
    void player.open(stored().id);
    signal.addEventListener('abort', () => player.media.remove());
  }
  void refresh();

  return { node, below, warnings };
}
