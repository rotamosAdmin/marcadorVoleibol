import { element } from '../util/element';
import {
  errorMessage,
  listGroup,
  row,
  segmented,
  segmentedRow,
  stackedRow,
} from '../components/field';
import { withBestOf } from '../domain/create-project';
import type { BestOf, MatchInfo } from '../domain/project';
import { validateInitialState } from '../domain/volleyball-rules';
import type { ProjectStore } from '../services/project-store';
import { createFormatRules } from './format-rules-form';
import { beforeFirstSet, formatBlocked } from './set-start-text';

/** Datos del partido y formato, con sus reglas. Cada cambio válido se guarda al momento. */
export function createMatchView(store: ProjectStore, signal: AbortSignal): HTMLElement {
  const { match, rules } = store.state.project!;
  const save = (change: Partial<MatchInfo>) => {
    store.update((project) => ({ ...project, match: { ...project.match, ...change } }));
  };

  const name = element('input', { value: match.name, autocomplete: 'off' });
  const nameError = errorMessage('match-name-error', name);
  name.addEventListener('input', () => {
    const value = name.value.trim();
    nameError(value ? '' : 'El nombre del partido es obligatorio; se conserva el anterior.');
    if (value) save({ name: value });
  });
  // También se puede cambiar desde la cabecera.
  const projectId = store.state.project!.id;
  let shownName = match.name;
  const unsubscribe = store.subscribe(({ project }) => {
    if (project?.id !== projectId || project.match.name === shownName) return;
    shownName = project.match.name;
    // Mientras se escribe aquí, no se toca.
    if (document.activeElement !== name) {
      name.value = shownName;
      nameError('');
    }
  });
  signal.addEventListener('abort', unsubscribe);
  // En uno nuevo, el nombre provisional queda seleccionado para escribir encima.
  if (store.isNew) {
    queueMicrotask(() => {
      name.focus();
      name.select();
    });
  }

  const text = (key: 'date' | 'time' | 'competition' | 'category' | 'venue' | 'note', type = 'text') => {
    const input = element('input', { type, value: match[key] });
    input.addEventListener('input', () => save({ [key]: input.value.trim() }));
    return input;
  };

  const format = segmented(
    'Formato',
    'match-format',
    [
      ['3', 'Mejor de 3 sets'],
      ['5', 'Mejor de 5 sets'],
      ['friendly', 'Amistoso'],
    ],
    String(rules.bestOf),
  );
  const formatError = errorMessage('match-format-error', format.node);
  const formatRules = createFormatRules(store);
  format.node.addEventListener('change', () => {
    const project = store.state.project!;
    const bestOf: BestOf = format.value === 'friendly' ? 'friendly' : (Number(format.value) as 3 | 5);
    const changed = withBestOf(project.rules, bestOf);
    const [reason] = validateInitialState(changed, project.initialState);
    if (reason) {
      format.value = String(project.rules.bestOf);
      const target = bestOf === 'friendly' ? 'amistoso' : `al mejor de ${bestOf}`;
      formatError(formatBlocked(target, reason, !beforeFirstSet(project)));
      return;
    }
    formatError('');
    store.update((current) => ({ ...current, rules: changed }));
    formatRules.refresh();
  });

  const form = element(
    'form',
    { noValidate: true },
    listGroup(
      'Partido',
      stackedRow('Nombre del partido (obligatorio)', name),
      nameError.node,
      row('Fecha', text('date', 'date'), 'date'),
      row('Hora', text('time', 'time'), 'date'),
      row('Lugar', text('venue'), 'aligned'),
      row('Competición', text('competition'), 'aligned'),
      row('Categoría', text('category'), 'aligned'),
      row('Texto libre para la portada (una línea)', text('note')),
    ),
    listGroup(
      'Formato',
      segmentedRow('Se juega al', format),
      formatError.node,
      ...formatRules.rows,
      formatRules.error,
    ),
  );
  form.addEventListener('submit', (event) => event.preventDefault());
  return element('div', { className: 'match-view' }, form);
}
