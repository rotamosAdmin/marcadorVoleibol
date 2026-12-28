import { element } from '../util/element';
import { createLiveThemeToggle } from '../components/live-theme-toggle';
import { createProjectTitle } from '../components/project-title';
import { createStatusBar } from '../components/status-bar';
import { APP_NAME } from '../domain/app-info';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';
import { createDesignView } from './design-view';
import { createDisputedView } from './disputed-view';
import { createFollowView } from './follow-view';
import { createHomeView } from './home-view';
import { createLiveStartView } from './live-start-view';
import { createLiveView } from './live-view';
import { createMatchView } from './match-view';
import {
  DISPUTED_HASH,
  HOME_HASH,
  parseHash,
  projectHash,
  SECTIONS,
  type ProjectRoute,
  type Route,
  type SectionId,
} from '../routes/routes';
import { createProjectSponsorsView } from './project-sponsors-view';
import { createProjectStatsView } from './project-stats-view';
import { createScoreboardView } from './scoreboard-view';
import { createSponsorsView } from './sponsors-view';
import { createFollowStatsView, createLiveStatsView } from './stats-view';
import { createTeamsView } from './teams-view';
import { createTimelineView } from './timeline-view';
import { createVideoView } from './video-view';

/** Parte del proyecto abierto. `signal` se cancela al salir de la vista. */
type View = (
  store: ProjectStore,
  signal: AbortSignal,
  context: AppContext,
  route: ProjectRoute,
) => HTMLElement;

const VIEWS: Record<SectionId, View> = {
  match: createMatchView,
  teams: createTeamsView,
  scoreboard: createScoreboardView,
  timeline: createTimelineView,
  design: createDesignView,
  sponsors: createProjectSponsorsView,
  video: createVideoView,
};

/** Lo que se ve con un proyecto abierto: una de sus secciones o sus estadísticas. */
type OpenProjectRoute = Extract<Route, { kind: 'project' | 'project-stats' }>;

/** Lo que no es un proyecto: la portada, los partidos disputados y el directo (solo en el navegador). */
function createOtherView(
  route: Exclude<Route, OpenProjectRoute>,
  store: ProjectStore,
  signal: AbortSignal,
  context: AppContext,
): HTMLElement {
  const { live, liveTheme, liveOptions } = context;
  switch (route.kind) {
    case 'live-new':
      if (live) return createLiveStartView(live, liveOptions, signal);
      break;
    case 'live':
      if (live) return createLiveView(live, liveTheme, liveOptions, route.matchId, route.editKey, signal);
      break;
    case 'follow':
      if (live) return createFollowView(liveTheme, route.code, signal);
      break;
    case 'live-stats':
      if (live) return createLiveStatsView(live, liveTheme, route.matchId, signal);
      break;
    case 'follow-stats':
      if (live) return createFollowStatsView(liveTheme, route.code, signal);
      break;
    case 'sponsors':
      return createSponsorsView(store, signal, context);
    case 'home':
      if (live) return createHomeView(context.sponsors, context.install);
      break;
    case 'disputed':
      break;
  }
  // En el ejecutable no se anota: su portada, y las direcciones del directo, son los disputados.
  return createDisputedView(store, signal, context);
}

/** Cabecera, navegación y la vista que indique la dirección. */
export function startApp(root: HTMLElement, store: ProjectStore, context: AppContext): void {
  // El nombre lleva a la portada.
  const brand = element(
    'a',
    { className: 'brand', href: HOME_HASH },
    element('img', { src: './apple-touch-icon.png', alt: '' }),
    APP_NAME,
  );
  const title = createProjectTitle(store);
  const back = element('a', { className: 'button button--plain', href: DISPUTED_HASH }, '‹ Volver');
  const projectBar = element('div', { className: 'project-bar' }, ...title.nodes, back);
  const links = SECTIONS.map(({ id, label }) => ({ id, link: element('a', {}, label) }));
  // Un control segmentado que se desplaza en horizontal si no cabe; sigue siendo una lista de enlaces.
  const sections = element(
    'nav',
    { className: 'section-nav', ariaLabel: 'Secciones' },
    ...links.map(({ link }) => link),
  );
  const main = element('main');
  const statusBar = createStatusBar(store, context.desktop, context.queue);

  const headerRow = element('div', { className: 'app-header__row' }, element('h1', {}, brand), projectBar);
  const header = element('header', { className: 'app-header glass-bar' }, headerRow, sections);
  root.replaceChildren(header, main, statusBar.element);
  // Para que lo que queda fijo al desplazar se pare debajo de la cabecera, no tras ella.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  }).observe(header);

  let renders = 0;
  let current: SectionId | null = null;
  let leaving = new AbortController();

  const showProjectName = () => {
    const name = current ? (store.state.project?.match.name ?? '') : '';
    title.show(name);
    const section = SECTIONS.find(({ id }) => id === current)?.label;
    document.title = [section, name, APP_NAME].filter(Boolean).join(' · ');
  };

  const showNavigation = (projectId: string | null) => {
    sections.hidden = !projectId;
    projectBar.hidden = !projectId;
    for (const { id, link } of links) {
      if (projectId) link.href = projectHash(projectId, id);
      link.ariaCurrent = id === current ? 'page' : null;
    }
    statusBar.show(projectId !== null);
    showProjectName();
    // En el móvil no caben todas: se desplaza hasta la actual.
    links.find(({ id }) => id === current)?.link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const render = async () => {
    const rendering = ++renders;
    leaving.abort();
    leaving = new AbortController();
    const { signal } = leaving;
    const route = parseHash(location.hash);

    // El tema de la portada y del formulario de partido nuevo es el mismo que el de anotar y seguir (D1); la
    // señal lo quita al salir.
    if ((route.kind === 'home' || route.kind === 'live-new' || route.kind === 'sponsors') && context.live !== null) {
      const themeButton = createLiveThemeToggle(context.liveTheme, signal);
      themeButton.classList.add('app-header__theme');
      headerRow.append(themeButton);
      signal.addEventListener('abort', () => themeButton.remove());
    }

    // Los partidos disputados son solo del programa de escritorio. Se sustituye la entrada del
    // historial para que «atrás» no vuelva a una dirección que redirige.
    if (route.kind === 'disputed' && context.live !== null) {
      location.replace(HOME_HASH);
      return;
    }

    // Anotar y seguir ocupan todo el móvil: sin cabecera ni márgenes.
    const liveScreen =
      (route.kind === 'live' || route.kind === 'follow' || route.kind === 'live-stats' || route.kind === 'follow-stats') &&
      context.live !== null;
    header.hidden = liveScreen;
    main.classList.toggle('live-main', liveScreen);
    main.dataset.section = route.kind === 'project' ? route.section : route.kind;

    if (route.kind !== 'project' && route.kind !== 'project-stats') {
      store.close();
      current = null;
      showNavigation(null);
      main.replaceChildren(createOtherView(route, store, signal, context));
      return;
    }

    let found: boolean;
    try {
      found = await store.open(route.projectId);
    } catch (error) {
      console.error('No se ha podido abrir el proyecto', error);
      if (rendering !== renders) return;
      current = null;
      showNavigation(null);
      main.replaceChildren(
        element('p', { className: 'error', role: 'alert' }, 'No se ha podido abrir el proyecto.'),
      );
      return;
    }
    // Mientras se leía se ha podido navegar a otra parte.
    if (rendering !== renders) return;
    if (!found) {
      // Se sustituye la entrada del historial para que «atrás» no vuelva al proyecto que no existe.
      location.replace(HOME_HASH);
      return;
    }
    // Las estadísticas se piden desde «Marcador» y vuelven a él.
    current = route.kind === 'project' ? route.section : 'scoreboard';
    showNavigation(route.projectId);
    // Las estadísticas tienen su propio «Volver», a «Marcador»: dos confundirían.
    back.hidden = route.kind === 'project-stats';
    if (route.kind === 'project-stats') {
      main.replaceChildren(createProjectStatsView(store, route.selection, context.desktop, signal));
      return;
    }
    const { label } = SECTIONS.find(({ id }) => id === route.section)!;
    // La pestaña marcada ya dice dónde se está; el título queda para los lectores de pantalla.
    const heading = element('h2', { className: 'visually-hidden' }, label);
    main.replaceChildren(heading, VIEWS[route.section](store, signal, context, route));
  };

  store.subscribe(showProjectName);
  window.addEventListener('hashchange', () => void render());
  void render();
}
