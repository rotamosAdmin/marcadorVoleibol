import type { ProjectStore } from '../services/project-store';
import { element } from '../util/element';
import { pencilIcon } from './icons';

const EDIT_LABEL = 'Cambiar el nombre del partido';

/** El nombre del partido en la cabecera, con un lápiz para cambiarlo allí mismo. */
export function createProjectTitle(store: ProjectStore) {
  const name = element('p', { className: 'project-name' });
  const input = element('input', { autocomplete: 'off', ariaLabel: 'Nombre del partido', hidden: true });
  const edit = element(
    'button',
    { type: 'button', className: 'icon-button', title: EDIT_LABEL, ariaLabel: EDIT_LABEL },
    pencilIcon(),
  );
  /** Proyecto cuyo nombre se está escribiendo. */
  let editing: string | null = null;

  const close = () => {
    editing = null;
    input.hidden = true;
    name.hidden = false;
    edit.hidden = false;
  };

  /** Un nombre vacío conserva el anterior. */
  const save = () => {
    const id = editing;
    if (id === null) return;
    const value = input.value.trim();
    close();
    const project = store.state.project;
    if (!value || project?.id !== id || value === project.match.name) return;
    store.update((current) => ({ ...current, match: { ...current.match, name: value } }));
  };

  edit.addEventListener('click', () => {
    const project = store.state.project;
    if (!project) return;
    editing = project.id;
    input.value = project.match.name;
    name.hidden = true;
    edit.hidden = true;
    input.hidden = false;
    input.focus();
    input.select();
  });
  input.addEventListener('blur', save);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    if (event.key === 'Enter') save();
    else close();
    edit.focus();
  });

  return {
    nodes: [name, input, edit],
    show(text: string): void {
      name.textContent = text;
      // Al pasar a otro proyecto, o a ninguno, se deja de escribir.
      if (editing !== null && store.state.project?.id !== editing) close();
    },
  };
}
