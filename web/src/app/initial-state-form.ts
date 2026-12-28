import { checkSets } from '../components/sets-check';
import { createStartFields, markFields } from '../components/start-fields';
import type { InitialState } from '../domain/project';
import type { ProjectStore } from '../services/project-store';
import { element } from '../util/element';

export interface InitialStateForm {
  readonly node: HTMLElement;
  /** `false` mientras lo escrito no se puede guardar. */
  valid(): boolean;
  /** Rehace los campos si el estado guardado ha cambiado por otro camino (deshacer, empezar el set). */
  sync(): void;
  /** Rehace los campos con lo guardado. */
  reset(): void;
}

/**
 * Estado desde el que empieza el vídeo, en la tarjeta del primer set (D4): set, marcador, tiempos
 * muertos y sets anteriores. Quién saca es la elección «Saca» de la tarjeta. Se valida con las
 * reglas guardadas y se guarda en cuanto es válido; `onChange` avisa de cada cambio, se guarde o no.
 */
export function createInitialStateForm(store: ProjectStore, onChange: () => void): InitialStateForm {
  const node = element('form', {
    id: 'initial-state',
    className: 'initial-state',
    noValidate: true,
  });
  node.addEventListener('submit', (event) => event.preventDefault());
  let shownKey = '';
  let isValid = true;

  /** Lo que muestran los campos; el saque no, que se elige aparte. */
  const keyOf = ({ setNumber, previousSets, score, timeouts }: InitialState) =>
    JSON.stringify({ setNumber, previousSets, score, timeouts });

  const build = () => {
    const { rules, initialState, teams } = store.state.project!;
    shownKey = keyOf(initialState);
    isValid = true;
    const start = createStartFields({
      teams,
      rules,
      initial: initialState,
      labels: { setNumber: 'Empieza en el set', score: 'Marcador inicial', timeouts: 'Tiempos muertos ya pedidos' },
      names: { setNumber: 'set-number', previous: 'previous' },
    });
    // El aviso, al pie del recuadro.
    const errors = element('p', {
      id: 'initial-state-error',
      className: 'error',
      role: 'alert',
    });

    const read = (): InitialState => ({ ...start.read(), serving: store.state.project!.initialState.serving });

    const showErrors = (messages: string[], failing: string[]) => {
      errors.replaceChildren(
        ...(messages.length
          ? [
              element('span', {}, 'Los cambios no se guardan hasta corregir esto:'),
              ...messages.map((message) => element('span', {}, message)),
            ]
          : []),
      );
      markFields(start.fields, failing, errors.id);
    };

    node.oninput = () => {
      start.showVisible();
      const initial = read();
      const { start: problems } = checkSets({
        rules: store.state.project!.rules,
        initialState: initial,
      });
      showErrors(problems.messages, problems.fields);
      isValid = problems.messages.length === 0;
      if (isValid) {
        shownKey = keyOf(initial);
        store.update((project) => ({ ...project, initialState: initial }));
      }
      onChange();
    };

    node.replaceChildren(element('div', { className: 'ios-list' }, ...start.nodes, errors));
  };

  build();
  return {
    node,
    valid: () => isValid,
    reset: build,
    sync: () => {
      if (keyOf(store.state.project!.initialState) !== shownKey) build();
    },
  };
}
