import { choiceDialog } from '../components/choice-dialog';
import { confirmDialog } from '../components/confirm-dialog';
import { element } from '../util/element';
import { disclosureGroup } from '../components/disclosure';
import { createImportForm, importAsProject } from '../components/import-form';
import { createLiveImportForm, importAsProjects } from '../components/live-import-form';
import { createLibraryLink } from '../components/library-link';
import { openQueuePanel } from '../components/queue-panel';
import { createVersionLine } from '../components/version-line';
import { createProject, UNTITLED_NAME } from '../domain/create-project';
import { PUBLISHED_WEB_URL } from '../domain/app-info';
import { duplicateProject } from '../domain/duplicate-project';
import type { Project } from '../domain/project';
import { timelineProblems } from '../domain/timeline';
import { LiveCloudClient } from '../services/live-cloud-client';
import type { ProjectStore } from '../services/project-store';
import { saveCopy } from '../services/save-copy';
import type { AppContext } from './app-context';
import { describeHomeQueue } from '../components/queue-panel-text';
import { projectHash } from '../routes/routes';

/** Partidos ya disputados: crear un proyecto, importarlo o abrir uno guardado. Portada del ejecutable. */
export function createDisputedView(
  store: ProjectStore,
  signal: AbortSignal,
  { desktop, videos, queue, sponsors }: AppContext,
): HTMLElement {
  const list = element('section', { ariaLabel: 'Proyectos guardados' });
  const status = element('p', { className: 'error', role: 'alert' });

  const saved = element('p', { className: 'muted', role: 'status' });

  const refresh = async () => {
    try {
      const projects = await store.list();
      list.replaceChildren(...store.unreadable.map(unreadableNotice), projectList(projects));
    } catch (error) {
      console.error('No se han podido leer los proyectos', error);
      status.textContent = 'No se han podido leer los proyectos guardados.';
    }
  };

  const unreadableNotice = (id: string): HTMLElement =>
    element(
      'p',
      { className: 'error' },
      `El proyecto guardado en «${id}.json» está dañado o es de una versión posterior y no se puede ` +
        'abrir. No se ha borrado. Si tienes una copia en ZIP, puedes importarla.',
    );

  const projectList = (projects: Project[]): HTMLElement =>
    projects.length === 0
      ? element('p', { className: 'empty' }, 'Todavía no hay proyectos. Crea el primero.')
      : element('ul', { className: 'project-list ios-list' }, ...projects.map(projectItem));

  const projectItem = (project: Project): HTMLElement => {
    const { name, date, competition, category } = project.match;

    const duplicate = element('button', { type: 'button', className: 'button button--tinted' }, 'Duplicar');
    duplicate.addEventListener('click', () => {
      duplicate.disabled = true;
      // Si el guardado falla, la copia sigue en la lista y lo avisa el aviso de guardado.
      void store.add(duplicateProject(project)).then(refresh);
    });

    const copy = element('button', { type: 'button', className: 'button button--tinted' }, 'Exportar ZIP');
    // La autoprueba del .exe lo busca por aquí, no por su texto.
    copy.dataset.testid = 'export-zip';
    copy.addEventListener('click', async () => {
      copy.disabled = true;
      status.textContent = '';
      saved.textContent = '';
      try {
        const path = (await confirmIncomplete(project)) ? await saveCopy(project, desktop) : null;
        if (path !== null) saved.textContent = `Se ha guardado «${path}».`;
      } catch (error) {
        console.error('No se ha podido exportar el proyecto', error);
        status.textContent = `No se ha podido exportar «${name}».`;
      }
      copy.disabled = false;
    });

    const remove = element('button', { type: 'button', className: 'button button--destructive' }, 'Eliminar');
    remove.addEventListener('click', async () => {
      const confirmed = await confirmDialog(
        `¿Eliminar el proyecto «${name}»? No se puede deshacer.`,
        'Eliminar',
      );
      if (!confirmed) return;
      status.textContent = '';
      try {
        await store.delete(project.id);
        // Da igual si falla: solo ocupa sitio.
        void videos?.delete(project.id).catch(() => {});
      } catch (error) {
        console.error('No se ha podido eliminar el proyecto', error);
        status.textContent = `No se ha podido eliminar «${name}».`;
      }
      await refresh();
    });

    const details = [formatDate(date), competition, category].filter(Boolean).join(' · ');
    return element(
      'li',
      { className: 'project-item' },
      element('h3', {}, name),
      ...(details ? [element('p', { className: 'muted' }, details)] : []),
      element(
        'div',
        { className: 'actions' },
        element('a', { className: 'button button--filled', href: projectHash(project.id) }, 'Abrir'),
        duplicate,
        copy,
        remove,
      ),
    );
  };

  void refresh();

  // Sin formulario previo: se entra a gestionarlo, y no se guarda hasta que se cambie algo.
  const create = element('button', { type: 'button', className: 'button button--filled' }, 'Nuevo proyecto');
  create.addEventListener('click', () => {
    const project = createProject({ name: UNTITLED_NAME });
    store.openNew(project);
    location.hash = projectHash(project.id);
  });

  // Los vídeos que se generan o esperan, o ya terminados; nada si no hay trabajos.
  const videoQueue = element('button', { type: 'button', className: 'button button--tinted', hidden: true });
  const menu = element('div', { className: 'menu' });
  // Tantas columnas como botones visibles: el panel abierto ocupa toda la fila bajo el suyo.
  const setColumns = () => menu.style.setProperty('--menu-columns', videoQueue.hidden ? '3' : '4');
  setColumns();
  if (desktop && queue) {
    videoQueue.addEventListener('click', () => openQueuePanel(desktop, queue));
    signal.addEventListener(
      'abort',
      queue.subscribe((next) => {
        const text = describeHomeQueue(next);
        videoQueue.hidden = text === '';
        if (videoQueue.textContent !== text) videoQueue.textContent = text;
        setColumns();
      }),
    );
  }

  const disclosure = disclosureGroup();
  const imports = disclosure('Importar proyecto', [
    createImportForm('Importar un proyecto (archivo ZIP)', importAsProject(store, sponsors, signal)),
    // El ejecutable se sirve en local: lee de la web publicada.
    createLiveImportForm(
      new LiveCloudClient(undefined, desktop ? PUBLISHED_WEB_URL : ''),
      signal,
      importAsProjects(store, signal, (projects) => {
        status.textContent = '';
        saved.textContent = `Se han creado ${projects.length} proyectos.`;
        void refresh();
        existing.open();
      }),
    ),
  ]);
  const existing = disclosure('Abrir proyecto existente', [status, saved, list]);

  menu.append(create, videoQueue, ...imports.nodes, ...existing.nodes, createLibraryLink(sponsors));

  return element('div', { className: 'disputed-view' }, menu, createVersionLine(desktop));
}

/** Se puede exportar igualmente, como copia de seguridad. */
async function confirmIncomplete(project: Project): Promise<boolean> {
  const problems = timelineProblems(project);
  if (problems.length === 0) return true;
  const message =
    'Al proyecto le falta algo para generar el vídeo, pero puedes exportarlo como copia de ' +
    `seguridad.\n\n${problems.join('\n')}`;
  const options = [{ value: 'export', label: 'Exportar de todos modos', className: 'button--filled' }] as const;
  return (await choiceDialog(message, options)) === 'export';
}

/** `AAAA-MM-DD` como `DD/MM/AAAA`, sin pasar por `Date` para no cambiar de día por la zona horaria. */
function formatDate(date: string): string {
  return date.split('-').reverse().join('/');
}
