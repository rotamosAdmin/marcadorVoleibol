import { element } from '../util/element';
import { choice, numberInput, readNumber, row } from '../components/field';
import { currentState, playAllSetsProblem } from '../domain/match-state';
import { isFriendly, MAX_TIMEOUTS } from '../domain/volleyball-rules';
import type { ProjectStore } from '../services/project-store';
import {
  changeFields,
  fieldsFromRules,
  isOfficialRules,
  markOfficial,
  type FormatChange,
  type FormatField,
  type FormatFields,
} from './format-rules';
import { officialRulesText } from '../components/sets-check';

const ERROR_ID = 'match-rules-error';

/**
 * Filas del recuadro «Formato» bajo el selector: «Según reglas oficiales» y, desmarcado, las otras
 * reglas (D1). Cada cambio válido se guarda al momento; el aviso va al pie (`error`).
 * `refresh` las pone al día tras cambiar el formato.
 */
export function createFormatRules(store: ProjectStore) {
  const project = () => store.state.project!;

  const official = element('input', { type: 'checkbox' });
  const text = element('p', { className: 'ios-row muted' });
  const allSets = element('input', { type: 'checkbox' });
  const inputs: Record<FormatField, HTMLInputElement> = {
    normalPoints: numberInput(undefined, 1),
    lastPoints: numberInput(undefined, 1),
    minLead: numberInput(undefined, 1),
    maxTimeouts: numberInput(undefined, 0, MAX_TIMEOUTS),
  };
  const allSetsRow = choice(allSets, 'Jugar todos los sets');
  const lastRow = row('Puntos último set', inputs.lastPoints, 'short');
  const customRows = [
    allSetsRow,
    row('Puntos set normal', inputs.normalPoints, 'short'),
    lastRow,
    row('Diferencia puntos para ganar set', inputs.minLead, 'short'),
    row('Número tiempos muertos', inputs.maxTimeouts, 'short'),
  ];
  const error = element('p', { id: ERROR_ID, className: 'error', role: 'alert' });

  const showProblems = (messages: string[], failing: readonly FormatField[] = []) => {
    // Lo escrito que no vale lleva delante que no se guarda; un cambio rechazado, solo su motivo.
    error.replaceChildren(
      ...(failing.length > 0 ? [element('span', {}, 'Los cambios no se guardan hasta corregir esto:')] : []),
      ...messages.map((message) => element('span', {}, message)),
    );
    for (const [key, input] of Object.entries(inputs) as [FormatField, HTMLInputElement][]) {
      const fails = failing.includes(key);
      input.ariaInvalid = fails ? 'true' : null;
      if (fails) input.setAttribute('aria-describedby', ERROR_ID);
      else input.removeAttribute('aria-describedby');
    }
  };

  const showFields = (fields: FormatFields) => {
    for (const key of Object.keys(inputs) as FormatField[]) inputs[key].value = String(fields[key]);
    allSets.checked = fields.playAllSets;
  };

  const showVisible = () => {
    const friendly = isFriendly(project().rules.bestOf);
    text.hidden = !official.checked;
    customRows.forEach((node) => (node.hidden = official.checked));
    allSetsRow.hidden ||= friendly;
    lastRow.hidden ||= friendly;
  };

  /** Guarda las reglas o muestra por qué no. */
  const apply = (change: FormatChange): boolean => {
    if ('messages' in change) {
      showProblems(change.messages, change.fields);
      return false;
    }
    showProblems([]);
    store.update((current) => ({ ...current, rules: change.rules }));
    return true;
  };

  const read = (): FormatFields => ({
    normalPoints: readNumber(inputs.normalPoints),
    lastPoints: readNumber(inputs.lastPoints),
    minLead: readNumber(inputs.minLead),
    maxTimeouts: readNumber(inputs.maxTimeouts),
    playAllSets: allSets.checked,
  });

  official.addEventListener('input', () => {
    const { rules } = project();
    if (!official.checked) {
      // Desmarcar no guarda nada: los campos salen con lo guardado (D2).
      showFields(fieldsFromRules(rules));
      showProblems([]);
      showVisible();
      return;
    }
    if (!apply(markOfficial(project()))) {
      official.checked = false;
      return;
    }
    showFields(fieldsFromRules(project().rules));
    showVisible();
  });

  allSets.addEventListener('input', () => {
    const problem = playAllSetsProblem(currentState(project()), project().rules, allSets.checked);
    if (problem) {
      allSets.checked = !allSets.checked;
      showProblems([problem]);
      return;
    }
    onFieldInput();
  });

  const onFieldInput = () => apply(changeFields(project(), read()));
  Object.values(inputs).forEach((input) => input.addEventListener('input', onFieldInput));

  const refresh = () => {
    const { rules } = project();
    official.checked = isOfficialRules(rules);
    text.textContent = officialRulesText(rules.bestOf);
    showFields(fieldsFromRules(rules));
    showProblems([]);
    showVisible();
  };
  refresh();

  return {
    rows: [choice(official, 'Según reglas oficiales'), text, ...customRows],
    error,
    refresh,
  };
}
