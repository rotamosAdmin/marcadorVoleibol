// Ventana «Rotación» (D5 de `rotaciones-en-directo`): quién está en el campo, los cambios y las
// correcciones. Es modal: un toque fuera solo la cierra y no puede sumar un punto.
import { playersOnCourt, substitutionProblem, type CourtPlayer } from '../domain/court-rotation';
import type { Lineup, Substitution } from '../domain/project';
import { element } from '../util/element';
import { COURT_ORDER, courtCell, netLine } from './court';
import { closeIcon } from './icons';
import { readShirtNumber, shirtNumberInput } from './lineup-dialog';
import { paintTeam } from './team-paint';

export interface RotationState {
  readonly lineup: Lineup;
  /** Saca este equipo. */
  readonly serving: boolean;
  /** Dorsales ya usados que pueden entrar. */
  readonly bench: readonly number[];
}

export interface RotationDialogOptions {
  readonly teamName: string;
  readonly color: string;
  /** La tarjeta del equipo: la ventana sale encima. */
  readonly anchor: HTMLElement;
  readonly read: () => RotationState | null;
  readonly rotate: (direction: 'forward' | 'back') => void;
  readonly substitute: (substitution: Substitution) => void;
  readonly signal: AbortSignal;
}

const MARGIN = 8;

/** Termina al cerrarse; `edit` si se ha pulsado «Editar dorsales». */
export function rotationDialog(options: RotationDialogOptions): Promise<'edit' | null> {
  const { teamName, color, anchor, read, rotate, substitute, signal } = options;
  const button = (text: string, onClick: () => void) => {
    const node = element('button', { type: 'button', className: 'rotation-button' }, text);
    node.addEventListener('click', onClick);
    return node;
  };

  const title = element('h2', { tabIndex: -1, autofocus: true });
  const close = element('button', { type: 'button', className: 'rotation-button dialog-close', ariaLabel: 'Cerrar' }, closeIcon());
  const body = element('div', { className: 'rotation-body' });
  const announce = element('p', { className: 'visually-hidden', role: 'status' });
  // Todo dentro de una caja: un clic en el propio `<dialog>` es un clic fuera de ella.
  const box = element('div', { className: 'rotation-box' }, element('div', { className: 'dialog-head' }, title, close), body, announce);
  const dialog = element('dialog', { className: 'rotation-dialog', ariaLabel: `Rotación de ${teamName}` }, box);
  paintTeam(dialog, color);

  /** Sobre la tarjeta del equipo, sin salirse de la pantalla. */
  const place = () => {
    const card = anchor.getBoundingClientRect();
    const within = (center: number, size: number, available: number) =>
      Math.max(MARGIN, Math.min(center - size / 2, available - size - MARGIN));
    dialog.style.left = `${within(card.left + card.width / 2, dialog.offsetWidth, window.innerWidth)}px`;
    dialog.style.top = `${within(card.top + card.height / 2, dialog.offsetHeight, window.innerHeight)}px`;
  };

  let answer: 'edit' | null = null;
  const finish = () => dialog.close();

  const showCourt = () => {
    const state = read();
    if (!state) return finish();
    const players = playersOnCourt(state.lineup, state.serving);
    title.textContent = `Rotación · ${teamName}`;
    const court = element(
      'div',
      { className: 'rotation-court' },
      netLine(),
      ...COURT_ORDER.map((position) => {
        const player = players[position - 1]!;
        const cell = courtCell('button', position, player, state.serving);
        cell.type = 'button';
        cell.addEventListener('click', () => showSubstitution(player));
        return cell;
      }),
    );
    const move = (direction: 'forward' | 'back') => () => {
      rotate(direction);
      showCourt();
      announce.textContent = `El ${read()?.lineup.positions[0]} pasa a la posición 1.`;
      // Se ha repintado: el foco sigue en el mismo botón, para poder repetir.
      body.querySelector<HTMLElement>(`[data-move="${direction}"]`)?.focus();
    };
    const forward = button('Rotar', move('forward'));
    forward.dataset.move = 'forward';
    const back = button('Atrás', move('back'));
    back.dataset.move = 'back';
    const edit = button('Editar dorsales', () => {
      answer = 'edit';
      finish();
    });
    body.replaceChildren(court, element('div', { className: 'rotation-actions' }, forward, back, edit));
    place();
  };

  /** Quién puede entrar por esa persona; si está el líbero, el cambio es de a quien sustituye. */
  const showSubstitution = ({ number, starter }: CourtPlayer) => {
    const state = read();
    if (!state) return finish();
    title.textContent = `Cambio del ${starter}`;
    const problem = element('p', { className: 'rotation-problem', role: 'alert' });
    const enter = (entering: number) => {
      const substitution = { out: starter, in: entering };
      const reason = substitutionProblem(state.lineup, substitution);
      if (reason) {
        problem.textContent = reason;
        other.ariaInvalid = 'true';
        place();
        return;
      }
      substitute(substitution);
      showCourt();
      announce.textContent = `Entra el ${entering} por el ${starter}.`;
      title.focus();
    };
    const other = shirtNumberInput('Otro dorsal');
    other.enterKeyHint = 'done';
    const form = element(
      'form',
      { className: 'rotation-other', noValidate: true },
      element('label', {}, element('span', { ariaHidden: 'true' }, 'Otro'), other),
      element('button', { type: 'submit', className: 'rotation-button' }, 'Cambiar'),
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      enter(readShirtNumber(other));
    });
    const bench = state.bench.map((entering) => {
      const chip = button(String(entering), () => enter(entering));
      chip.classList.add('rotation-chip', 'numeric');
      chip.ariaLabel = `Entra el ${entering}`;
      return chip;
    });
    body.replaceChildren(
      ...(number === starter
        ? []
        : [element('p', { className: 'rotation-note' }, `El líbero está por el ${starter}: el cambio es del ${starter}.`)]),
      element('p', { className: 'rotation-note' }, '¿Quién entra?'),
      ...(bench.length > 0 ? [element('div', { className: 'rotation-bench' }, ...bench)] : []),
      form,
      problem,
      element('div', { className: 'rotation-actions' }, button('Volver', () => {
        showCourt();
        title.focus();
      })),
    );
    place();
    title.focus();
  };

  document.body.append(dialog);
  return new Promise((resolve) => {
    close.addEventListener('click', finish);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) finish();
    });
    signal.addEventListener('abort', finish);
    window.addEventListener('resize', place);
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', finish);
      window.removeEventListener('resize', place);
      dialog.remove();
      resolve(signal.aborted ? null : answer);
    });
    dialog.showModal();
    showCourt();
  });
}
