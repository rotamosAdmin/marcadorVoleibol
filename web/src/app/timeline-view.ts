import { element } from '../util/element';
import { eventDialog } from '../components/event-dialog';
import {
  choice,
  errorMessage,
  listGroup,
  row,
  segmented,
  segmentedRow,
} from '../components/field';
import { confirmDialog } from '../components/confirm-dialog';
import { describeEvent } from '../components/describe-event';
import { keepFocusOnClick } from '../components/keyboard';
import { createPlayerPanel } from '../components/player-panel';
import { syncDialog } from '../components/sync-dialog';
import { EVENT_LABELS } from '../domain/event-labels';
import { checkEvents, type CheckedStep } from '../domain/event-issues';
import {
  createEvent,
  idsFrom,
  insertEvent,
  moveEvent,
  neighbourTime,
  removeEvents,
  replaceEvent,
  shiftEvents,
  sortByTime,
  syncEvents,
  type NewEvent,
} from '../domain/event-list';
import { searchEvents } from '../domain/event-search';
import { currentState } from '../domain/match-state';
import type { MatchEvent, MatchEventType, Project, TeamId } from '../domain/project';
import { hasTimeProblem } from '../domain/timeline';
import { formatTime, parseOffset } from '../domain/video-time';
import { proposeSet } from '../domain/volleyball-rules';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';
import type { ProjectRoute } from '../routes/routes';

const TEAMS: readonly TeamId[] = ['A', 'B'];
/** Antes del evento, para ver la jugada. */
const LEAD_MS = 5000;

/** Cronología: todos los eventos con su resultado, para revisarlos y corregirlos. */
export function createTimelineView(
  store: ProjectStore,
  signal: AbortSignal,
  { player }: AppContext,
  { timeProblems }: Pick<ProjectRoute, 'timeProblems'>,
): HTMLElement {
  const { id: projectId, teams, rules } = store.state.project!;
  const playerPanel = player && createPlayerPanel(store, signal, player);
  const selected = new Set<string>();
  let steps: CheckedStep[] = [];
  let visible: CheckedStep[] = [];

  const project = () => store.state.project!;
  const message = element('p', { className: 'muted', role: 'status' });

  /** Todo cambio pasa por aquí, y así se puede deshacer. */
  const change = (events: (current: Project) => readonly MatchEvent[]) => {
    message.textContent = '';
    store.updateEvents(events);
  };

  // --- Edición ---

  const edit = async (event: MatchEvent) => {
    const edited = await eventDialog({ title: 'Editar evento', teams, drafts: [event], signal });
    if (!edited) return;
    const next = { ...event, ...edited } as MatchEvent;
    if (JSON.stringify(next) === JSON.stringify(event)) return;
    change((current) => replaceEvent(current, next));
  };

  const insert = async (index: number) => {
    const created = await eventDialog({
      title: index < project().events.length ? `Insertar en la posición ${index + 1}` : 'Añadir al final',
      teams,
      drafts: draftsAt(project(), index),
      signal,
    });
    if (!created) return;
    change((current) => {
      const event = createEvent(created, neighbourTime(current.events, index));
      return insertEvent(current, index, event);
    });
  };

  const removeEventsOf = (ids: Iterable<string>) => change((current) => removeEvents(current, ids));

  /** «Situar en el vídeo»: los demás eventos van detrás de este según la hora real (L8). */
  const sync = async (event: MatchEvent) => {
    const chosen = await syncDialog({
      eventName: describeEvent(event, project()),
      videoTimeMs: player?.timeMs ?? null,
      signal,
    });
    if (!chosen) return;
    const result = syncEvents(project().events, event.id, chosen.videoTimeMs, chosen.scope);
    if (result.overwritten > 0) {
      const count =
        result.overwritten === 1
          ? 'Cambiará el tiempo de 1 evento que ya lo tenía.'
          : `Cambiarán los tiempos de ${result.overwritten} eventos que ya los tenían.`;
      if (!(await confirmDialog(count, 'Cambiar tiempos')) || signal.aborted) return;
    }
    if (result.events === project().events) {
      message.textContent = 'Los eventos ya estaban en esos momentos.';
      return;
    }
    const placed = result.events.filter((e, index) => e !== project().events[index]).length;
    change(() => result.events);
    message.textContent = `Eventos situados: ${placed}.`;
  };

  // --- Búsqueda ---

  const typeFilter = select('Todos', Object.entries(EVENT_LABELS));
  const teamFilter = segmented(
    'Equipo',
    'timeline-team',
    [['', 'Todos'], ...TEAMS.map((team) => [team, teams[team].name] as const)],
    '',
  );
  const setFilter = segmented(
    'Set',
    'timeline-set',
    [['', 'Todos'], ...rules.sets.map((_, index) => [String(index + 1), String(index + 1)] as const)],
    '',
  );
  const textFilter = element('input', { type: 'search', autocomplete: 'off', placeholder: '18:30 o 18-20' });
  const textError = errorMessage('timeline-search-error', textFilter);
  // Desde el aviso de «Generar vídeo» se llega con estos eventos solos.
  const problemsFilter = element('input', { type: 'checkbox', checked: timeProblems });
  const filters = element(
    'form',
    { role: 'search' },
    listGroup(
      'Buscar',
      row('Tipo', typeFilter),
      segmentedRow('Equipo', teamFilter),
      segmentedRow('Set', setFilter),
      row('Tiempo o marcador', textFilter),
      textError.node,
      choice(problemsFilter, 'Solo con problemas de tiempo'),
    ),
  );
  filters.addEventListener('submit', (event) => event.preventDefault());
  filters.addEventListener('input', () => showRows());

  const searching = () => [typeFilter, teamFilter, setFilter, textFilter].some((c) => c.value.trim());
  const filtering = () => problemsFilter.checked || searching();

  // --- Desplazar ---

  const amount = element('input', { autocomplete: 'off', placeholder: '1,5 o -2' });
  const amountError = errorMessage('timeline-shift-error', amount);
  const scope = segmented(
    'Eventos',
    'timeline-scope',
    [
      ['selected', 'Los marcados'],
      ['from', 'Desde el primero marcado'],
      ['all', 'Todos'],
    ],
    'selected',
  );
  const shiftForm = element(
    'form',
    { noValidate: true },
    listGroup(
      'Desplazar',
      row('Desplazar (segundos)', amount),
      amountError.node,
      segmentedRow('Eventos', scope),
      element(
        'div',
        { className: 'ios-row' },
        element('button', { className: 'button button--tinted' }, 'Desplazar'),
      ),
    ),
  );
  shiftForm.addEventListener('submit', (submit) => {
    submit.preventDefault();
    message.textContent = '';
    const offset = parseOffset(amount.value);
    if (!offset.ok) return amountError(offset.error);
    const { events } = project();
    const marked = events.filter((event) => selected.has(event.id));
    if (scope.value !== 'all' && marked.length === 0) {
      return amountError('Marca antes algún evento en la tabla.');
    }
    const ids =
      scope.value === 'all'
        ? events.map((event) => event.id)
        : scope.value === 'from'
          ? idsFrom(events, marked[0]!.id)
          : marked.map((event) => event.id);
    const result = shiftEvents(events, ids, offset.ms);
    if (!result.ok) return amountError(result.error);
    amountError('');
    if (result.events === events) return;
    const moved = result.events.filter((event, index) => event !== events[index]).length;
    change(() => result.events);
    message.textContent = `Eventos desplazados: ${moved}.`;
  });
  amount.addEventListener('input', () => amountError(''));

  // --- Acciones generales ---

  const undoButton = button('Deshacer', () => {
    message.textContent = '';
    store.undo();
  });
  const redoButton = button('Rehacer', () => {
    message.textContent = '';
    store.redo();
  });
  const removeButton = button('', () => removeEventsOf(selected));
  removeButton.className = 'button button--destructive';
  const addButton = button('Añadir al final', () => void insert(project().events.length));

  const outOfOrder = element('p', { className: 'notice' });
  const sortWarning = element(
    'div',
    { className: 'card sort-warning' },
    outOfOrder,
    button('Ordenar por tiempo', () => change(sortByTime)),
  );
  const summary = element('p', { className: 'muted', role: 'status' });

  // --- Lista ---

  const selectAll = element('input', { type: 'checkbox' });
  selectAll.addEventListener('change', () => {
    for (const { event } of visible) {
      if (selectAll.checked) selected.add(event.id);
      else selected.delete(event.id);
    }
    showRows();
  });
  const selectAllRow = element(
    'label',
    { className: 'ios-row timeline__all' },
    selectAll,
    element('span', {}, 'Marcar todos los que se muestran'),
  );
  const body = element('ol', { className: 'timeline__events', ariaLabel: 'Eventos' });
  const table = element('div', { className: 'timeline ios-list' }, selectAllRow, body);
  const empty = element('p', { className: 'empty' });

  const showSelection = () => {
    removeButton.textContent = `Eliminar marcados (${selected.size})`;
    removeButton.disabled = selected.size === 0;
    const marked = visible.filter(({ event }) => selected.has(event.id)).length;
    selectAll.checked = marked > 0 && marked === visible.length;
    selectAll.indeterminate = marked > 0 && marked < visible.length;
  };

  const showRows = () => {
    const search = searchEvents({
      type: (typeFilter.value || null) as MatchEventType | null,
      team: (teamFilter.value || null) as TeamId | null,
      setNumber: setFilter.value ? Number(setFilter.value) : null,
      text: textFilter.value,
    });
    textError(search.error);
    visible = steps.filter(
      (step) => search.matches(step) && (!problemsFilter.checked || hasTimeProblem(step)),
    );

    // La lista se rehace entera: hay que devolver el foco al control que lo tenía.
    const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
    body.replaceChildren(...visible.map(rowFor));
    if (focused) body.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();

    table.hidden = visible.length === 0;
    empty.textContent =
      steps.length === 0
        ? 'Todavía no hay eventos. Regístralos en Marcador o añádelos aquí.'
        : visible.length === 0
          ? problemsFilter.checked && !searching()
            ? 'Ningún evento tiene problemas de tiempo.'
            : 'Ningún evento coincide con la búsqueda.'
          : '';
    showSelection();
  };

  function rowFor(step: CheckedStep): HTMLLIElement {
    const { event, state, issues } = step;
    const { set } = state;
    const index = steps.indexOf(step);
    const name = `evento ${index + 1}`;

    const check = element('input', {
      type: 'checkbox',
      checked: selected.has(event.id),
      ariaLabel: `Marcar el ${name}`,
    });
    check.dataset.key = `check:${event.id}`;
    check.addEventListener('change', () => {
      if (check.checked) selected.add(event.id);
      else selected.delete(event.id);
      showSelection();
    });

    const action = (key: string, symbol: string, label: string, onClick: () => void) => {
      const node = button(symbol, onClick);
      node.ariaLabel = `${label} el ${name}`;
      node.title = label;
      node.dataset.key = `${key}:${event.id}`;
      return node;
    };
    const up = action('up', '↑', 'Subir', () => change((c) => moveEvent(c, event.id, index - 1)));
    const down = action('down', '↓', 'Bajar', () => change((c) => moveEvent(c, event.id, index + 1)));
    // Con una búsqueda, el vecino puede estar oculto y parecería que no pasa nada.
    up.disabled = filtering() || index === 0;
    down.disabled = filtering() || index === steps.length - 1;
    const remove = action('remove', '✕', 'Eliminar', () => removeEventsOf([event.id]));
    remove.className = 'button button--destructive';

    const team = 'team' in event ? ` · ${teams[event.team].name}` : '';
    const detail =
      event.type === 'match_end'
        ? describeMatchEnd(step, teams)
        : set
          ? `Set ${set.setNumber} · ${set.score.A}-${set.score.B} · Saca ${teams[set.serving].name}`
          : '';
    return element(
      'li',
      { className: 'timeline__event' },
      element('label', { className: 'timeline__check' }, check),
      element(
        'span',
        { className: 'timeline__time numeric' },
        event.videoTimeMs === null ? '—' : formatTime(event.videoTimeMs),
      ),
      element(
        'div',
        { className: 'timeline__info' },
        element('span', { className: 'timeline__type' }, `${describeType(event)}${team}`),
        element('span', { className: 'timeline__detail numeric' }, detail),
      ),
      element(
        'div',
        { className: 'timeline__actions' },
        ...watchButton(event, action),
        action('sync', '◎', 'Situar en el vídeo', () => void sync(event)),
        action('edit', '✎', 'Editar', () => void edit(event)),
        action('insert', '＋', 'Insertar antes de', () => void insert(index)),
        up,
        down,
        remove,
      ),
      ...(issues.length > 0
        ? [
            element(
              'div',
              { className: 'timeline__issues' },
              ...issues.map((issue) => element('span', { className: 'pill pill--warning' }, `⚠ ${issue.message}`)),
            ),
          ]
        : []),
    );
  }

  /** Con un vídeo abierto, para ir al momento del evento. */
  function watchButton(
    { videoTimeMs }: MatchEvent,
    action: (key: string, symbol: string, label: string, onClick: () => void) => HTMLButtonElement,
  ): HTMLButtonElement[] {
    if (player?.status !== 'ready' || videoTimeMs === null) return [];
    return [action('watch', '▶', 'Ver en el vídeo', () => player.seek(videoTimeMs - LEAD_MS))];
  }

  let shown: Project | null = null;
  const showTimeline = () => {
    const current = store.state.project;
    // El almacén también avisa al terminar de guardar.
    if (!current || current.id !== projectId || current === shown) return;
    shown = current;
    steps = checkEvents(current);

    const ids = new Set(current.events.map((event) => event.id));
    for (const id of selected) if (!ids.has(id)) selected.delete(id);

    const disordered = steps.filter((s) => s.issues.some((i) => i.code === 'time_out_of_order')).length;
    sortWarning.hidden = disordered === 0;
    outOfOrder.textContent = `⚠ Eventos con un tiempo anterior al que les precede: ${disordered}.`;

    const flagged = steps.filter((step) => step.issues.length > 0).length;
    summary.textContent = `Eventos: ${steps.length}. Con avisos: ${flagged}.`;
    undoButton.disabled = !store.canUndo;
    redoButton.disabled = !store.canRedo;
    showRows();
  };

  const unsubscribe = store.subscribe(showTimeline);
  const unsubscribePlayer = player?.subscribe(showRows);
  signal.addEventListener('abort', () => {
    unsubscribe();
    unsubscribePlayer?.();
  });
  showTimeline();

  const node = element(
    'div',
    { className: 'timeline-view' },
    ...(playerPanel ?? []),
    filters,
    shiftForm,
    sortWarning,
    element('div', { className: 'actions' }, undoButton, redoButton, addButton, removeButton),
    summary,
    message,
    table,
    empty,
  );
  if (player) keepFocusOnClick(node);
  return node;
}

/** Valores propuestos para cada tipo de evento al insertarlo en `index`. */
export function draftsAt(project: Project, index: number): NewEvent[] {
  const log = { ...project, events: project.events.slice(0, index) };
  const { set, nextSet, setsPlayedBefore } = currentState(log);
  const { bestOf } = project.rules;
  const setNumber = nextSet ?? (bestOf === 'friendly' ? setsPlayedBefore + 2 : bestOf);
  const videoTimeMs = null;
  return [
    { type: 'point', team: 'A', videoTimeMs, payload: {} },
    { type: 'timeout', team: 'A', videoTimeMs, payload: {} },
    { type: 'serve_change', team: set?.serving === 'A' ? 'B' : 'A', videoTimeMs, payload: {} },
    {
      type: 'score_correction',
      videoTimeMs,
      payload: { score: set?.score ?? project.initialState.score },
    },
    { type: 'set_start', videoTimeMs, payload: proposeSet(log, setNumber) },
    { type: 'set_end', videoTimeMs, payload: {} },
    // Solo un amistoso lo termina la persona; en los demás no tendría efecto.
    ...(bestOf === 'friendly' ? [{ type: 'match_end', videoTimeMs, payload: {} } as const] : []),
  ];
}

/** «2-1 en sets · gana Leonas» o «2-2 en sets · empate». */
function describeMatchEnd({ state }: CheckedStep, teams: Project['teams']): string {
  const { setsWon, finished, matchWinner } = state;
  const sets = `${setsWon.A}-${setsWon.B} en sets`;
  if (!finished) return sets;
  return `${sets} · ${matchWinner ? `gana ${teams[matchWinner].name}` : 'empate'}`;
}

function describeType(event: MatchEvent): string {
  const label = EVENT_LABELS[event.type];
  if (event.type !== 'score_correction') return label;
  return `${label} a ${event.payload.score.A}-${event.payload.score.B}`;
}

/** Desplegable de filtro: la primera opción no filtra. */
function select(all: string, options: readonly (readonly [string, string])[]): HTMLSelectElement {
  return element(
    'select',
    {},
    element('option', { value: '' }, all),
    ...options.map(([value, label]) => element('option', { value }, label)),
  );
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', { type: 'button', className: 'button button--tinted' }, label);
  node.addEventListener('click', onClick);
  return node;
}
