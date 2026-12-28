// Diálogos de la pantalla de anotar (D8): renombrar un equipo y los ajustes del partido.
import {
  canChangeBestOf,
  closedSets,
  hasScoring,
  liveLog,
  livePlayAllSetsProblem,
  DEFAULT_PAUSES,
  DEFAULT_TEAM_NAMES,
  matchPauses,
  matchStart,
  PAUSE_LIMITS,
  pausesProblem,
  rulesForBestOf,
  rulesOvershoot,
  startAndRulesProblem,
  withInitialState,
  type LiveMatch,
  type LiveSettings,
  type OvershootChoice,
} from '../domain/live-match';
import { rotationTeam } from '../domain/live-rotation';
import { withPlayAllSets } from '../domain/create-project';
import type { BestOf, InitialState, MatchRules, PerTeam, SetRules, TeamId } from '../domain/project';
import { isFriendly, MAX_TIMEOUTS, parseBestOf, validateSetRules } from '../domain/volleyball-rules';
import type { LiveOptions, RotationView } from '../storage/live-options';
import { choiceDialog } from './choice-dialog';
import { colorButton } from './color-picker';
import { element } from '../util/element';
import { choice, listGroup, numberInput, readNumber, segmented, segmentedRow } from './field';
import { createPreviousSetsFields } from './previous-sets-fields';
import { checkStart } from './sets-check';
import { markFields } from './start-fields';
import { createStartedMatch, focusFirstInvalid } from './started-match';

const SIDES: PerTeam<string> = { A: 'local', B: 'visitante' };

/**
 * Hoja con un formulario: «Cancelar» (o Escape, o salir de la pantalla) no devuelve nada y
 * «Guardar», lo que dé `save`; si `save` devuelve `null`, la hoja sigue abierta.
 */
function sheet<T>(
  className: string,
  signal: AbortSignal,
  content: HTMLElement[],
  save: () => Promise<T | null>,
): Promise<T | null> {
  const cancel = element('button', { type: 'button', className: 'button button--tinted' }, 'Cancelar');
  // El único botón de envío: Intro en un campo guarda, no cancela.
  const submit = element('button', { type: 'submit', className: 'button button--filled' }, 'Guardar');
  const form = element(
    'form',
    { className: 'form', noValidate: true },
    ...content,
    element('div', { className: 'actions' }, cancel, submit),
  );
  const dialog = element('dialog', { className }, form);
  document.body.append(dialog);

  return new Promise((resolve) => {
    let result: T | null = null;
    const close = () => dialog.close();
    cancel.addEventListener('click', close);
    signal.addEventListener('abort', close);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void save().then((saved) => {
        if (saved === null) return;
        result = saved;
        close();
      });
    });
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      dialog.remove();
      resolve(result);
    });
    dialog.showModal();
  });
}

/** El nombre nuevo de un equipo, ya escrito y seleccionado el actual; `null` si se cancela. */
export function renameDialog(current: string, team: TeamId, signal: AbortSignal): Promise<string | null> {
  const title = `Nombre del equipo ${SIDES[team]}`;
  const name = element('input', {
    value: current,
    placeholder: DEFAULT_TEAM_NAMES[team],
    ariaLabel: title,
    autocomplete: 'off',
    autofocus: true,
  });
  const result = sheet('live-rename', signal, [element('h2', {}, title), name], () => Promise.resolve(name.value));
  name.select();
  return result;
}

export interface SettingsResult {
  readonly settings: LiveSettings;
  /** Solo importa si las reglas nuevas ya están superadas en el set en curso. */
  readonly overshoot: OvershootChoice;
  /** Lo que es del dispositivo y no del partido. */
  readonly options: LiveOptions;
  /** De qué equipo se lleva la rotación; `null` si de ninguno. */
  readonly rotation: TeamId | null;
}

/** «Punto de partida», plegado (D3 de `empezar-partido-ya-comenzado`). */
interface StartGroup {
  readonly node: HTMLDetailsElement;
  setRules(rules: MatchRules): void;
  setTeams(teams: PerTeam<{ readonly name: string }>): void;
  /** Lo escrito, si se puede guardar con esas reglas; si no, abre el grupo, dice por qué y da `null`. */
  read(rules: MatchRules): InitialState | null;
}

const startFold = (...content: HTMLElement[]) =>
  element(
    'details',
    { className: 'ios-group live-settings__fold live-settings__start' },
    element('summary', { className: 'ios-group__title' }, 'Punto de partida'),
    element('div', { className: 'ios-list' }, ...content),
  );

/** Sin nada anotado: el mismo interruptor y los mismos campos que en el formulario. */
function wholeStart(match: LiveMatch): StartGroup {
  const initial = liveLog(match).initialState;
  const serving = segmented<TeamId>(
    'Saca ahora',
    'live-start-serve',
    [
      ['A', 'El local'],
      ['B', 'El visitante'],
    ],
    initial.serving,
  );
  const serveRow = segmentedRow('Saca ahora', serving);
  const showServe = (on: boolean) => {
    serveRow.hidden = !on;
  };
  const started = createStartedMatch({
    teams: match.teams,
    rules: match.rules,
    initial,
    started: match.initialState !== undefined,
    name: 'live-start',
    onToggle: showServe,
  });
  showServe(started.started);
  const node = startFold(...started.rows, serveRow);
  return {
    node,
    setRules: started.setRules,
    setTeams: started.setTeams,
    read: (rules) => {
      if (!started.started) return matchStart(match.firstServe);
      // Abierto antes de comprobar: plegado, el campo no recibe el foco.
      const wasOpen = node.open;
      node.open = true;
      if (!started.check(rules, serving.value)) return null;
      node.open = wasOpen;
      return { ...started.read(), serving: serving.value };
    },
  };
}

/** Con algo anotado, solo los sets anteriores. */
function previousSetsStart(match: LiveMatch, initial: InitialState): StartGroup {
  const played = initial.setNumber - 1;
  const error = element('p', { id: 'live-start-error', className: 'error', role: 'alert' });
  const body = element('div', { className: 'started-match' });
  let fields = new Map<string, HTMLInputElement>();
  let previousSets = initial.previousSets;
  let previous: ReturnType<typeof createPreviousSetsFields>;
  const build = (teams: PerTeam<{ readonly name: string }>) => {
    fields = new Map();
    previous = createPreviousSetsFields(teams, previousSets, fields, 'live-start-previous');
    previous.show(played);
    error.replaceChildren();
    body.replaceChildren(
      element('div', { className: 'ios-list__heading' }, 'Sets anteriores'),
      ...previous.nodes,
      error,
    );
  };
  build(match.teams);
  body.addEventListener('input', () => {
    previous.show(played);
    error.replaceChildren();
    markFields(fields, [], error.id);
  });
  const node = startFold(body);
  return {
    node,
    setRules: () => undefined,
    setTeams: (teams) => {
      previousSets = previous.read(initial.setNumber, played);
      build(teams);
    },
    read: (rules) => {
      const written = { ...initial, previousSets: previous.read(initial.setNumber, played) };
      const { messages, fields: failing } = checkStart(rules, written);
      const problem = messages.length === 0 ? startAndRulesProblem(match, written, rules) : null;
      const reasons = problem ? [problem] : messages;
      error.replaceChildren(...reasons.map((reason) => element('span', {}, reason)));
      markFields(fields, failing, error.id);
      if (reasons.length === 0) return written;
      node.open = true;
      focusFirstInvalid(body);
      error.scrollIntoView?.({ block: 'nearest' });
      return null;
    },
  };
}

/** Por qué esas reglas no admiten el set, el tanteo o los tiempos muertos de partida, que ya no se corrigen. */
function fixedStartProblem({ initialState }: LiveMatch, rules: MatchRules): string | null {
  if (!initialState) return null;
  const { messages, fields } = checkStart(rules, initialState);
  const fixed = fields.some((key) => !key.startsWith('results.') && !key.startsWith('won.'));
  return fixed ? (messages.at(-1) ?? null) : null;
}

/** Ajustes del partido: equipos, formato, reglas de cada set y lo que se muestra. `null` si se cancela. */
export function settingsDialog(
  match: LiveMatch,
  options: LiveOptions,
  signal: AbortSignal,
): Promise<SettingsResult | null> {
  const scored = hasScoring(match);
  // Sin nada anotado, el punto de partida se corrige aquí mismo: no limita los formatos.
  const base = scored ? match : withInitialState(match, matchStart(match.firstServe));
  const start = !scored
    ? wholeStart(match)
    : match.initialState && match.initialState.setNumber > 1
      ? previousSetsStart(match, match.initialState)
      : null;

  const teamFields = (team: TeamId) => {
    const side = SIDES[team];
    const name = element('input', {
      value: match.teams[team].name,
      placeholder: DEFAULT_TEAM_NAMES[team],
      ariaLabel: `Nombre del equipo ${side}`,
      autocomplete: 'off',
    });
    const color = colorButton(match.teams[team].color, `Color del ${side}`, signal);
    const read = () => ({ name: name.value, color: color.value() });
    return { node: element('div', { className: 'ios-row live-settings__team' }, name, color.button), read };
  };
  const teams = { A: teamFields('A'), B: teamFields('B') };
  const names = () => {
    const named = (team: TeamId) => ({ name: teams[team].read().name.trim() || DEFAULT_TEAM_NAMES[team] });
    return { A: named('A'), B: named('B') };
  };
  for (const team of ['A', 'B'] as const) {
    teams[team].node.querySelector('input')!.addEventListener('input', () => start?.setTeams(names()));
  }

  /** Los sets ya cerrados se ven, pero no se cambian. */
  const closed = closedSets(match);
  const setList = element('div', { className: 'ios-list live-settings__sets' });
  let inputs: { targetPoints: HTMLInputElement; minLead: HTMLInputElement; maxTimeouts: HTMLInputElement }[] = [];

  const showSets = (rules: MatchRules) => {
    const friendly = isFriendly(rules.bestOf);
    inputs = rules.sets.map((set) => ({
      targetPoints: numberInput(set.targetPoints, 1),
      minLead: numberInput(set.minLead, 1),
      maxTimeouts: numberInput(set.maxTimeouts, 0, MAX_TIMEOUTS),
    }));
    // La cabecera es solo visual: cada campo lleva su nombre completo.
    const head = element(
      'div',
      { className: 'ios-row live-settings__set live-settings__head', ariaHidden: 'true' },
      ...['', 'Puntos', 'Diferencia', 'T. muertos'].map((text) => element('span', {}, text)),
    );
    setList.replaceChildren(
      head,
      ...inputs.map((set, index) => {
        // En un amistoso, una sola regla vale para todos los sets, también para el que sigue.
        const label = friendly ? 'Todos los sets' : `Set ${index + 1}`;
        set.targetPoints.ariaLabel = `${label}: puntos`;
        set.minLead.ariaLabel = `${label}: diferencia`;
        set.maxTimeouts.ariaLabel = `${label}: tiempos muertos`;
        const fields = [set.targetPoints, set.minLead, set.maxTimeouts];
        for (const input of fields) input.disabled = !friendly && index < closed;
        return element(
          'div',
          { className: 'ios-row live-settings__set' },
          element('span', {}, label),
          ...fields,
        );
      }),
    );
  };

  const readSets = (): SetRules[] =>
    inputs.map((set) => ({
      targetPoints: readNumber(set.targetPoints),
      minLead: readNumber(set.minLead),
      maxTimeouts: readNumber(set.maxTimeouts),
    }));

  const bestOf = segmented(
    'Se juega',
    'live-best-of',
    [
      ['3', 'Al mejor de 3'],
      ['5', 'Al mejor de 5'],
      ['friendly', 'Amistoso'],
    ],
    String(match.rules.bestOf),
  );
  // «Jugar todos los sets»: solo en 3 y 5 (T4). Se puede cambiar mientras el partido lo permita (T3).
  const allSets = element('input', { type: 'checkbox', checked: match.rules.playAllSets === true });
  const allSetsRow = choice(allSets, 'Jugar todos los sets');
  const allSetsError = element('p', { className: 'error', role: 'alert' });

  // Un formato con el que el partido ya estaría decidido no se ofrece.
  const refreshFormats = () => {
    for (const input of bestOf.node.querySelectorAll('input')) {
      input.disabled = !canChangeBestOf(base, parseBestOf(input.value), allSets.checked);
    }
  };
  refreshFormats();

  // Lo escrito en cada formato, para no perderlo al ir y volver.
  const drafts = new Map<BestOf, MatchRules>();
  let format = match.rules.bestOf;
  const readRules = (): MatchRules => withPlayAllSets({ bestOf: format, sets: readSets() }, allSets.checked);
  const showAllSets = () => {
    allSetsRow.hidden = isFriendly(format);
    if (allSetsRow.hidden) {
      allSets.checked = false;
      allSetsError.textContent = '';
    }
  };
  showSets(match.rules);
  showAllSets();
  allSets.addEventListener('input', () => {
    const problem = livePlayAllSetsProblem(base, format, allSets.checked);
    if (problem) allSets.checked = !allSets.checked;
    allSetsError.textContent = problem ?? '';
    allSets.ariaInvalid = problem ? 'true' : null;
    refreshFormats();
  });
  bestOf.node.addEventListener('change', () => {
    const written = readRules();
    drafts.set(format, written);
    format = parseBestOf(bestOf.value);
    showAllSets();
    showSets(drafts.get(format) ?? rulesForBestOf(match, written, format));
    refreshFormats();
    start?.setRules(readRules());
  });

  // «Pausas», plegado: lo habitual es no tocarlo (P4). El modelo guarda milisegundos.
  const pausesNow = matchPauses(match);
  const timeoutInput = numberInput(
    pausesNow.timeoutMs / 1000,
    PAUSE_LIMITS.timeoutMs.min / 1000,
    PAUSE_LIMITS.timeoutMs.max / 1000,
  );
  const setBreakInput = numberInput(
    Math.round(pausesNow.setBreakMs / 60_000),
    PAUSE_LIMITS.setBreakMs.min / 60_000,
    PAUSE_LIMITS.setBreakMs.max / 60_000,
  );
  timeoutInput.ariaLabel = 'Tiempo muerto, en segundos';
  setBreakInput.ariaLabel = 'Descanso entre sets, en minutos';
  const pauseRow = (label: string, input: HTMLInputElement, unit: string) =>
    element(
      'label',
      { className: 'ios-row ios-row--field ios-row--short' },
      element('span', { className: 'ios-row__label' }, label),
      input,
      element('span', { className: 'live-settings__unit', ariaHidden: 'true' }, unit),
    );
  const pauses = element(
    'details',
    { className: 'ios-group live-settings__fold' },
    element('summary', { className: 'ios-group__title' }, 'Pausas'),
    element(
      'div',
      { className: 'ios-list' },
      pauseRow('Tiempo muerto', timeoutInput, 's'),
      pauseRow('Descanso', setBreakInput, 'min'),
    ),
  );
  /** Segundos y minutos enteros; lo que no lo es (vacío, 3,5) sale como `NaN` y no pasa la validación. */
  const wholeNumber = (input: HTMLInputElement) => {
    const value = readNumber(input);
    return Number.isInteger(value) ? value : NaN;
  };
  // «Sets», plegado también: con los cinco sets, «Pausas» quedaba muy abajo.
  const setsFold = element(
    'details',
    { className: 'ios-group live-settings__fold' },
    element('summary', { className: 'ios-group__title' }, 'Sets'),
    setList,
  );
  const readPauses = () => ({
    timeoutMs: wholeNumber(timeoutInput) * 1000,
    setBreakMs: wholeNumber(setBreakInput) * 60_000,
  });

  const serviceError = element('input', { type: 'checkbox', checked: options.serviceError });

  // Rotación (D4): si se lleva y de quién es del partido; cómo se ve, del dispositivo.
  const team = rotationTeam(match);
  const rotationView = segmented<RotationView | 'none'>(
    'Rotación',
    'live-rotation-view',
    [
      ['none', 'No'],
      ['button', 'Con botón'],
      ['always', 'Siempre visible'],
    ],
    team ? options.rotationView : 'none',
  );
  const rotationSide = segmented<TeamId>(
    'Equipo de la rotación',
    'live-rotation-team',
    [
      ['A', 'Local'],
      ['B', 'Visitante'],
    ],
    team ?? options.rotationTeam ?? 'A',
  );
  const showSide = () => {
    rotationSide.node.hidden = rotationView.value === 'none';
  };
  rotationView.node.addEventListener('change', showSide);
  showSide();
  const readRotation = (): Pick<SettingsResult, 'options' | 'rotation'> => {
    const view = rotationView.value;
    const rotation = view === 'none' ? null : rotationSide.value;
    return {
      rotation,
      options: {
        serviceError: serviceError.checked,
        rotationView: view === 'none' ? options.rotationView : view,
        // Solo si se cambia aquí: guardar otro ajuste de un partido sin rotación no la quita del siguiente.
        rotationTeam: rotation === team ? options.rotationTeam : rotation,
      },
    };
  };

  const problem = element('p', { className: 'error', role: 'alert' });

  const save = async (): Promise<SettingsResult | null> => {
    const rules = readRules();
    const reasons = rules.sets.flatMap((set, index) =>
      validateSetRules(set).map((reason) => `${isFriendly(format) ? 'Todos los sets' : `Set ${index + 1}`}: ${reason}`),
    );
    // En un partido ya comenzado, las reglas tienen que admitir su punto de partida. Lo que aquí no se
    // puede corregir (con algo anotado, el tanteo) se dice como un problema de las reglas.
    const startProblem = reasons.length === 0 && scored ? fixedStartProblem(match, rules) : null;
    if (startProblem) reasons.push(startProblem);
    // Cerrado, el campo con el error no se vería.
    if (reasons.length > 0) setsFold.open = true;
    // Cada campo se marca por separado; el aviso es el del primero que no vale.
    const pausesValue = readPauses();
    const valid = DEFAULT_PAUSES;
    const timeoutWrong = pausesProblem({ ...valid, timeoutMs: pausesValue.timeoutMs }) !== null;
    const setBreakWrong = pausesProblem({ ...valid, setBreakMs: pausesValue.setBreakMs }) !== null;
    timeoutInput.ariaInvalid = timeoutWrong ? 'true' : null;
    setBreakInput.ariaInvalid = setBreakWrong ? 'true' : null;
    const pausesError = pausesProblem(pausesValue);
    if (pausesError) {
      reasons.push(pausesError);
      pauses.open = true;
    }
    problem.textContent = reasons[0] ?? '';
    if (reasons.length > 0) return null;

    const initialState = start?.read(rules);
    // El aviso va en el grupo, junto al campo que falla.
    if (initialState === null) return null;

    let overshoot: OvershootChoice = 'correct';
    const exceeded =
      rulesOvershoot(match, rules) ??
      (initialState ? rulesOvershoot(withInitialState(match, initialState, rules), rules) : null);
    if (exceeded) {
      const { played, atRules } = exceeded;
      const answer = await choiceDialog(`Con estas reglas, el set se habría ganado ${atRules.A}-${atRules.B}.`, [
        { value: 'keep', label: `Mantener ${played.A}-${played.B}` },
        { value: 'correct', label: `Corregir a ${atRules.A}-${atRules.B}` },
      ]);
      if (answer === 'cancel') return null;
      overshoot = answer;
    }
    return {
      settings: { teams: { A: teams.A.read(), B: teams.B.read() }, rules, pauses: pausesValue, ...(initialState && { initialState }) },
      overshoot,
      ...readRotation(),
    };
  };

  return sheet(
    'live-settings',
    signal,
    [
      // El foco empieza en el título: ni abre el teclado del móvil ni desplaza la hoja.
      element('h2', { tabIndex: -1, autofocus: true }, 'Ajustes del partido'),
      listGroup('Equipos', teams.A.node, teams.B.node),
      // Solo el selector, sin tarjeta ni título de fila: lleva su nombre para los lectores de pantalla.
      element(
        'fieldset',
        { className: 'ios-group' },
        element('legend', { className: 'ios-group__title' }, 'Partido'),
        bestOf.node,
        element(
          'div',
          { className: 'ios-list live-settings__all' },
          allSetsRow,
          allSetsError,
          choice(serviceError, 'Fallo de saque'),
        ),
      ),
      element(
        'fieldset',
        { className: 'ios-group live-settings__rotation' },
        element('legend', { className: 'ios-group__title' }, 'Rotación'),
        rotationView.node,
        rotationSide.node,
      ),
      ...(start ? [start.node] : []),
      setsFold,
      pauses,
      problem,
    ],
    save,
  );
}
