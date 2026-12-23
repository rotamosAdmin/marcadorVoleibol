// El vídeo del proyecto con el marcador encima, sus controles y los tiempos que faltan (G7).
import { projectHash } from '../routes/routes';
import { activeDesign } from '../domain/designs';
import { checkEvents } from '../domain/event-issues';
import { replaceEvent, syncEvents } from '../domain/event-list';
import type { MatchEvent, Project } from '../domain/project';
import { placeScoreboard } from '../domain/scoreboard-placement';
import { drawScoreboard, scoreboardSlots, type ScoreboardState } from '../domain/scoreboard-svg';
import { scoreboardPreview } from '../domain/timeline';
import { formatTime } from '../domain/video-time';
import type { ProjectStore } from '../services/project-store';
import type { PlayerStatus, VideoPlayer } from '../services/video-player';
import { describeEvent } from './describe-event';
import { element } from '../util/element';
import { expandIcon, filmIcon, paletteIcon, shrinkIcon } from './icons';
import { isTyping, keepFocusOnClick } from './keyboard';
import { createScoreboardImport } from './scoreboard-import';
import { placedScoreboard, scoreboardAssets } from './scoreboard-picture';
import { createStage } from './stage';

const SKIP_MS = 5000;
/** Lo que tarda en ocultarse la barra del modo ampliado sin mover el ratón. */
const IDLE_MS = 3000;
const SVG = 'http://www.w3.org/2000/svg';

const MESSAGES: Record<PlayerStatus, string> = {
  none: 'Elige el vídeo del partido para verlo aquí y tomar de él los tiempos.',
  loading: 'Abriendo el vídeo…',
  ready: '',
  missing: 'El vídeo ya no está donde estaba. Si lo has movido o le has cambiado el nombre, elígelo de nuevo.',
  unplayable:
    'Este vídeo no se puede ver aquí. Puedes anotar, poner los tiempos en «Cronología» y generarlo igualmente en «Vídeo».',
};

/** Para todas las vistas, hasta cerrar la aplicación. */
let showScoreboard = true;

export interface PlayerOptions {
  /**
   * Alto que hay que dejar libre debajo del reproductor. Con él, el vídeo crece con la ventana (D7
   * de `retoques-del-estudio`); sin él, ocupa un tercio del alto.
   */
  readonly reserve?: () => number;
  /** Controles de la vista que flotan sobre el vídeo en el modo ampliado, encima de los suyos. */
  readonly floating?: HTMLElement;
}

export function createPlayerPanel(
  store: ProjectStore,
  signal: AbortSignal,
  player: VideoPlayer,
  options: PlayerOptions = {},
): HTMLElement[] {
  const { id: projectId, teams, liveSource } = store.state.project!;
  const project = () => store.state.project!;
  const { media } = player;

  const message = element('p', { className: 'muted', role: 'status' });
  const error = element('p', { className: 'error', role: 'alert' });
  const choose = button('', () => {
    error.textContent = '';
    player.choose().catch((cause: unknown) => {
      console.error('No se ha podido elegir el vídeo', cause);
      error.textContent = 'No se ha podido elegir o recordar el vídeo.';
    });
  });

  const toDesign = element(
    'a',
    { className: 'button', href: projectHash(projectId, 'design') },
    paletteIcon(),
    'Modificar diseño',
  );
  const importing = createScoreboardImport(store, signal);

  // --- Imagen y marcador ---

  const overlay = document.createElementNS(SVG, 'svg');
  overlay.setAttribute('class', 'player-scoreboard');
  overlay.setAttribute('aria-hidden', 'true');
  const screen = element('div', { className: 'player-screen' }, media);
  screen.append(overlay);
  screen.addEventListener('click', () => player.toggle());
  const stage = createStage(screen);

  const assetsFor = scoreboardAssets(teams);
  let assets: Awaited<ReturnType<typeof assetsFor>> | null = null;
  let stateAt: (timeMs: number) => ScoreboardState | null = () => null;
  let drawn = '';

  const draw = () => {
    const timeMs = player.timeMs;
    const state = showScoreboard && timeMs !== null && assets ? stateAt(timeMs) : null;
    const size = { width: media.videoWidth, height: media.videoHeight };
    // Se llama en cada fotograma: solo se redibuja si cambia algo.
    const key = state ? JSON.stringify([state, size]) : '';
    if (key === drawn) return;
    drawn = key;
    if (!state || !assets) return overlay.replaceChildren();
    const current = project();
    const design = activeDesign(current);
    const slots = scoreboardSlots(current);
    const drawing = drawScoreboard(design, assets.teams, state, assets.measure, slots);
    overlay.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
    overlay.replaceChildren(placedScoreboard(drawing, placeScoreboard(drawing, design, size)));
  };

  assetsFor(activeDesign(project())).then(
    (loaded) => {
      assets = loaded;
    },
    (cause: unknown) => {
      console.error('No se ha podido dibujar el marcador', cause);
      error.textContent = 'No se ha podido dibujar el marcador sobre el vídeo.';
    },
  );

  // --- Controles ---

  const playButton = button('', () => player.toggle());
  const back = button('−5 s', () => player.skip(-SKIP_MS));
  back.title = 'Flecha izquierda';
  const forward = button('+5 s', () => player.skip(SKIP_MS));
  forward.title = 'Flecha derecha';
  const slider = element('input', {
    type: 'range',
    min: '0',
    step: '1',
    ariaLabel: 'Momento del vídeo',
  });
  slider.addEventListener('input', () => player.seek(Number(slider.value)));
  const clock = element('span', { className: 'player-time numeric' });
  const visible = element('input', {
    type: 'checkbox',
    role: 'switch',
    className: 'ios-switch',
    checked: showScoreboard,
  });
  visible.addEventListener('change', () => {
    showScoreboard = visible.checked;
    draw();
  });
  const sizeButton = button('', () => setExpanded(!expanded));
  const controls = element(
    'div',
    { className: 'player-controls' },
    playButton,
    back,
    forward,
    slider,
    clock,
    element('label', {}, visible, 'Marcador'),
    sizeButton,
  );
  // En el modo ampliado, la barra que flota al pie del vídeo.
  const dock = element('div', { className: 'player-dock' }, ...(options.floating ? [options.floating] : []), controls);

  const showMoment = () => {
    const timeMs = player.timeMs ?? 0;
    const label = media.paused ? 'Reproducir' : 'Pausar';
    if (playButton.textContent !== label) playButton.textContent = label;
    const text = `${formatTime(timeMs)} / ${formatTime(player.durationMs ?? 0)}`;
    if (clock.textContent !== text) clock.textContent = text;
    slider.value = String(timeMs);
    draw();
  };

  // --- Tiempos pendientes ---

  const provisional = element('p', { className: 'notice' });
  const pendingText = element('p', { role: 'status' });
  // Un partido anotado en directo trae la hora real de cada evento: con situar uno, se colocan los
  // demás que no tienen tiempo (L8); los que ya lo tienen no cambian.
  // Se sitúa el primer punto sin tiempo, que en el vídeo se reconoce mejor que un inicio de set.
  const fromLive = liveSource !== undefined;
  const nextPending = (events: readonly MatchEvent[]) => {
    const missing = events.filter((event) => event.videoTimeMs === null);
    return (fromLive && missing.find((event) => event.type === 'point')) || missing[0];
  };
  const assign = button(fromLive ? 'Situar todos desde aquí' : 'Ponerle este momento', () => {
    const timeMs = player.timeMs;
    const next = nextPending(project().events);
    if (timeMs === null || !next) return;
    store.updateEvents((current) => {
      if (!fromLive) return replaceEvent(current, { ...next, videoTimeMs: timeMs });
      const synced = syncEvents(current.events, next.id, timeMs, 'all').events;
      return current.events.map((event, index) => (event.videoTimeMs === null ? synced[index]! : event));
    });
  });
  const pending = element('div', { className: 'player-pending' }, pendingText, assign);

  const showEvents = (current: Project) => {
    stateAt = scoreboardPreview(current);
    stage.showSource(current);
    drawn = '';

    const steps = checkEvents(current);
    const missing = steps.filter(({ event }) => event.videoTimeMs === null);
    const disordered = steps.some((step) =>
      step.issues.some((issue) => issue.code === 'time_out_of_order'),
    );
    const doubts = [
      missing.length > 0 && 'quedan eventos sin tiempo',
      disordered && 'hay tiempos desordenados',
    ].filter(Boolean);
    provisional.textContent = doubts.length && player.status === 'ready'
      ? `⚠ El marcador mostrado puede no ser el definitivo: ${doubts.join(' y ')}.`
      : '';

    const pendingEvent = nextPending(missing.map(({ event }) => event));
    const next = missing.find(({ event }) => event === pendingEvent);
    pending.hidden = !next || player.status !== 'ready';
    if (!next) return;
    const { set } = next.state;
    const after = set ? ` (set ${set.setNumber}, ${set.score.A}-${set.score.B})` : '';
    const event = `${describeEvent(next.event, current)}${after}`;
    pendingText.textContent = fromLive
      ? `Sin tiempo: ${missing.length}. Deja el vídeo en el ${event} y pulsa «Situar todos desde aquí»: ` +
        'los demás se colocan según la hora a la que se anotaron.'
      : `Sin tiempo: ${missing.length}. Toca el ${event}.`;
  };

  // --- Estado ---

  const showStatus = () => {
    const { status } = player;
    const ready = status === 'ready';
    message.textContent = MESSAGES[status];
    choose.replaceChildren(filmIcon(), status === 'none' ? 'Elegir vídeo…' : 'Elegir otro vídeo…');
    stage.node.hidden = !ready;
    dock.hidden = !ready;
    if (!ready) setExpanded(false);
    if (ready) {
      screen.style.aspectRatio = `${media.videoWidth} / ${media.videoHeight}`;
      screen.style.setProperty('--ratio', String(media.videoWidth / media.videoHeight));
      slider.max = String(player.durationMs ?? 0);
      saveDuration();
    }
    showEvents(project());
    showMoment();
    fit();
  };

  /** La duración del proyecto es la de su vídeo. */
  const saveDuration = () => {
    const videoDurationMs = player.durationMs;
    if (videoDurationMs === null || project().match.videoDurationMs === videoDurationMs) return;
    store.update((current) => ({ ...current, match: { ...current.match, videoDurationMs } }));
  };

  // --- Tamaño ---

  /** En tamaño normal, el alto que deja la ventana, con un mínimo de un tercio. */
  const fit = () => {
    const { reserve } = options;
    if (!reserve || expanded || player.status !== 'ready' || !node.isConnected) return;
    const rootStyle = getComputedStyle(document.documentElement);
    const header = parseFloat(rootStyle.getPropertyValue('--header-height')) || 0;
    const statusBar = document.querySelector<HTMLElement>('.status-bar:not([hidden])')?.offsetHeight ?? 0;
    // Lo que ocupa el reproductor además del vídeo, más los márgenes de la página y de la consola.
    const around = node.offsetHeight - screen.offsetHeight + 2 * parseFloat(rootStyle.fontSize);
    const room = innerHeight - header - statusBar - around - reserve();
    const height = `${Math.round(Math.max(innerHeight * 0.34, room))}px`;
    if (screen.style.getPropertyValue('--height') !== height) screen.style.setProperty('--height', height);
  };
  const resizes = new ResizeObserver(() => fit());
  addEventListener('resize', fit, { signal });

  // --- Modo ampliado ---

  let expanded = false;
  let idleTimer = 0;
  let restoreInert: (() => void) | null = null;

  /** Muestra la barra flotante y la vuelve a ocultar si no se mueve el ratón. */
  const wake = () => {
    clearTimeout(idleTimer);
    node.classList.remove('player--idle');
    if (!expanded) return;
    idleTimer = window.setTimeout(() => {
      // Con el ratón encima de la barra, se queda.
      if (dock.matches(':hover')) wake();
      else node.classList.add('player--idle');
    }, IDLE_MS);
  };

  function setExpanded(next: boolean) {
    if (next === expanded) return;
    expanded = next;
    node.classList.toggle('player--expanded', next);
    document.documentElement.classList.toggle('player-expanded', next);
    sizeButton.replaceChildren(next ? shrinkIcon() : expandIcon(), next ? 'Reducir' : 'Ampliar');
    sizeButton.title = next ? 'Escape' : '';
    // Lo que queda debajo no se alcanza con el tabulador ni con un lector de pantalla.
    restoreInert?.();
    restoreInert = next ? makeOthersInert(node) : null;
    wake();
    if (!next) fit();
  }

  for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) {
    document.addEventListener(type, () => expanded && wake(), { signal, capture: true });
  }

  // --- Teclado ---

  document.addEventListener(
    'keydown',
    (event) => {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape' && expanded) {
        event.preventDefault();
        setExpanded(false);
        return;
      }
      if (player.status !== 'ready') return;
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const { target, key } = event;
      const action =
        key === ' '
          ? () => player.toggle()
          : key === 'ArrowLeft'
            ? () => player.skip(-SKIP_MS)
            : key === 'ArrowRight'
              ? () => player.skip(SKIP_MS)
              : null;
      if (!action || isOwnKey(target, key)) return;
      event.preventDefault();
      // Que el control con el foco no haga además lo suyo.
      event.stopPropagation();
      if (key !== ' ' || !event.repeat) action();
    },
    { signal, capture: true },
  );

  // --- Ciclo de vida ---

  let shown: Project | null = null;
  const unsubscribeStore = store.subscribe(({ project: current }) => {
    if (!current || current.id !== projectId || current === shown) return;
    shown = current;
    showEvents(current);
  });
  const unsubscribePlayer = player.subscribe(showStatus);
  let frame = requestAnimationFrame(function follow() {
    showMoment();
    frame = requestAnimationFrame(follow);
  });
  signal.addEventListener('abort', () => {
    unsubscribeStore();
    unsubscribePlayer();
    cancelAnimationFrame(frame);
    resizes.disconnect();
    // Al cambiar de sección se sale del modo ampliado.
    setExpanded(false);
    clearTimeout(idleTimer);
  });

  const node = element(
    'section',
    { className: 'card player', ariaLabel: 'Vídeo del partido' },
    message,
    stage.node,
    dock,
    provisional,
    pending,
    error,
    element('div', { className: 'actions' }, choose, toDesign, importing.button),
  );
  keepFocusOnClick(node);
  sizeButton.replaceChildren(expandIcon(), 'Ampliar');
  resizes.observe(node);
  // Primero, para que el reproductor ya sea el de este proyecto.
  void player.open(projectId);
  showStatus();
  // El panel va fuera de `.player`, para que lo que se escriba en él no dispare los atajos.
  return [node, importing.panel];
}

/** Deja inerte todo lo que no es `node` ni lo contiene; devuelve cómo deshacerlo. */
function makeOthersInert(node: HTMLElement): () => void {
  const made: HTMLElement[] = [];
  for (let current: HTMLElement = node; current.parentElement && current !== document.body; ) {
    const parent: HTMLElement = current.parentElement;
    for (const sibling of parent.children) {
      if (sibling === current || !(sibling instanceof HTMLElement) || sibling.inert) continue;
      if (sibling instanceof HTMLDialogElement || sibling.tagName === 'SCRIPT') continue;
      sibling.inert = true;
      made.push(sibling);
    }
    current = parent;
  }
  return () => made.forEach((sibling) => (sibling.inert = false));
}

/** Una tecla que se queda quien tiene el foco. */
function isOwnKey(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof Element)) return false;
  // Con el foco puesto con el teclado, `Espacio` pulsa el botón o marca la casilla.
  if (key === ' ' && target.closest('button, summary, a, input[type=checkbox]')) return true;
  return isTyping(target);
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', { type: 'button' }, label);
  node.addEventListener('click', onClick);
  return node;
}
