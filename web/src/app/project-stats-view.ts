// Estadísticas de un proyecto del estudio (`estadisticas-en-el-estudio`): la misma pantalla que en el
// directo, calculada en el equipo con los proyectos tal como estén, sin cambiar ninguno.
import { element } from '../util/element';
import { matchStatsScreen } from '../components/match-stats-screen';
import type { Project } from '../domain/project';
import { combineStats, projectShare, singleSetStats } from '../domain/project-stats';
import type { Desktop } from '../services/desktop';
import type { ProjectStore } from '../services/project-store';
import { preloadShareAssets } from '../services/share-files';
import { projectHash, type StatsSelection } from '../routes/routes';
import { openShareMenu } from './share-menu';

/** `store` ya tiene abierto el proyecto desde el que se piden. */
export function createProjectStatsView(
  store: ProjectStore,
  selection: StatsSelection,
  desktop: Desktop | null,
  signal: AbortSignal,
): HTMLElement {
  const main = store.state.project!;
  const back = projectHash(main.id, 'scoreboard');
  const root = element('div', { className: 'stats-page stats-page--studio' });

  const load = async () => {
    const studio =
      selection.kind === 'set'
        ? singleSetStats(main, selection.number)
        : combineStats(main, await Promise.all(selection.picks.map((id) => pick(store, id))));
    if (signal.aborted) return;
    if (!studio) {
      root.replaceChildren(message('Este set no tiene puntos.', back));
      return;
    }
    const share = projectShare(main, studio, selection.kind === 'match');
    void preloadShareAssets();
    // En el programa no se descarga: se pregunta dónde guardar, como las copias del proyecto.
    const save = desktop ? (file: File) => desktop.saveFile(file.name, file) : undefined;
    const onShare = () =>
      openShareMenu({
        teams: share.teams,
        source: async () => share,
        code: null,
        signal,
        draw: share.draw,
        history: false,
        ...(save ? { save } : {}),
      });
    root.replaceChildren(matchStatsScreen(share, back, onShare));
  };
  load().catch((error) => {
    console.error('No se han podido calcular las estadísticas', error);
    if (!signal.aborted) root.replaceChildren(message('No se han podido leer los proyectos.', back));
  });
  return root;
}

/** Uno que ya no existe cuenta como «Sin datos». */
async function pick(store: ProjectStore, id: string | null): Promise<Project | null> {
  return id ? ((await store.get(id)) ?? null) : null;
}

function message(text: string, back: string): HTMLElement {
  return element(
    'div',
    { className: 'live-message', role: 'alert' },
    element('p', {}, text),
    element('a', { className: 'button button--plain', href: back }, 'Volver'),
  );
}
