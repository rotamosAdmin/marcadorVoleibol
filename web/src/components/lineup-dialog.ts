// Ventana de los dorsales de un equipo (D5 y D6 de `rotaciones-en-directo`): el campo, el líbero y por
// quiénes entra.
import { isShirtNumber, validateLineup } from '../domain/court-rotation';
import type { Lineup } from '../domain/project';
import { element } from '../util/element';
import { COURT_ORDER, netLine } from './court';
import { closeIcon } from './icons';

export interface LineupDialogOptions {
  readonly title: string;
  readonly teamName: string;
  /** Dorsales ya escritos al abrirla. */
  readonly initial: Lineup | null;
  /** Qué posiciones se piden, si no son las del principio del set. */
  readonly note?: string;
  readonly submitLabel: string;
  /** Ofrece «Sin rotación». */
  readonly canDecline: boolean;
  readonly signal: AbortSignal;
}

/** Los dorsales, `none` si se elige «Sin rotación» o `null` si se cierra sin guardar. */
export type LineupAnswer = Lineup | 'none' | null;

/** Un dorsal escrito a mano; `NaN` si está vacío o no lo es. */
export function readShirtNumber(input: HTMLInputElement): number {
  const written = input.value.trim();
  return /^\d{1,2}$/.test(written) ? Number(written) : NaN;
}

export function shirtNumberInput(label: string, value: number | null = null): HTMLInputElement {
  return element('input', {
    type: 'text',
    inputMode: 'numeric',
    maxLength: 2,
    autocomplete: 'off',
    enterKeyHint: 'next',
    ariaLabel: label,
    value: value === null ? '' : String(value),
  });
}

export function lineupDialog(options: LineupDialogOptions): Promise<LineupAnswer> {
  const { title, teamName, initial, note, submitLabel, canDecline, signal } = options;

  const positions = COURT_ORDER.map((position) => {
    const input = shirtNumberInput(`Posición ${position}`, initial?.positions[position - 1] ?? null);
    const number = element('span', {});
    const starter = initial?.positions[position - 1];
    const entersFor = element('input', {
      type: 'checkbox',
      checked: starter !== undefined && initial!.liberoFor.includes(starter),
    });
    return { position, input, entersFor, number };
  });
  const libero = shirtNumberInput('Dorsal del líbero', initial?.libero ?? null);

  const entersFor = element(
    'fieldset',
    { className: 'lineup-libero__for' },
    element('legend', {}, 'Entra por'),
    ...positions.map(({ entersFor: box, number }) => element('label', { className: 'lineup-chip numeric' }, box, number)),
  );
  /** Los botones de «Entra por» llevan los dorsales escritos arriba. */
  const showNumbers = () => {
    for (const { input, entersFor: box, number, position } of positions) {
      const written = input.value.trim();
      number.textContent = written || '–';
      box.ariaLabel = written ? `El ${written}` : `Posición ${position}, sin dorsal`;
      box.disabled = written === '' || libero.value.trim() === '';
    }
  };

  const problem = element('p', { className: 'error', role: 'alert' });
  const inputs = () => [...positions.map(({ input }) => input), libero];

  /** Los dorsales escritos, o `null` tras decir qué falta. */
  const read = (): Lineup | null => {
    const byPosition = [...positions].sort((a, b) => a.position - b.position);
    const numbers = byPosition.map(({ input }) => readShirtNumber(input));
    const hasLibero = libero.value.trim() !== '';
    const lineup: Lineup = {
      positions: numbers,
      libero: hasLibero ? readShirtNumber(libero) : null,
      // Sin líbero, lo marcado no cuenta.
      liberoFor: hasLibero ? numbers.filter((_, index) => byPosition[index]!.entersFor.checked) : [],
    };
    const missing = byPosition.filter(({ input }) => input.value.trim() === '').length;
    const [reason] =
      missing > 0
        ? [missing === 1 ? 'Falta un dorsal.' : `Faltan ${missing} dorsales.`]
        : validateLineup(lineup);
    const written = inputs().map((input) => (input.value.trim() === '' ? null : readShirtNumber(input)));
    inputs().forEach((input, index) => {
      const value = written[index]!;
      const wrong =
        value === null
          ? missing > 0 && input !== libero
          : !isShirtNumber(value) || written.filter((other) => other === value).length > 1;
      input.ariaInvalid = wrong ? 'true' : null;
    });
    problem.textContent =
      reason ?? (hasLibero && lineup.liberoFor.length === 0 ? 'Indica por quién entra el líbero.' : '');
    return problem.textContent ? null : lineup;
  };

  const close = element(
    'button',
    { type: 'button', className: 'button button--plain dialog-close', ariaLabel: 'Cerrar' },
    closeIcon(),
  );
  const decline = element('button', { type: 'button', className: 'button button--tinted' }, 'Sin rotación');
  const submit = element('button', { type: 'submit', className: 'button button--filled' }, submitLabel);
  const form = element(
    'form',
    { className: 'lineup-form', noValidate: true },
    element(
      'div',
      { className: 'dialog-head' },
      // El foco empieza en el título: no abre el teclado del móvil.
      element('h2', { tabIndex: -1, autofocus: true }, title, element('span', { className: 'dialog-head__team' }, teamName)),
      close,
    ),
    ...(note ? [element('p', { className: 'lineup-note' }, note)] : []),
    element(
      'div',
      { className: 'lineup-court' },
      netLine(),
      ...positions.map(({ position, input }) =>
        element('label', { className: 'lineup-cell' }, element('span', { ariaHidden: 'true' }, String(position)), input),
      ),
    ),
    element(
      'div',
      { className: 'lineup-libero' },
      element('label', { className: 'lineup-libero__number' }, element('span', { ariaHidden: 'true' }, 'Líbero (opc.)'), libero),
      entersFor,
    ),
    problem,
    element('div', { className: 'actions' }, ...(canDecline ? [decline] : []), submit),
  );
  form.addEventListener('input', showNumbers);
  showNumbers();

  const dialog = element('dialog', { className: 'lineup-dialog', ariaLabel: `${title}, ${teamName}` }, form);
  document.body.append(dialog);

  return new Promise((resolve) => {
    let answer: LineupAnswer = null;
    const finish = () => dialog.close();
    close.addEventListener('click', finish);
    decline.addEventListener('click', () => {
      answer = 'none';
      finish();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      answer = read();
      if (answer) finish();
    });
    signal.addEventListener('abort', finish);
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', finish);
      dialog.remove();
      resolve(signal.aborted ? null : answer);
    });
    dialog.showModal();
  });
}
