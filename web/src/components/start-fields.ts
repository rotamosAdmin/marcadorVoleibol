import type { InitialState, MatchRules, PerTeam, Score, TeamId } from '../domain/project';
import { isFriendly, MAX_FRIENDLY_SETS } from '../domain/volleyball-rules';
import { element } from '../util/element';
import { numberInput, readNumber, row, segmented, segmentedRow } from './field';
import { createPreviousSetsFields } from './previous-sets-fields';
import { scoreKey, SET_NUMBER_KEY } from './sets-check';

const TEAMS: readonly TeamId[] = ['A', 'B'];

/** Lo que se escribe de un estado inicial; quién saca se elige aparte. */
export type StartDraft = Omit<InitialState, 'serving'>;

export interface StartFieldsOptions {
  readonly teams: PerTeam<{ readonly name: string }>;
  readonly rules: MatchRules;
  readonly initial: StartDraft;
  readonly labels: { readonly setNumber: string; readonly score: string; readonly timeouts: string };
  /** Nombres de los grupos de opciones, distintos de los demás de la pantalla. */
  readonly names: { readonly setNumber: string; readonly previous: string };
}

export interface StartFields {
  /** Las filas, en orden: set, puntos, tiempos muertos y sets anteriores. */
  readonly nodes: HTMLElement[];
  /** Cada campo con su clave, para marcar los que fallan. */
  readonly fields: ReadonlyMap<string, HTMLInputElement>;
  /** El set como control segmentado; en un amistoso se escribe y está en `fields`. */
  readonly setControl: HTMLFieldSetElement | null;
  /** Muestra las filas de los sets anteriores que tocan; hay que llamarla con cada cambio. */
  showVisible(): void;
  /** Lo que hay escrito. Un campo vacío es `NaN`. */
  read(): StartDraft;
}

/**
 * Campos de un estado inicial, comunes al vídeo que empieza a mitad de partido y al partido en directo
 * ya comenzado (D2 de `empezar-partido-ya-comenzado`). Un set que no existe en el formato no se marca,
 * pero se conserva lo escrito.
 */
export function createStartFields({ teams, rules, initial, labels, names }: StartFieldsOptions): StartFields {
  const fields = new Map<string, HTMLInputElement>();

  /** Título de un bloque de filas. */
  const heading = (title: string, split = false) =>
    element('div', { className: split ? 'ios-list__heading initial-state__split' : 'ios-list__heading' }, title);

  /** Bajo un título, una fila por equipo. */
  const scoreInputs = (title: string, group: string, value: Score, split = false) => {
    const inputs = { A: numberInput(value.A, 0), B: numberInput(value.B, 0) };
    for (const team of TEAMS) {
      fields.set(scoreKey(group, team), inputs[team]);
      inputs[team].ariaLabel = `${title}, ${teams[team].name}`;
    }
    return {
      nodes: [heading(title, split), ...TEAMS.map((team) => row(teams[team].name, inputs[team]))],
      read: (): Score => ({ A: readNumber(inputs.A), B: readNumber(inputs.B) }),
    };
  };

  /** Un botón por set, en un partido al mejor de 3 o de 5. */
  const officialSetNumber = () => {
    const control = segmented(
      labels.setNumber,
      names.setNumber,
      rules.sets.map((_, index) => [String(index + 1), String(index + 1)] as const),
      String(initial.setNumber),
    );
    const chosen = () => control.node.querySelector<HTMLInputElement>('input:checked');
    return {
      node: segmentedRow(labels.setNumber, control),
      control: control.node,
      read: () => Number(chosen()?.value ?? initial.setNumber),
      played: () => (chosen() ? Number(control.value) - 1 : 0),
      chosen: () => chosen() !== null,
    };
  };

  /** Un amistoso no tiene un último set: el número se escribe, de 1 a 99. */
  const freeSetNumber = () => {
    const input = numberInput(initial.setNumber, 1, MAX_FRIENDLY_SETS);
    fields.set(SET_NUMBER_KEY, input);
    return {
      node: row(labels.setNumber, input, 'short'),
      control: null,
      read: () => readNumber(input),
      // Con el campo vacío o fuera de rango, no se muestra ninguna fila hasta corregirlo.
      played: () => {
        const number = readNumber(input);
        return Number.isInteger(number) && number >= 1 ? Math.min(number, MAX_FRIENDLY_SETS) - 1 : 0;
      },
      chosen: () => true,
    };
  };

  const setNumber = isFriendly(rules.bestOf) ? freeSetNumber() : officialSetNumber();
  const score = scoreInputs(labels.score, 'score', initial.score);
  const timeouts = scoreInputs(labels.timeouts, 'timeouts', initial.timeouts, true);
  const previousHeading = heading('Sets anteriores');
  const previous = createPreviousSetsFields(teams, initial.previousSets, fields, names.previous);

  const showVisible = () => {
    const played = setNumber.played();
    previousHeading.hidden = played === 0;
    previous.show(played);
  };
  showVisible();

  return {
    nodes: [setNumber.node, ...score.nodes, ...timeouts.nodes, previousHeading, ...previous.nodes],
    fields,
    setControl: setNumber.control,
    showVisible,
    read: () => {
      const number = setNumber.read();
      return {
        setNumber: number,
        // Sin set elegido no hay filas que leer: queda lo que había.
        previousSets: setNumber.chosen() ? previous.read(number, setNumber.played()) : initial.previousSets,
        score: score.read(),
        timeouts: timeouts.read(),
      };
    },
  };
}

/** Marca los campos que fallan y los une al aviso; quita la marca de los demás. */
export function markFields(fields: ReadonlyMap<string, HTMLElement>, failing: readonly string[], errorId: string): void {
  for (const [key, control] of fields) {
    const fails = failing.includes(key);
    control.ariaInvalid = fails ? 'true' : null;
    if (fails) control.setAttribute('aria-describedby', errorId);
    else control.removeAttribute('aria-describedby');
  }
}
