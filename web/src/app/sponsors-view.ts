// Biblioteca de patrocinadores (S6): alta, edición y baja, y llevarla a otro equipo.
import { confirmDialog } from '../components/confirm-dialog';
import { element } from '../util/element';
import { field } from '../components/field';
import { createImportForm } from '../components/import-form';
import { askRepeatedSponsor } from '../components/sponsor-dialogs';
import { projectsUsing, SPONSOR_NAME_MAX, SPONSOR_SLOGAN_MAX, type Sponsor } from '../domain/sponsor';
import { readSponsors } from '../format/read-sponsors';
import { saveSponsorLibrary } from '../services/save-sponsors';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';
import { HOME_HASH } from '../routes/routes';

const LOGO_ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml';

export function createSponsorsView(
  projects: ProjectStore,
  signal: AbortSignal,
  { sponsors, desktop }: AppContext,
): HTMLElement {
  const list = element('ul', { className: 'project-list ios-list sponsor-list', ariaLabel: 'Patrocinadores' });
  const empty = element('p', { className: 'empty' }, 'Todavía no hay patrocinadores. Añade el primero.');
  const status = element('p', { className: 'muted', role: 'status' });
  const problem = element('p', { className: 'error', role: 'alert' });

  // --- Formulario de alta y de edición ---
  let editing: Sponsor | null = null;
  const heading = element('h3', {}, 'Añadir patrocinador');
  const name = element('input', { name: 'name', maxLength: SPONSOR_NAME_MAX, autocomplete: 'off' });
  const slogan = element('input', { name: 'slogan', maxLength: SPONSOR_SLOGAN_MAX, autocomplete: 'off' });
  const logo = element('input', { name: 'logo', type: 'file', accept: LOGO_ACCEPT });
  const logoLabel = field('Logo (PNG, JPEG, WebP o SVG, hasta 10 MB)', logo);
  const formError = element('p', { className: 'error', role: 'alert' });
  const save = element('button', { className: 'button button--filled' }, 'Añadir');
  const cancel = element('button', { type: 'button', className: 'button button--tinted', hidden: true }, 'Cancelar');
  const form = element(
    'form',
    { className: 'card form sponsor-form', noValidate: true },
    heading,
    field('Nombre', name),
    field('Lema (opcional)', slogan),
    logoLabel,
    formError,
    element('div', { className: 'actions' }, save, cancel),
  );

  const resetForm = () => {
    editing = null;
    form.reset();
    heading.textContent = 'Añadir patrocinador';
    save.textContent = 'Añadir';
    logoLabel.querySelector('span')!.textContent = 'Logo (PNG, JPEG, WebP o SVG, hasta 10 MB)';
    cancel.hidden = true;
    formError.textContent = '';
  };

  const startEditing = (sponsor: Sponsor) => {
    editing = sponsor;
    form.reset();
    name.value = sponsor.name;
    slogan.value = sponsor.slogan;
    heading.textContent = `Editar «${sponsor.name}»`;
    save.textContent = 'Guardar cambios';
    logoLabel.querySelector('span')!.textContent = 'Logo nuevo (si no eliges ninguno, se conserva)';
    cancel.hidden = false;
    formError.textContent = '';
    status.textContent = '';
    form.scrollIntoView({ block: 'nearest' });
    name.focus();
  };

  cancel.addEventListener('click', resetForm);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError.textContent = '';
    status.textContent = '';
    problem.textContent = '';
    save.disabled = true;
    try {
      const input = { name: name.value, slogan: slogan.value, file: logo.files?.[0] };
      const result = editing ? await sponsors.update(editing.id, input) : await sponsors.add(input);
      if (signal.aborted) return;
      if (!result.ok) {
        formError.textContent = result.error;
        return;
      }
      status.textContent = editing
        ? `Se han guardado los cambios de «${result.sponsor.name}».`
        : `Se ha añadido «${result.sponsor.name}».`;
      resetForm();
      await refresh();
    } catch (error) {
      console.error('No se ha podido guardar el patrocinador', error);
      formError.textContent = 'No se ha podido guardar el patrocinador.';
    } finally {
      save.disabled = false;
    }
  });

  // --- Lista ---
  let urls: string[] = [];
  const release = () => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
  };
  signal.addEventListener('abort', release);

  let current: Sponsor[] = [];
  const exportButton = element('button', { type: 'button', className: 'button button--tinted' }, 'Exportar');

  const sponsorItem = (sponsor: Sponsor): HTMLElement => {
    const url = URL.createObjectURL(new Blob([sponsor.logo.png], { type: 'image/png' }));
    urls.push(url);
    const edit = element('button', { type: 'button', className: 'button button--tinted' }, 'Editar');
    edit.addEventListener('click', () => startEditing(sponsor));
    const remove = element('button', { type: 'button', className: 'button button--destructive' }, 'Quitar');
    remove.addEventListener('click', () => void removeSponsor(sponsor, remove));
    return element(
      'li',
      { className: 'project-item sponsor-item' },
      element('img', { className: 'sponsor-logo', src: url, alt: `Logo de ${sponsor.name}` }),
      element(
        'div',
        { className: 'sponsor-text' },
        element('h3', {}, sponsor.name),
        ...(sponsor.slogan ? [element('p', { className: 'muted' }, sponsor.slogan)] : []),
      ),
      element('div', { className: 'actions' }, edit, remove),
    );
  };

  const removeSponsor = async (sponsor: Sponsor, button: HTMLButtonElement) => {
    status.textContent = '';
    problem.textContent = '';
    button.disabled = true;
    try {
      const using = await countProjectsUsing(projects, sponsor.id);
      const message =
        using === 0
          ? `¿Quitar «${sponsor.name}» de la biblioteca? No se puede deshacer.`
          : `${using === 1 ? 'Lo usa 1 proyecto' : `Lo usan ${using} proyectos`}: «${sponsor.name}». ` +
            'Si lo quitas de la biblioteca, los proyectos lo conservan. ¿Quitarlo?';
      if (!(await confirmDialog(message, 'Quitar'))) return;
      await sponsors.remove(sponsor.id);
      if (editing?.id === sponsor.id) resetForm();
      await refresh();
    } catch (error) {
      console.error('No se ha podido quitar el patrocinador', error);
      problem.textContent = `No se ha podido quitar «${sponsor.name}».`;
    } finally {
      button.disabled = false;
    }
  };

  const refresh = async () => {
    try {
      const library = await sponsors.list();
      if (signal.aborted) return;
      current = library;
      release();
      list.replaceChildren(...library.map(sponsorItem));
      empty.hidden = library.length > 0;
      list.hidden = library.length === 0;
      exportButton.disabled = library.length === 0;
    } catch (error) {
      console.error('No se ha podido leer la biblioteca de patrocinadores', error);
      problem.textContent = 'No se ha podido leer la biblioteca de patrocinadores.';
    }
  };

  // --- Llevarla a otro equipo ---
  exportButton.disabled = true;
  exportButton.addEventListener('click', async () => {
    exportButton.disabled = true;
    status.textContent = '';
    problem.textContent = '';
    try {
      const path = await saveSponsorLibrary(current, desktop);
      if (path !== null) status.textContent = `Se ha guardado «${path}».`;
    } catch (error) {
      console.error('No se ha podido exportar la biblioteca', error);
      problem.textContent = 'No se ha podido exportar la biblioteca.';
    }
    exportButton.disabled = current.length === 0;
  });

  const importForm = createImportForm('Importar patrocinadores (archivo ZIP)', async (file) => {
    status.textContent = '';
    problem.textContent = '';
    const read = await readSponsors(file);
    if (!read.ok) return read.error;
    const outcome = await sponsors.importSponsors(read.sponsors, (existing) =>
      askRepeatedSponsor(existing, signal),
    );
    if (signal.aborted) return;
    status.textContent = outcome.cancelled
      ? 'Importación cancelada. La biblioteca no ha cambiado.'
      : importSummary(outcome.added, outcome.replaced);
    await refresh();
  });

  void refresh();

  const back = element('a', { className: 'button button--plain', href: HOME_HASH }, '‹ Volver');
  return element(
    'div',
    { className: 'sponsors-view' },
    back,
    element('h2', {}, 'Patrocinadores'),
    status,
    problem,
    form,
    list,
    empty,
    element('div', { className: 'actions' }, exportButton),
    importForm,
  );
}

async function countProjectsUsing(projects: ProjectStore, sponsorId: string): Promise<number> {
  try {
    return projectsUsing(sponsorId, await projects.list());
  } catch (error) {
    // Sin poder leerlos, se quita igual: los proyectos guardan su propia copia.
    console.error('No se han podido leer los proyectos', error);
    return 0;
  }
}

function importSummary(added: number, replaced: number): string {
  const parts = [
    added > 0 && `${added === 1 ? 'Se ha añadido 1' : `Se han añadido ${added}`}`,
    replaced > 0 && `${replaced === 1 ? 'se ha sustituido 1' : `se han sustituido ${replaced}`}`,
  ].filter(Boolean) as string[];
  if (parts.length === 0) return 'El archivo no tenía ningún patrocinador.';
  const text = parts.join(' y ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}
