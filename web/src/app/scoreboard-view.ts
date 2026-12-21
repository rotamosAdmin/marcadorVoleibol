import { choiceDialog } from '../components/choice-dialog';
import { confirmDialog } from '../components/confirm-dialog';
import { element } from '../components/element';
import { choice, field, group, numberInput, radio, readNumber } from '../components/field';
import { barChartIcon, redoIcon, undoIcon } from '../components/icons';
import { isTyping, keepFocusOnClick } from '../components/keyboard';
import { createPlayerPanel } from '../components/player-panel';
import { createShortcutSettings } from '../components/shortcut-settings';
import { appendEvent, clearEvents, createEvent, type NewEvent } from '../domain/event-list';
import { currentState, type MatchState } from '../domain/match-state';
import type { Project, Score, TeamId } from '../domain/project';
import { statsOptions } from '../domain/project-stats';
import { scoreboardState } from '../domain/scoreboard-svg';
import { findAction, type ShortcutAction } from '../domain/shortcuts';
import { winnerLine } from '../domain/winner-line';
import {
  canCloseSet,
  hasTimeoutsLeft,
  isFriendly,
  isValidScore,
  proposeSet,
  validateSetStart,
  type SetStart,
} from '../domain/volleyball-rules';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';
import { createInitialStateForm } from './initial-state-form';
import { createPreviousSetsCorrection } from './previous-sets-correction';
import { askForStats } from './project-stats-choice';
import {
  beforeFirstSet,
  headStartMismatch,
  headStartOf,
  initialStateAfterStart,
  startOptions,
  startsAtBeginning,
} from './set-start-text';

const TEAMS: readonly TeamId[] = ['A', 'B'];

type WithoutTime<E> = E extends NewEvent ? Omit<E, 'videoTimeMs'> : never;

/** Panel de control: registra lo que ocurre en el partido, con ratón o con teclado. */
export function createScoreboardView(
  store: ProjectStore,
  signal: AbortSignal,
  context: AppContext,
): HTMLElement {
  const { id: projectId, teams } = store.state.project!;
  const { player } = context;
  // Lo que flota sobre el vídeo ampliado: lo básico para anotar sin salir de él.
  const floating = element('div', { className: 'player-float' });
  // Antes que nada: abre en el reproductor el vídeo de este proyecto.
  const playerPanel =
    player &&
    createPlayerPanel(store, signal, player, {
      // Debajo del vídeo tienen que caber los botones de punto y de tiempo muerto.
      reserve: () => teamsRow.getBoundingClientRect().bottom - desk.getBoundingClientRect().top,
      floating,
    });
  let shortcuts = context.shortcuts.load();

  // --- Registro ---

  const problem = element('p', { className: 'error', role: 'alert' });
  // Su copia en la barra flotante, que tapa la consola.
  const floatingProblem = element('p', { className: 'error', role: 'alert' });
  const report = (text: string) => {
    problem.textContent = text;
    floatingProblem.textContent = text;
  };

  /** Un campo con el foco se quedaría las teclas de los atajos. */
  const releaseFocus = () => {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  };

  /** El momento del vídeo; sin vídeo abierto queda pendiente y se completa después. */
  const videoTime = () => player?.timeMs ?? null;

  /** Registra los eventos de una vez: «Deshacer» los quita juntos. */
  const append = (videoTimeMs: number | null, ...events: WithoutTime<NewEvent>[]): void => {
    report('');
    store.updateEvents((project) =>
      events.reduce((log, event) => {
        const timed = { ...event, videoTimeMs } as NewEvent;
        return { ...log, events: appendEvent(log, createEvent(timed)) };
      }, project).events,
    );
    releaseFocus();
  };

  const record = (event: WithoutTime<NewEvent>) => append(videoTime(), event);

  const state = (): MatchState => currentState(store.state.project!);

  const needsSetInPlay = (action: (current: MatchState) => void) => () => {
    const current = state();
    if (current.inPlay) action(current);
    else report(`No hay ningún set en juego. ${howToContinue(current)}`);
  };

  /** Sin set en juego, el primer punto empieza el que toca y cuenta. */
  const addPoint = (team: TeamId) => () => {
    const current = state();
    if (current.inPlay) record({ type: 'point', team, payload: {} });
    else if (proposal) void startSet(proposal, team);
    else report(howToContinue(current));
  };

  const askTimeout = (team: TeamId) =>
    needsSetInPlay(({ set }) => {
      if (hasTimeoutsLeft(set!, team)) record({ type: 'timeout', team, payload: {} });
      else report(`A ${teams[team].name} no le quedan tiempos muertos en este set.`);
    });

  const changeServe = needsSetInPlay(({ set }) =>
    record({ type: 'serve_change', team: set!.serving === 'A' ? 'B' : 'A', payload: {} }),
  );

  const moveInHistory = (move: () => void) => () => {
    report('');
    move();
    releaseFocus();
  };

  // --- Empezar de nuevo ---

  const eventCount = () => store.state.project!.events.length;

  /** Vacía la cronología; se puede deshacer. */
  const confirmStartOver = async () => {
    const message =
      `Se borrarán ${countEvents(eventCount())} de la cronología. ` +
      'Equipos, formato, diseños, portada y vídeo se conservan. «Deshacer» devuelve los eventos.';
    if (!(await confirmDialog(message, 'Empezar de nuevo'))) return;
    report('');
    store.updateEvents(clearEvents);
  };

  const startOverButton = button('Empezar de nuevo', () => void confirmStartOver(), 'button--destructive');

  // --- Estadísticas ---

  const statsButton = button('', () => void askForStats(store.state.project!, store, signal));
  statsButton.append(barChartIcon(), 'Estadísticas');

  // --- Final de set y del partido ---

  /**
   * Cierra el set. En un amistoso, con empate avisa de que queda sin ganador y, cerrado, pregunta si
   * el partido ha terminado; esa respuesta lleva el mismo momento del vídeo que el final del set.
   */
  const endSet = async () => {
    const videoTimeMs = videoTime();
    const { set } = state();
    const { bestOf } = store.state.project!.rules;
    if (!isFriendly(bestOf)) {
      append(videoTimeMs, { type: 'set_end', payload: {} });
      return;
    }
    if (set && set.score.A === set.score.B) {
      if (!(await confirmDialog('Se cerrará en empate, sin ganador.', 'Finalizar set'))) return;
    }
    append(videoTimeMs, { type: 'set_end', payload: {} });
    const answer = await choiceDialog(
      '¿Partido terminado?',
      [{ value: 'yes', label: 'Sí', className: 'button--filled' }],
      { cancelLabel: 'No', signal },
    );
    if (answer === 'yes') append(videoTimeMs, { type: 'match_end', payload: {} });
  };

  /** Termina un amistoso desde el descanso, tras confirmarlo. */
  const endMatch = async () => {
    const videoTimeMs = videoTime();
    const { setsWon } = state();
    const message = `El partido terminará con ${setsWon.A}-${setsWon.B} en sets. «Deshacer» lo recupera.`;
    if (!(await confirmDialog(message, 'Terminar partido'))) return;
    append(videoTimeMs, { type: 'match_end', payload: {} });
  };

  // --- Marcador ---

  const panels = { A: teamPanel('A'), B: teamPanel('B') };
  const heading = element('h3', { className: 'console__heading' });
  // Con todos los sets: quién gana el partido y cuántos sets quedan (T4).
  const winnerNote = element('p', { className: 'console__winner', role: 'status' });
  const notice = element('p', { className: 'notice', role: 'status' });
  const serveButton = button('', changeServe);
  const undoLabel = element('span');
  const undoButton = button('', moveInHistory(() => store.undo()));
  undoButton.append(undoIcon(), undoLabel);
  const redoLabel = element('span');
  const redoButton = button('', moveInHistory(() => store.redo()));
  redoButton.append(redoIcon(), redoLabel);
  const endSetButton = button('Finalizar set', () => void endSet(), 'button--filled');
  const endMatchButton = button('Terminar partido', () => void endMatch(), 'button--filled');

  // Los mismos, en la barra flotante del vídeo ampliado.
  const floatPoints = { A: floatPoint('A'), B: floatPoint('B') };
  const floatTimeouts = { A: floatTimeout('A'), B: floatTimeout('B') };
  const floatUndoLabel = element('span');
  const floatUndo = button('', moveInHistory(() => store.undo()));
  floatUndo.append(undoIcon(), floatUndoLabel);
  const floatServe = button('', changeServe);
  const floatEndSet = button('Finalizar set', () => void endSet(), 'button--filled');
  const floatEndMatch = button('Terminar partido', () => void endMatch(), 'button--filled');
  floating.append(
    element(
      'div',
      { className: 'player-float__row' },
      floatPoints.A,
      floatTimeouts.A,
      floatUndo,
      floatServe,
      floatEndSet,
      floatEndMatch,
      floatTimeouts.B,
      floatPoints.B,
    ),
    floatingProblem,
  );

  /** Sin el nombre del equipo a la vista, su color dice de quién es. */
  function floatTimeout(team: TeamId) {
    const timeout = button('', askTimeout(team), 'button--tinted timeout');
    timeout.style.setProperty('--team', teams[team].colors.primary);
    return timeout;
  }

  function floatPoint(team: TeamId) {
    const { colors } = teams[team];
    const point = element('button', { type: 'button', className: 'button point' });
    point.style.background = colors.primary;
    point.style.color = colors.text;
    point.addEventListener('click', addPoint(team));
    return point;
  }

  function teamPanel(team: TeamId) {
    const { name, colors } = teams[team];
    const score = element('p', { className: 'score numeric' });
    const sets = element('p', { className: 'numeric' });
    const serving = element('span', { className: 'pill serving' }, 'Saque');
    const point = element('button', { type: 'button', className: 'point' });
    point.style.background = colors.primary;
    point.style.color = colors.text;
    point.addEventListener('click', addPoint(team));
    const timeouts = element('p', { className: 'numeric' });
    const timeout = button('', askTimeout(team));
    const node = element(
      'section',
      { className: 'console__team', ariaLabel: name },
      element('h4', {}, name, serving),
      score,
      element('div', { className: 'console__meta' }, sets, timeouts),
      point,
      timeout,
    );
    return { node, score, sets, serving, point, timeouts, timeout };
  }

  // --- Corrección ---

  const correction = scoreInputs();
  const correctionError = element('p', { className: 'error', role: 'alert' });
  const correctionDetails = element(
    'details',
    { className: 'card' },
    element('summary', {}, 'Corregir el marcador'),
    form(
      'form',
      () => {
        const score = correction.read();
        const current = state().set?.score;
        if (!isValidScore(score)) {
          correctionError.textContent = 'Los puntos deben ser números enteros mayores o iguales que 0.';
        } else if (score.A === current?.A && score.B === current.B) {
          correctionError.textContent = 'El marcador ya es ese.';
        } else {
          correctionError.textContent = '';
          record({ type: 'score_correction', payload: { score } });
        }
      },
      group('Nuevo marcador del set', ...correction.nodes),
      correctionError,
      element('button', { className: 'button button--tinted' }, 'Corregir'),
    ),
  );

  const previousSetsCorrection = createPreviousSetsCorrection(store);

  // --- Inicio de set ---

  let proposal: SetStart | null = null;
  const serving = { A: radio('set-serving', false), B: radio('set-serving', false) };
  const accumulated = { score: scoreInputs(), timeouts: scoreInputs() };
  const startTitle = element('h3');
  const startError = element('p', { className: 'error', role: 'alert' });

  const headStart = () => headStartOf(proposal);

  /**
   * Empieza el set propuesto, con sus reglas, desde el marcador que se indique; con `scorer`, además
   * suma su primer punto. El primer set del proyecto deja en el estado inicial el marcador con el
   * que empieza.
   */
  const startSet = async (from: Pick<SetStart, 'score' | 'timeouts'>, scorer?: TeamId) => {
    if (!proposal) return;
    // El momento en que se pulsa, aunque haya que preguntar algo antes.
    const videoTimeMs = videoTime();
    const { score, timeouts } = from;
    const payload: SetStart = {
      ...proposal,
      score,
      timeouts,
      serving: serving.A.checked ? 'A' : 'B',
    };
    const reasons = validateSetStart(payload);
    startError.textContent = reasons.join(' ');
    if (reasons.length > 0) return;

    const isFirst = !state().set;
    const expected = headStart();
    if (isFirst && expected && (score.A !== expected.A || score.B !== expected.B)) {
      const message = headStartMismatch(payload.setNumber, score, expected);
      if (!(await confirmDialog(message, `Empezar desde ${score.A}-${score.B}`))) return;
    }
    if (isFirst) {
      store.update((project) => ({
        ...project,
        initialState: initialStateAfterStart(project.initialState, payload),
      }));
    }
    const start = { type: 'set_start', payload } as const;
    const point = scorer && ({ type: 'point', team: scorer, payload: {} } as const);
    append(videoTimeMs, start, ...(point ? [point] : []));
  };

  const zeroButton = button('', () => {
    const zero = { A: 0, B: 0 };
    if (proposal) void startSet(headStart() ? { score: zero, timeouts: zero } : proposal);
  });
  const headStartButton = button('', () => proposal && void startSet(proposal), 'button--filled');
  const accumulatedButton = element('button', { className: 'button button--filled' });
  const accumulatedForm = form(
    '',
    () => void startSet({ score: accumulated.score.read(), timeouts: accumulated.timeouts.read() }),
    group('Marcador inicial', ...accumulated.score.nodes),
    group('Tiempos muertos ya pedidos', ...accumulated.timeouts.nodes),
    accumulatedButton,
  );
  accumulatedForm.id = 'set-accumulated';
  // Antes del primer set, el estado inicial completo sustituye al formulario pequeño (D4).
  const initialForm = createInitialStateForm(store, () => showStartButtons());
  let firstSet = beforeFirstSet(store.state.project!);
  // Desplegado al entrar si el vídeo no empieza al principio del partido.
  let initialOpen = !startsAtBeginning(store.state.project!.initialState);
  const accumulatedToggle = button('', () => showAccumulated(accumulatedToggle.ariaExpanded !== 'true'));
  accumulatedToggle.className = 'button button--tinted edit-start';
  const showAccumulated = (open: boolean) => {
    // Plegado, no puede quedar a medias: vuelve a lo guardado.
    if (firstSet && !open && !initialForm.valid()) initialForm.reset();
    if (firstSet) initialOpen = open;
    accumulatedForm.hidden = firstSet || !open;
    initialForm.node.hidden = !firstSet || !open;
    accumulatedToggle.ariaExpanded = String(open);
    accumulatedToggle.setAttribute('aria-controls', firstSet ? initialForm.node.id : accumulatedForm.id);
    showStartButtons();
  };
  /** Con el estado inicial a medio escribir, empezar el set usaría el guardado, que ya no se ve. */
  const showStartButtons = () => {
    const disabled = firstSet && !initialForm.valid();
    zeroButton.disabled = disabled;
    headStartButton.disabled = disabled;
  };
  // Antes del primer set, «Saca» es la del estado inicial.
  for (const team of TEAMS) {
    serving[team].addEventListener('change', () => {
      if (!firstSet || !serving[team].checked) return;
      store.update((project) => ({ ...project, initialState: { ...project.initialState, serving: team } }));
    });
  }
  // «Modificar» va en la línea del botón destacado, que es lo que modifica.
  const zeroRow = element('div', { className: 'start-row' }, zeroButton);
  const headStartRow = element('div', { className: 'start-row' }, headStartButton);
  const startCard = element(
    'section',
    { className: 'card set-start', ariaLabel: 'Inicio de set' },
    startTitle,
    group('Saca', ...TEAMS.map((team) => choice(serving[team], teams[team].name))),
    zeroRow,
    headStartRow,
    accumulatedForm,
    initialForm.node,
    startError,
  );

  /** Solo al cambiar la propuesta: si no, se perdería lo que se esté escribiendo. */
  const showProposal = (next: SetStart | null) => {
    startCard.hidden = !next;
    const wasFirst = firstSet;
    firstSet = beforeFirstSet(store.state.project!);
    // Al deshacer el inicio del primer set, los campos vuelven a lo guardado.
    if (firstSet) initialForm.sync();
    if (JSON.stringify(next) === JSON.stringify(proposal) && wasFirst === firstSet) return;
    proposal = next;
    startError.textContent = '';
    if (!next) return;
    const { setNumber, score, timeouts } = next;
    const options = startOptions(next, firstSet);
    startTitle.textContent = options.title;
    zeroButton.textContent = options.zero;
    // Destaca el que corresponde a lo indicado.
    zeroButton.className = `button ${options.headStart ? 'button--tinted' : 'button--filled'}`;
    headStartRow.hidden = !options.headStart;
    (options.headStart ? headStartRow : zeroRow).append(accumulatedToggle);
    headStartButton.textContent = options.headStart ?? '';
    accumulatedToggle.textContent = options.toggle;
    accumulatedButton.textContent = `Empezar el set ${setNumber} con este marcador`;
    accumulated.score.write(score);
    accumulated.timeouts.write(timeouts);
    serving[next.serving].checked = true;
    // El estado inicial sigue desplegado mientras se cambia: cada cambio recalcula la propuesta.
    showAccumulated(firstSet && initialOpen);
  };

  // --- Estado del partido ---

  const howToContinue = ({ finished, matchWinner, setWinner, closed }: MatchState): string => {
    if (finished) {
      return matchWinner ? `El partido ha terminado: gana ${teams[matchWinner].name}.` : 'El partido ha terminado en empate.';
    }
    if (setWinner && !closed) {
      return 'El set está ganado: finalízalo, o suma un punto para empezar el siguiente.';
    }
    if (closed && isFriendly(store.state.project!.rules.bestOf)) {
      return 'Empieza el siguiente set o termina el partido.';
    }
    return 'Suma un punto para empezar el set, o empiézalo más abajo.';
  };

  let shown: Project | null = null;
  let shownScore = '';
  const showMatch = () => {
    const { project } = store.state;
    // El almacén también avisa al terminar de guardar.
    if (!project || project.id !== projectId || project === shown) return;
    shown = project;

    const current = state();
    const { set, inPlay, setWinner, setsWon, closed, finished, nextSet } = current;
    const { score, timeouts, maxTimeouts } = scoreboardState(project, current);
    const next = inPlay || finished || !nextSet ? null : proposeSet(project, nextSet);

    // Un amistoso cerrado pasa ya al set siguiente, a 0-0; el resultado del cerrado va en el aviso.
    const between = closed && !finished && next !== null && isFriendly(project.rules.bestOf);
    const shownRules = between ? next : set?.rules;
    const shownPoints = between ? next.score : score;
    const shownTimeouts = between ? next.timeouts : timeouts;
    const shownMax = between ? next.maxTimeouts : maxTimeouts;
    heading.textContent = shownRules
      ? `Set ${between ? next.setNumber : set!.setNumber} · a ${shownRules.targetPoints} puntos, diferencia de ${shownRules.minLead}`
      : 'El partido no ha empezado';
    const winning = winnerLine(setsWon, project.rules, (team) => teams[team].name);
    winnerNote.textContent = winning ?? '';
    winnerNote.hidden = winning === null;
    for (const team of TEAMS) {
      const panel = panels[team];
      panel.score.textContent = String(shownPoints[team]);
      panel.sets.textContent = `Sets: ${setsWon[team]}`;
      panel.serving.style.visibility = inPlay && set?.serving === team ? 'visible' : 'hidden';
      panel.point.disabled = !inPlay && !next;
      const left = Math.max(0, shownMax - shownTimeouts[team]);
      panel.timeouts.textContent = `Tiempos muertos disponibles: ${left}`;
      panel.timeout.disabled = !inPlay || left === 0;
      floatPoints[team].disabled = panel.point.disabled;
      floatTimeouts[team].disabled = panel.timeout.disabled;
    }
    const result = set && between ? ` (${set.score.A}-${set.score.B})` : '';
    const ended = !set
      ? ''
      : setWinner
        ? `Set ${set.setNumber} para ${teams[setWinner].name}${result}. `
        : closed
          ? `Set ${set.setNumber} cerrado en empate${result}. `
          : '';
    notice.textContent = inPlay ? '' : `${ended}${howToContinue(current)}`;

    serveButton.disabled = !inPlay;
    undoButton.disabled = !store.canUndo;
    redoButton.disabled = !store.canRedo;
    // Ganado, o en un amistoso con algún punto: así se corta un set sin llegar al objetivo.
    endSetButton.hidden = !set || closed || !canCloseSet(set.score, set.rules, project.rules.bestOf);
    endMatchButton.hidden = !closed || finished || !isFriendly(project.rules.bestOf);
    floatUndo.disabled = undoButton.disabled;
    floatServe.disabled = serveButton.disabled;
    floatEndSet.hidden = endSetButton.hidden;
    floatEndMatch.hidden = endMatchButton.hidden;
    startOverButton.disabled = project.events.length === 0;
    // Solo con algún punto que cuente en el marcador.
    statsButton.hidden = statsOptions(project).sets.length === 0;

    const scoreText = `${score.A}-${score.B}`;
    if (scoreText !== shownScore) {
      shownScore = scoreText;
      correction.write(score);
      correctionError.textContent = '';
    }
    correctionDetails.hidden = !set || closed;

    showProposal(next);
    previousSetsCorrection.sync();
  };

  const showShortcuts = () => {
    for (const team of TEAMS) {
      const key = shortcuts[`point${team}`];
      setShortcutLabel(panels[team].point, `Punto ${teams[team].name}`, key);
      const timeoutKey = shortcuts[`timeout${team}`];
      setShortcutLabel(panels[team].timeout, `Tiempo muerto ${teams[team].name}`, timeoutKey);
      setShortcutLabel(floatPoints[team], `Punto ${teams[team].name}`, key);
      // Junto al punto de su equipo: el nombre, solo para los lectores de pantalla.
      setShortcutLabel(floatTimeouts[team], 'Tiempo muerto', timeoutKey);
      floatTimeouts[team].ariaLabel = panels[team].timeout.textContent;
    }
    setShortcutLabel(serveButton, 'Cambiar saque', shortcuts.serve);
    setShortcutLabel(floatServe, 'Cambiar saque', shortcuts.serve);
    setShortcutLabel(undoLabel, 'Deshacer', shortcuts.undo);
    setShortcutLabel(floatUndoLabel, 'Deshacer', shortcuts.undo);
    setShortcutLabel(redoLabel, 'Rehacer', shortcuts.redo);
  };

  // --- Teclado ---

  const actions: Record<ShortcutAction, () => void> = {
    pointA: addPoint('A'),
    pointB: addPoint('B'),
    timeoutA: askTimeout('A'),
    timeoutB: askTimeout('B'),
    undo: moveInHistory(() => store.undo()),
    redo: moveInHistory(() => store.redo()),
    serve: changeServe,
  };

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (isTyping(event.target)) return;
      const action = findAction(shortcuts, event.key);
      if (!action) return;
      event.preventDefault();
      // Mantener pulsada la tecla no debe sumar varios puntos.
      if (!event.repeat) actions[action]();
    },
    { signal },
  );

  const settings = createShortcutSettings(shortcuts, (changed) => {
    shortcuts = changed;
    showShortcuts();
    return context.shortcuts.save(changed);
  });

  const unsubscribe = store.subscribe(showMatch);
  signal.addEventListener('abort', unsubscribe);

  showMatch();
  showShortcuts();
  // La consola, bajo el vídeo: los dos equipos y, debajo, lo que corrige.
  const teamsRow = element('div', { className: 'teams' }, panels.A.node, panels.B.node);
  const desk = element(
    'section',
    { className: 'console', ariaLabel: 'Consola del marcador' },
    heading,
    winnerNote,
    teamsRow,
    notice,
    element(
      'div',
      { className: 'console__actions' },
      undoButton,
      redoButton,
      serveButton,
      endSetButton,
      endMatchButton,
      statsButton,
      startOverButton,
    ),
    problem,
  );
  // Con el ratón, que `Espacio` siga siendo del vídeo.
  for (const node of [desk, startCard]) keepFocusOnClick(node);

  return element(
    'div',
    { className: 'control-panel' },
    ...(playerPanel ?? []),
    desk,
    startCard,
    correctionDetails,
    previousSetsCorrection.node,
    settings,
  );

  function scoreInputs() {
    const inputs = { A: numberInput(undefined, 0), B: numberInput(undefined, 0) };
    return {
      nodes: TEAMS.map((team) => field(teams[team].name, inputs[team])),
      read: (): Score => ({ A: readNumber(inputs.A), B: readNumber(inputs.B) }),
      write: (score: Score) => TEAMS.forEach((team) => (inputs[team].value = String(score[team]))),
    };
  }
}

function countEvents(count: number): string {
  return count === 1 ? '1 evento' : `${count} eventos`;
}

function button(label: string, onClick: () => void, variant = 'button--tinted'): HTMLButtonElement {
  const node = element('button', { type: 'button', className: `button ${variant}` }, label);
  node.addEventListener('click', onClick);
  return node;
}

/** Texto de un botón con su tecla. No toca la página si no cambia. */
function setShortcutLabel(node: HTMLElement, label: string, key: string): void {
  const text = key ? `${label} (${key.toUpperCase()})` : label;
  if (node.textContent !== text) node.textContent = text;
}

function form(className: string, onSubmit: () => void, ...children: HTMLElement[]) {
  const node = element('form', { className, noValidate: true }, ...children);
  node.addEventListener('submit', (event) => {
    event.preventDefault();
    onSubmit();
  });
  return node;
}
