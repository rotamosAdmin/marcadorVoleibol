import { projectHash } from '../routes/routes';
import type { Project } from '../domain/project';
import { importProject, type ConflictChoice } from '../services/import-project';
import type { ProjectStore } from '../services/project-store';
import type { SponsorStore } from '../services/sponsor-store';
import { choiceDialog } from './choice-dialog';
import { element } from '../util/element';
import { errorMessage, field } from './field';
import { offerSponsors } from './sponsor-dialogs';

/** Importar el archivo elegido. Devuelve el problema, para mostrarlo, o nada. */
export type ImportFile = (file: File) => Promise<string | void>;

/** Elegir un ZIP exportado y hacer con él lo que diga `importFile`. */
export function createImportForm(label: string, importFile: ImportFile): HTMLElement {
  const input = element('input', { type: 'file', accept: '.zip,application/zip' });
  const error = errorMessage('import-error', input);
  const progress = element('p', { className: 'muted', role: 'status' });

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    // Para poder volver a elegir el mismo archivo.
    input.value = '';
    input.disabled = true;
    error('');
    progress.textContent = `Importando «${file.name}»…`;
    try {
      const problem = await importFile(file);
      if (problem) error(`«${file.name}»: ${problem}`);
    } catch (cause) {
      console.error('No se ha podido importar el proyecto', cause);
      error(`No se ha podido importar «${file.name}».`);
    }
    progress.textContent = '';
    input.disabled = false;
  });

  return element(
    'form',
    { className: 'card form', onsubmit: (event) => event.preventDefault() },
    field(label, input),
    error.node,
    progress,
  );
}

/** El ZIP como proyecto propio. Al terminar lo abre. */
export function importAsProject(
  store: ProjectStore,
  sponsors: SponsorStore,
  signal: AbortSignal,
): ImportFile {
  return async (file) => {
    const result = await importProject(store, file, askConflict);
    if (result.kind === 'failed') return result.error;
    if (result.kind === 'imported') {
      await offerSponsors(result.project, sponsors, signal);
      // Si mientras tanto se ha ido a otra parte, no se le saca de allí: se vuelve a mostrar,
      // porque al importar ha quedado abierto el proyecto del archivo.
      if (signal.aborted) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else location.hash = projectHash(result.project.id);
    }
  };
}

function askConflict(existing: Project, imported: Project): Promise<ConflictChoice> {
  const saved = (project: Project) => new Date(project.updatedAt).toLocaleString('es-ES');
  return choiceDialog(
    `Ya tienes el proyecto «${existing.match.name}», modificado el ${saved(existing)}. ` +
      `El del archivo es del ${saved(imported)}. ¿Qué quieres hacer?`,
    [
      { value: 'replace', label: 'Reemplazar', className: 'button--destructive' },
      { value: 'copy', label: 'Guardar como copia', className: 'button--filled' },
    ],
  );
}
