import { projectHash } from '../routes/routes';
import { parseLiveReference, type CloudMatchRecord } from '../domain/live-cloud';
import {
  liveMatchName,
  overviewLiveMatch,
  type LiveImportChoice,
  type LiveSet,
} from '../domain/live-import';
import type { Project } from '../domain/project';
import type { ConflictChoice } from '../services/import-project';
import { importLiveMatch } from '../services/import-live-match';
import type { LiveCloudClient } from '../services/live-cloud-client';
import type { ProjectStore } from '../services/project-store';
import { choiceDialog } from './choice-dialog';
import { element } from '../util/element';
import { choice, errorMessage, field, radio } from './field';

const MESSAGES = {
  invalid:
    'Escribe el código del partido (6 letras y números, como «K7M3QX») o pega el enlace para seguirlo.',
  editLink: 'Ese enlace es para anotar el partido. Hace falta el código o el enlace para seguirlo.',
  offline: 'Para importar por código hace falta conexión a internet. Comprueba la conexión e inténtalo de nuevo.',
  missing: (code: string) =>
    `No hay ningún partido con el código ${code}. Comprueba que está bien escrito: los partidos se ` +
    'borran 30 días después de su último cambio.',
  unavailable: 'El servidor no responde ahora. Inténtalo más tarde.',
  noSets: 'Elige al menos un set.',
};

/** Qué se hace con lo elegido de un partido en directo. */
export interface LiveImportTarget {
  /** Solo se puede elegir un set: en un proyecto cabe uno. */
  readonly singleSet: boolean;
  /** Devuelve `false` si no se ha importado nada y hay que seguir mostrando la elección. */
  importChoice(record: CloudMatchRecord, choice: LiveImportChoice): Promise<boolean>;
}

/**
 * Buscar un partido anotado en directo por su código o su enlace, elegir qué importar de él y
 * dárselo a `target`.
 */
export function createLiveImportForm(
  cloud: LiveCloudClient,
  signal: AbortSignal,
  target: LiveImportTarget,
): HTMLElement {
  const input = element('input', {
    name: 'live-code',
    autocomplete: 'off',
    spellcheck: false,
    placeholder: 'K7M3QX o el enlace para seguirlo',
  });
  const search = element('button', { className: 'button button--tinted' }, 'Buscar');
  const error = errorMessage('live-import-error', input);
  const progress = element('p', { className: 'muted', role: 'status' });
  const found = element('div', { className: 'live-import' });

  const form = element(
    'form',
    { className: 'card form', noValidate: true },
    element('h3', {}, 'Partido anotado en directo'),
    field('Código o enlace del partido', input),
    element('div', { className: 'actions centered' }, search),
    error.node,
    progress,
    found,
  );

  input.addEventListener('input', () => {
    error('');
    found.replaceChildren();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    found.replaceChildren();
    const reference = parseLiveReference(input.value);
    if (reference.kind !== 'code') {
      error(reference.kind === 'edit-link' ? MESSAGES.editLink : MESSAGES.invalid);
      input.focus();
      return;
    }
    const { code } = reference;
    error('');
    search.disabled = true;
    progress.textContent = `Buscando el partido ${code}…`;
    const result = await cloud.readLog(code);
    progress.textContent = '';
    search.disabled = false;
    if (signal.aborted) return;
    if (result.kind === 'record') found.replaceChildren(choices(result.record));
    else error(result.kind === 'missing' ? MESSAGES.missing(code) : MESSAGES[result.kind]);
  });

  /** Lo encontrado, con la elección de qué importar. */
  const choices = (record: CloudMatchRecord): HTMLElement => {
    const overview = overviewLiveMatch(record);
    const { teams, setsWon, sets, inProgress } = overview;

    const options = target.singleSet ? oneOfMatchOrSet(sets) : matchOrSets(sets);
    const choiceError = element('p', { className: 'error', role: 'alert' });
    const confirm = element('button', { type: 'button', className: 'button button--filled' }, 'Importar');

    confirm.addEventListener('click', async () => {
      const chosen = options.read();
      if (!chosen) {
        choiceError.textContent = MESSAGES.noSets;
        return;
      }
      choiceError.textContent = '';
      confirm.disabled = true;
      try {
        if (await target.importChoice(record, chosen)) {
          found.replaceChildren();
          input.value = '';
        }
      } catch (cause) {
        console.error('No se ha podido importar el partido', cause);
        choiceError.textContent = 'No se ha podido importar el partido.';
      }
      confirm.disabled = false;
    });

    return element(
      'div',
      {},
      element('h3', {}, liveMatchName(teams)),
      element('p', {}, `Sets: ${setsWon.A}-${setsWon.B}${inProgress ? ' · en juego' : ' · terminado'}`),
      ...(inProgress
        ? [
            element(
              'p',
              { className: 'notice' },
              'El partido aún se está anotando: se importará lo anotado hasta ahora. ' +
                'Lo que se anote después no llegará al proyecto, pero puedes importarlo de nuevo.',
            ),
          ]
        : []),
      element('fieldset', {}, element('legend', {}, 'Qué importar'), ...options.nodes),
      choiceError,
      element('div', { className: 'actions' }, confirm),
    );
  };

  return form;
}

/** Lo que se marca antes de pulsar «Importar»; `read` da `null` si falta elegir. */
interface ImportOptions {
  readonly nodes: HTMLElement[];
  read(): LiveImportChoice | null;
}

/** El partido entero en un proyecto, o un proyecto por cada set marcado. */
function matchOrSets(sets: readonly LiveSet[]): ImportOptions {
  const whole = radio('live-import-kind', true);
  const bySets = radio('live-import-kind', false);
  const setInputs = sets.map((set) => ({
    set,
    input: element('input', { type: 'checkbox', checked: true, disabled: true }),
  }));
  const showSets = () => setInputs.forEach(({ input }) => (input.disabled = !bySets.checked));
  whole.addEventListener('change', showSets);
  bySets.addEventListener('change', showSets);

  return {
    nodes: [
      choice(whole, 'El partido entero, en un proyecto'),
      choice(bySets, 'Sets por separado, un proyecto por set'),
      ...setInputs.map(({ set, input }) => choice(input, setLabel(set))),
    ],
    read() {
      if (!bySets.checked) return { kind: 'match' };
      const setNumbers = setInputs.filter(({ input }) => input.checked).map(({ set }) => set.setNumber);
      return setNumbers.length > 0 ? { kind: 'sets', setNumbers } : null;
    },
  };
}

/** El partido entero o un solo set. */
function oneOfMatchOrSet(sets: readonly LiveSet[]): ImportOptions {
  const whole = radio('live-import-kind', true);
  const setInputs = sets.map((set) => ({ set, input: radio('live-import-kind', false) }));
  return {
    nodes: [
      choice(whole, 'El partido entero'),
      ...setInputs.map(({ set, input }) => choice(input, `Solo el ${setLabel(set).replace('Set', 'set')}`)),
    ],
    read() {
      const chosen = setInputs.find(({ input }) => input.checked);
      return chosen ? { kind: 'sets', setNumbers: [chosen.set.setNumber] } : { kind: 'match' };
    },
  };
}

/**
 * Los proyectos nuevos que salen de lo elegido. Con uno, lo abre; con varios, llama a `onImported`
 * para que se vean en la lista.
 */
export function importAsProjects(
  store: ProjectStore,
  signal: AbortSignal,
  onImported: (projects: readonly Project[]) => void,
): LiveImportTarget {
  return {
    singleSet: false,
    async importChoice(record, chosen) {
      const result = await importLiveMatch(store, record, chosen, askConflict);
      if (result.kind !== 'imported') return false;
      const { projects } = result;
      const [first] = projects;
      if (projects.length === 1 && first) {
        if (!signal.aborted) location.hash = projectHash(first.id);
      } else {
        // Al guardarlos han quedado abiertos; ninguno se está editando.
        store.close();
        onImported(projects);
      }
      return true;
    },
  };
}

function setLabel({ setNumber, score, closed, winner }: LiveSet): string {
  const state = !closed ? ' (en juego)' : winner ? '' : ' (empate)';
  return `Set ${setNumber}: ${score.A}-${score.B}${state}`;
}

function askConflict(existing: readonly Project[]): Promise<ConflictChoice> {
  const list = existing.map((project) => `«${project.match.name}»`).join(', ');
  const message =
    existing.length === 1
      ? `Ya importaste esto antes: ${list}. ¿Qué quieres hacer?`
      : `Ya importaste antes parte de esto: ${list}. ¿Qué quieres hacer con ellos?`;
  return choiceDialog(
    `${message} Al reemplazar se pierden los cambios hechos en el escritorio.`,
    [
      { value: 'replace', label: 'Reemplazar', className: 'button--destructive' },
      { value: 'copy', label: 'Guardar como copia', className: 'button--filled' },
    ],
  );
}
