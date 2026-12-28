// «El partido ya ha empezado» (D2 y D3 de `empezar-partido-ya-comenzado`), en el formulario de partido
// nuevo y en los ajustes: el interruptor y, encendido, desde dónde se anota.
import type { MatchRules, PerTeam, TeamId } from '../domain/project';
import { element } from '../util/element';
import { choice } from './field';
import { checkStart, SET_NUMBER_KEY } from './sets-check';
import { createStartFields, markFields, type StartDraft, type StartFields } from './start-fields';

type TeamNames = PerTeam<{ readonly name: string }>;

export interface StartedMatchOptions {
  readonly teams: TeamNames;
  readonly rules: MatchRules;
  readonly initial: StartDraft;
  /** Encendido de entrada. */
  readonly started: boolean;
  /** Distingue los controles de los de otra pantalla. */
  readonly name: string;
  readonly onToggle?: (started: boolean) => void;
}

export interface StartedMatch {
  /** El interruptor y el bloque de campos, para una lista de filas. */
  readonly rows: readonly [HTMLElement, HTMLElement];
  readonly started: boolean;
  /** Los equipos se llaman de otra forma: cambia las etiquetas y conserva lo escrito. */
  setTeams(teams: TeamNames): void;
  /** Cambia el formato: conserva lo escrito y avisa si el set elegido ya no existe. */
  setRules(rules: MatchRules): void;
  read(): StartDraft;
  /** Si lo escrito se puede dar con esas reglas; si no, dice por qué, marca los campos y enfoca el primero. */
  check(rules: MatchRules, serving: TeamId): boolean;
  /** Muestra un aviso y marca los campos que fallan. */
  showProblems(messages: readonly string[], failing?: readonly string[]): void;
}

export function createStartedMatch(options: StartedMatchOptions): StartedMatch {
  const { name, onToggle } = options;
  let { teams, rules } = options;
  const toggle = element('input', { type: 'checkbox', name: `${name}-started`, checked: options.started });
  const body = element('div', { className: 'started-match' });
  const error = element('p', { id: `${name}-start-error`, className: 'error', role: 'alert' });
  let start: StartFields;

  const showProblems = (messages: readonly string[], failing: readonly string[] = []) => {
    error.replaceChildren(...messages.map((message) => element('span', {}, message)));
    const controls = new Map<string, HTMLElement>(start.fields);
    if (start.setControl) controls.set(SET_NUMBER_KEY, start.setControl);
    markFields(controls, failing, error.id);
  };

  const build = (initial: StartDraft) => {
    start = createStartFields({
      teams,
      rules,
      initial,
      labels: { setNumber: 'Set en juego', score: 'Puntos', timeouts: 'Tiempos muertos ya pedidos' },
      names: { setNumber: `${name}-set`, previous: `${name}-previous` },
    });
    // Es quien lleva el aviso cuando el set no existe en el formato.
    start.setControl?.setAttribute('role', 'radiogroup');
    body.replaceChildren(...start.nodes, error);
    showProblems([]);
  };
  build(options.initial);

  const showBody = () => {
    body.hidden = !toggle.checked;
  };
  showBody();
  toggle.addEventListener('change', () => {
    showBody();
    showProblems([]);
    onToggle?.(toggle.checked);
  });
  body.addEventListener('input', () => {
    start.showVisible();
    // Lo que se avisó ya no es lo escrito; se vuelve a comprobar al enviar (D2).
    showProblems([]);
  });
  // Los puntos salen a 0: al entrar en el campo se escribe encima.
  body.addEventListener('focusin', ({ target }) => {
    if (target instanceof HTMLInputElement && target.type === 'number') target.select();
  });

  return {
    rows: [choice(toggle, 'El partido ya ha empezado'), body],
    get started() {
      return toggle.checked;
    },
    setTeams: (next) => {
      if (next.A.name === teams.A.name && next.B.name === teams.B.name) return;
      teams = next;
      build(start.read());
    },
    setRules: (next) => {
      if (next.bestOf === rules.bestOf) return;
      rules = next;
      const written = start.read();
      build(written);
      if (!toggle.checked) return;
      const { messages, fields } = checkStart(rules, { ...written, serving: 'A' });
      if (fields.includes(SET_NUMBER_KEY)) showProblems(messages, fields);
    },
    read: () => start.read(),
    check: (current, serving) => {
      const { messages, fields } = checkStart(current, { ...start.read(), serving });
      showProblems(messages, fields);
      if (messages.length === 0) return true;
      focusFirstInvalid(body);
      return false;
    },
    showProblems,
  };
}

/** Lleva el foco al primer campo marcado; en un grupo de opciones, a la elegida o a la primera. */
export function focusFirstInvalid(root: HTMLElement): void {
  const failing = root.querySelector<HTMLElement>('[aria-invalid="true"]');
  const control =
    failing instanceof HTMLFieldSetElement ? failing.querySelector<HTMLElement>('input:checked, input') : failing;
  control?.focus();
}
