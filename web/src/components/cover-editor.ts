// El editor de la portada (P6): la vista previa editable, que va en la ventana «Vista previa» de
// «Diseño», y las filas de sus ajustes, que van en el recuadro «Portada» (D2). Comparten la selección
// y el arrastre en curso.
import { hasContent } from '../domain/cover';
import { coverDesignOf, editCover, elementLabel, setBox } from '../domain/cover-edit';
import { activeDesign } from '../domain/designs';
import { INTRO_SIZE } from '../domain/package-format';
import { coverOverProblem } from '../domain/presentation';
import { drawPresentationScreen } from '../domain/presentation-svg';
import type { CoverDesign, PerTeam, Project, Team } from '../domain/project';
import type { TextMeasurer } from '../domain/scoreboard-svg';
import { formatTime, parseTime } from '../domain/video-time';
import { addSponsorToCover } from '../domain/sponsor-edit';
import type { ProjectStore } from '../services/project-store';
import type { SponsorStore } from '../services/sponsor-store';
import type { VideoPlayer } from '../services/video-player';
import { createCoverPanels } from './cover-panels';
import { createCoverPreview, type CoverView } from './cover-preview';
import { element } from '../util/element';
import { errorMessage, row, segmented, segmentedRow } from './field';
import { createStage } from './stage';

/** Lo que hace falta para dibujar y que tarda en estar: los escudos reducidos y el medidor de textos. */
export interface CoverSource {
  readonly teams: PerTeam<Team>;
  readonly measure: TextMeasurer;
}

/** Lo que el editor pide a la pantalla que lo aloja. */
export interface CoverEditorHost {
  /** Si el vídeo puede ir aquí: solo cuando la portada es la vista que se ve. */
  readonly ownsVideo: () => boolean;
  /** Pasa la ventana de la vista previa a «Portada». */
  readonly showCover: () => void;
  /** Abre «Patrocinadores» del proyecto. */
  readonly openSponsors: () => void;
}

export function createCoverEditor(
  store: ProjectStore,
  signal: AbortSignal,
  player: VideoPlayer | null,
  load: (project: Project) => Promise<CoverSource>,
  sponsors: SponsorStore | null,
  { ownsVideo, showCover, openSponsors }: CoverEditorHost,
) {
  const project = () => store.state.project!;
  /** Mientras se arrastra: el diseño con la caja nueva, que todavía no se ha guardado. */
  let working: CoverDesign | null = null;
  let selected: string | null = null;
  let source: CoverSource | undefined;

  const design = () => working ?? coverDesignOf(project());

  const preview = createCoverPreview({
    select: (id) => select(id),
    moving: (id, box) => {
      working = setBox(design(), id, box);
      schedule();
    },
    moved: (id, box) => commit((current) => setBox(current, id, box)),
  });
  const panels = createCoverPanels({
    signal,
    sponsors,
    addSponsor: (sponsor) => {
      let id = '';
      working = null;
      store.update((current) => {
        const added = addSponsorToCover(current, sponsor);
        id = added.id;
        return added.project;
      });
      render();
      return id;
    },
    project,
    design,
    commit: (change) => commit(change),
    selected: () => selected,
    select: (id) => select(id),
    showCover,
    openSponsors,
  });

  const caption = element('p', { className: 'ios-group__footer', role: 'status' });
  const stage = createStage(preview.node);
  const screen = element('div', { className: 'cover-screen' }, stage.node);
  preview.node.setAttribute('role', 'group');
  preview.node.setAttribute('aria-label', 'Vista previa de la portada, que se puede editar');

  function select(id: string | null) {
    if (id === selected) return;
    const opens = selected === null && id !== null;
    selected = id;
    render();
    if (opens) panels.openSelected();
  }

  function commit(change: (design: CoverDesign) => CoverDesign) {
    working = null;
    store.update((current) => editCover(current, change));
    render();
  }

  let frameRequested = false;
  let scheduled = 0;
  function schedule() {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      render();
    });
  }

  function render() {
    if (!source || signal.aborted) return;
    const current = project();
    const cover = design();
    const over = cover.placement.kind === 'over' ? cover.placement : null;
    const needsFrame = over !== null || cover.background.kind === 'transparent';
    if (needsFrame && player && !frameRequested) {
      frameRequested = true;
      player.media.pause();
      signal.addEventListener('abort', player.subscribe(render));
      void player.open(current.id);
    }
    const video = player?.status === 'ready' && ownsVideo() ? player.media : null;
    const frame = needsFrame && video ? { media: video, timeMs: over?.startMs ?? 0 } : null;
    // Sin fotograma, el fondo transparente se ve del color del diseño.
    const drawn: CoverDesign =
      cover.background.kind === 'transparent' && !frame ? { ...cover, background: { kind: 'color' } } : cover;
    const scoreboard = activeDesign(current);
    const svg = drawPresentationScreen(
      'cover',
      { match: current.match, teams: source.teams, design: scoreboard, cover: drawn },
      source.measure,
    );
    const data = { match: current.match, teams: current.teams };
    const view: CoverView = {
      svg,
      handles: cover.elements
        .filter((item) => item.visible && hasContent(item, data, cover.images))
        .map((item) => ({
          id: item.id,
          kind: item.kind,
          label: elementLabel(item, current.teams),
          box: item.box,
        })),
      selected,
      frame,
      aspect: frame ? { width: video!.videoWidth, height: video!.videoHeight } : INTRO_SIZE,
    };
    stage.showSource(current);
    preview.show(view);
    panels.sync();
    caption.textContent = needsFrame && !frame ? NO_VIDEO : '';
  }

  let requests = 0;
  /** Vuelve a dibujar con el proyecto actual; se llama cuando cambian los datos del partido. */
  async function refresh() {
    const request = ++requests;
    try {
      const loaded = await load(project());
      if (signal.aborted || request !== requests) return;
      source = loaded;
      working = null;
      render();
    } catch (cause) {
      if (signal.aborted || request !== requests) return;
      console.error('No se ha podido dibujar la vista previa de la portada.', cause);
      caption.textContent = 'No se ha podido dibujar la vista previa.';
    }
  }

  return {
    /** La portada que se puede editar, para la ventana de la vista previa. */
    screen,
    caption,
    /** Las filas del recuadro «Portada»: la plantilla y los apartados plegados. */
    rows: panels.nodes,
    refresh: () => void refresh(),
    /** Vuelve a dibujar con lo que ya tiene; al volver a esta vista, coge el vídeo. */
    redraw: () => render(),
  };
}

const NO_VIDEO =
  'Sin vídeo no se ve la grabación: la vista previa usa el color de fondo del diseño.';

/**
 * «Antes del vídeo» o «Encima del vídeo», y desde qué momento de la grabación. Cada cambio válido
 * se guarda al momento; `onChange` avisa para redibujar.
 */
export function createCoverPlacement(
  store: ProjectStore,
  signal: AbortSignal,
  player: VideoPlayer | null,
  onChange: () => void,
) {
  const placement = () => coverDesignOf(store.state.project!).placement;
  const kind = segmented(
    'Dónde va la portada',
    'cover-placement',
    [
      ['before', 'Antes del vídeo'],
      ['over', 'Encima del vídeo'],
    ],
    placement().kind,
  );
  const start = element('input', { autocomplete: 'off', inputMode: 'numeric' });
  const startRow = row('Empieza en (mm:ss)', start, 'short');
  const startError = errorMessage('cover-start-error', start);
  const warning = element('p', { className: 'warnings', role: 'status' });

  const shown = () => {
    const current = placement();
    kind.value = current.kind;
    startRow.hidden = current.kind !== 'over';
    startError.node.hidden = current.kind !== 'over';
    if (current.kind === 'over' && document.activeElement !== start) start.value = formatTime(current.startMs).replace(/\.000$/, '');
    const duration = player?.durationMs;
    warning.textContent =
      duration == null ? '' : (coverOverProblem(store.state.project!, duration) ?? '');
  };

  const set = (next: CoverDesign['placement']) => {
    store.update((current) => editCover(current, (design) => ({ ...design, placement: next })));
    shown();
    onChange();
  };

  kind.node.addEventListener('change', () => {
    const current = placement();
    set(kind.value === 'over' ? { kind: 'over', startMs: current.kind === 'over' ? current.startMs : 0 } : { kind: 'before' });
  });
  start.addEventListener('input', () => {
    const parsed = parseTime(start.value);
    startError(parsed.ok ? '' : `${parsed.error} Se conserva el anterior.`);
    if (parsed.ok) set({ kind: 'over', startMs: parsed.ms });
  });
  start.addEventListener('change', () => {
    startError('');
    shown();
  });
  if (player) signal.addEventListener('abort', player.subscribe(shown));
  shown();

  return {
    nodes: [segmentedRow('Dónde va', kind), startRow, startError.node],
    /** Si encima del vídeo pasa del final de la grabación: va al pie del recuadro. */
    warning,
  };
}
