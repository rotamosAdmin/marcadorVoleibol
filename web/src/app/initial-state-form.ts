import { element } from '../components/element';
import { numberInput, readNumber, row, segmented, segmentedRow } from '../components/field';
import type { InitialState, Score, TeamId } from '../domain/project';
import { isFriendly, MAX_FRIENDLY_SETS } from '../domain/volleyball-rules';
import type { ProjectStore } from '../services/project-store';
import { createPreviousSetsFields } from './previous-sets-fields';
import { checkSets, SET_NUMBER_KEY, scoreKey } from './sets-check';

const TEAMS: readonly TeamId[] = ['A', 'B'];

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
    const { previousSets } = initialState;
    // Cada campo con su clave, para marcar los que fallan.
    const fields = new Map<string, HTMLInputElement>();

    /** Título de un bloque de filas. */
    const heading = (title: string, split = false) =>
      element('div', { className: split ? 'ios-list__heading initial-state__split' : 'ios-list__heading' }, title);

    /** Bajo un título, una fila por equipo. */
    const scoreInputs = (title: string, group: string, value: Score, split = false) => {
      const inputs = { A: numberInput(value.A, 0), B: numberInput(value.B, 0) };
      for (const team of TEAMS) fields.set(scoreKey(group, team), inputs[team]);
      return {
        nodes: [heading(title, split), ...TEAMS.map((team) => row(teams[team].name, inputs[team]))],
        read: (): Score => ({
          A: readNumber(inputs.A),
          B: readNumber(inputs.B),
        }),
      };
    };

    // Un amistoso no tiene un último set: el número se escribe, de 1 a 99.
    const setNumber = isFriendly(rules.bestOf) ? freeSetNumber() : officialSetNumber();
    if (setNumber.input) fields.set(SET_NUMBER_KEY, setNumber.input);

    const previous = createPreviousSetsFields(teams, previousSets, fields);
    const previousHeading = heading('Sets anteriores');

    const score = scoreInputs('Marcador inicial', 'score', initialState.score);
    const timeouts = scoreInputs('Tiempos muertos ya pedidos', 'timeouts', initialState.timeouts, true);
    // El aviso, al pie del recuadro.
    const errors = element('p', {
      id: 'initial-state-error',
      className: 'error',
      role: 'alert',
    });

    const showVisibleFields = () => {
      const played = setNumber.played();
      previousHeading.hidden = played === 0;
      previous.show(played);
    };

    /** Lo que hay escrito. Un campo vacío es `NaN`. */
    const read = (): InitialState => {
      const number = setNumber.read();
      return {
        setNumber: number,
        previousSets: previous.read(number, setNumber.played()),
        score: score.read(),
        timeouts: timeouts.read(),
        serving: store.state.project!.initialState.serving,
      };
    };

    const showErrors = (messages: string[], failing: string[]) => {
      errors.replaceChildren(
        ...(messages.length
          ? [
              element('span', {}, 'Los cambios no se guardan hasta corregir esto:'),
              ...messages.map((message) => element('span', {}, message)),
            ]
          : []),
      );
      for (const [key, input] of fields) {
        const fails = failing.includes(key);
        input.ariaInvalid = fails ? 'true' : null;
        if (fails) input.setAttribute('aria-describedby', errors.id);
        else input.removeAttribute('aria-describedby');
      }
    };

    node.oninput = () => {
      showVisibleFields();
      const initial = read();
      const { start } = checkSets({
        rules: store.state.project!.rules,
        initialState: initial,
      });
      showErrors(start.messages, start.fields);
      isValid = start.messages.length === 0;
      if (isValid) {
        shownKey = keyOf(initial);
        store.update((project) => ({ ...project, initialState: initial }));
      }
      onChange();
    };

    node.replaceChildren(
      element(
        'div',
        { className: 'ios-list' },
        setNumber.node,
        ...score.nodes,
        ...timeouts.nodes,
        previousHeading,
        ...previous.nodes,
        errors,
      ),
    );
    showVisibleFields();

    /** «Empieza en el set» con un botón por set, en un partido al mejor de 3 o de 5. */
    function officialSetNumber() {
      const control = segmented(
        'Empieza en el set',
        'set-number',
        rules.sets.map((_, index) => [String(index + 1), String(index + 1)] as const),
        String(initialState.setNumber),
      );
      return {
        node: segmentedRow('Empieza en el set', control),
        input: undefined as HTMLInputElement | undefined,
        read: () => Number(control.value),
        played: () => Number(control.value) - 1,
      };
    }

    /** «Empieza en el set» como número, en un amistoso. */
    function freeSetNumber() {
      const input = numberInput(initialState.setNumber, 1, MAX_FRIENDLY_SETS);
      return {
        node: row('Empieza en el set', input, 'short'),
        input,
        read: () => readNumber(input),
        // Con el campo vacío o fuera de rango, no se muestra ninguna fila hasta corregirlo.
        played: () => {
          const number = readNumber(input);
          return Number.isInteger(number) && number >= 1 ? Math.min(number, MAX_FRIENDLY_SETS) - 1 : 0;
        },
      };
    }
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
