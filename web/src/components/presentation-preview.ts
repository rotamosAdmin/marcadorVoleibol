// Vista previa de la portada y la alineación: el mismo dibujo que va en el vídeo (F1).
import { activeDesign } from '../domain/designs';
import { lineupTeams } from '../domain/presentation';
import { drawPresentationScreen, INTRO_LOGO_SIZE } from '../domain/presentation-svg';
import type { PerTeam, Project, Team } from '../domain/project';
import type { VideoPlayer } from '../services/video-player';
import type { ProjectStore } from '../services/project-store';
import type { SponsorStore } from '../services/sponsor-store';
import { withScoreboardLogos } from '../services/scoreboard-logos';
import { loadTextMeasurer } from '../services/text-measurer';
import { createCoverEditor, type CoverEditorHost } from './cover-editor';
import { element } from '../util/element';
import { createStage } from './stage';

/**
 * Las pantallas de la presentación para la ventana «Vista previa» de «Diseño»: la portada, que se
 * puede editar ahí mismo (`createCoverEditor`), y la alineación, el mismo dibujo que va en el vídeo
 * (F1). Se redibujan solas cuando cambian el partido o el diseño. Reducir los escudos es lento, así
 * que se guardan mientras los equipos no cambien.
 */
export function createPresentationPreview(
  store: ProjectStore,
  signal: AbortSignal,
  player: VideoPlayer | null,
  sponsors: SponsorStore | null,
  host: CoverEditorHost,
) {
  const project = () => store.state.project!;
  const measurer = loadTextMeasurer();
  let logos: { teams: PerTeam<Team>; reduced: Promise<PerTeam<Team>> } | undefined;
  const reducedLogos = (teams: PerTeam<Team>, design: Project['designs'][number]) => {
    if (logos?.teams !== teams) {
      const reduced = withScoreboardLogos(teams, {
        sizes: { ...design.sizes, logo: INTRO_LOGO_SIZE },
        scale: 1,
      });
      logos = { teams, reduced };
    }
    return logos.reduced;
  };

  const picture = element('div', {
    className: 'intro-preview',
    role: 'img',
    ariaLabel: 'Vista previa de la alineación',
  });
  const stage = createStage(picture);
  const cover = createCoverEditor(
    store,
    signal,
    player,
    async (current) => {
      const [measure, teams] = await Promise.all([measurer, reducedLogos(current.teams, activeDesign(current))]);
      return { measure, teams };
    },
    sponsors,
    host,
  );
  const error = element('p', { className: 'error', role: 'alert' });

  /** Solo cuenta lo último que se ha pedido: un dibujo lento no debe pisar lo posterior. */
  let requests = 0;
  const drawLineup = async () => {
    const request = ++requests;
    const current = project();
    const design = activeDesign(current);
    stage.showSource(current);
    picture.style.background = design.colors.background;
    if (lineupTeams(current).length === 0) {
      // En la propia ventana, para que no cambie de tamaño.
      picture.replaceChildren(
        element('p', { className: 'intro-preview__empty', role: 'status' }, 'Ningún equipo tiene alineación. Añádela en Equipos.'),
      );
      error.textContent = '';
      return;
    }
    try {
      const [measure, teams] = await Promise.all([measurer, reducedLogos(current.teams, design)]);
      if (signal.aborted || request !== requests) return;
      const source = { match: current.match, teams, design };
      const svg = drawPresentationScreen('lineup', source, measure);
      const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      parsed.setAttribute('width', '100%');
      parsed.setAttribute('height', '100%');
      picture.replaceChildren(document.importNode(parsed, true));
      error.textContent = '';
    } catch (cause) {
      if (signal.aborted || request !== requests) return;
      console.error('No se ha podido dibujar la vista previa de la alineación.', cause);
      picture.replaceChildren();
      error.textContent = 'No se ha podido dibujar la vista previa.';
    }
  };

  const refresh = () => {
    cover.refresh();
    void drawLineup();
  };

  // El nombre se cambia desde la cabecera y el diseño desde «Diseño»: la vista previa los sigue.
  let { match, designs, activeDesignId } = project();
  const unsubscribe = store.subscribe(({ project: next }) => {
    if (!next) return;
    if (next.match === match && next.designs === designs && next.activeDesignId === activeDesignId) return;
    ({ match, designs, activeDesignId } = next);
    refresh();
  });
  signal.addEventListener('abort', unsubscribe);

  refresh();
  return {
    cover,
    lineup: {
      screen: stage.node,
      caption: error,
    },
    refresh,
  };
}
