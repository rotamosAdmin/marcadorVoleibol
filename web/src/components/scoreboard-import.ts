// «Importar marcador»: llevar al proyecto abierto lo anotado en un ZIP o en un partido en directo.
import { PUBLISHED_WEB_URL } from '../domain/app-info';
import { applyScoreboard } from '../domain/apply-scoreboard';
import { projectsFromLiveMatch } from '../domain/live-import';
import type { Project } from '../domain/project';
import { readPackage } from '../format/read-package';
import { LiveCloudClient } from '../services/live-cloud-client';
import type { ProjectStore } from '../services/project-store';
import { disclosureGroup } from './disclosure';
import { downloadIcon } from './icons';
import { createImportForm } from './import-form';
import { importScoreboardDialog } from './import-scoreboard-dialog';
import { createLiveImportForm } from './live-import-form';

const NOTHING_NOTED = 'no tiene nada anotado.';

/** El botón y el panel que despliega. Solo lo usa el ejecutable, que se sirve en local. */
export function createScoreboardImport(store: ProjectStore, signal: AbortSignal) {
  /** Devuelve `false` si se cancela. */
  const apply = async (imported: Project): Promise<boolean> => {
    const project = store.state.project;
    if (!project || signal.aborted) return false;
    const options = await importScoreboardDialog({ project, imported, signal });
    const current = store.state.project;
    if (!options || current?.id !== project.id) return false;
    // `add` y no `updateEvents`: deshacer mezclaría los eventos antiguos con las reglas nuevas.
    await store.add(applyScoreboard(current, imported, options));
    // La pantalla lee los equipos al crearse: se vuelve a montar.
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return true;
  };

  const zip = createImportForm('Importar el marcador de un proyecto (archivo ZIP)', async (file) => {
    const result = await readPackage(file);
    if (!result.ok) return result.error;
    if (result.project.events.length === 0) return NOTHING_NOTED;
    await apply(result.project);
  });
  const live = createLiveImportForm(new LiveCloudClient(undefined, PUBLISHED_WEB_URL), signal, {
    singleSet: true,
    async importChoice(record, choice) {
      const [imported] = projectsFromLiveMatch(record, choice);
      return imported !== undefined && apply(imported);
    },
  });

  const { nodes } = disclosureGroup()([downloadIcon(), 'Importar marcador'], [zip, live]);
  const [button, panel] = nodes as [HTMLButtonElement, HTMLElement];
  panel.classList.add('player-import');
  return { button, panel };
}
