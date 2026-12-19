import { element } from '../components/element';
import type { PreviousSets } from '../domain/project';
import type { ProjectStore } from '../services/project-store';
import { createPreviousSetsFields } from './previous-sets-fields';
import { checkPreviousSetsCorrection } from './sets-check';
import { beforeFirstSet } from './set-start-text';

export interface PreviousSetsCorrection {
  readonly node: HTMLDetailsElement;
  /** Lo muestra u oculta y, si lo guardado ha cambiado, rehace los campos. No con cada punto anotado. */
  sync(): void;
}

/**
 * «Corregir los sets anteriores» (D1): con el primer set ya empezado, cambia los sets anteriores al vídeo.
 * Se guarda con «Corregir», no al escribir (D2); plegado vuelve a lo guardado.
 */
export function createPreviousSetsCorrection(store: ProjectStore): PreviousSetsCorrection {
  const node = element('details', { className: 'card previous-sets' }, element('summary', {}, 'Corregir los sets anteriores'));
  let shownKey = '';
  // Fuera de `build`: guardar rehace los campos y el aviso tiene que seguir ahí.
  const status = element('p', { className: 'notice', role: 'status' });

  const keyOf = () => {
    const { initialState, teams, rules } = store.state.project!;
    return JSON.stringify([initialState.setNumber, initialState.previousSets, teams.A.name, teams.B.name, rules.bestOf]);
  };

  const build = () => {
    const project = store.state.project!;
    const { teams, initialState } = project;
    shownKey = keyOf();
    const fields = new Map<string, HTMLInputElement>();
    const previous = createPreviousSetsFields(teams, initialState.previousSets, fields, 'previous-correction');
    const errors = element('p', { className: 'error', role: 'alert' });
    // Los sets anteriores son siempre los de antes del que empieza el vídeo, que no cambia.
    const played = initialState.setNumber - 1;
    previous.show(played);

    const showProblems = (messages: string[], failing: string[]) => {
      errors.replaceChildren(...messages.map((message) => element('span', {}, message)));
      for (const [key, input] of fields) {
        const fails = failing.includes(key);
        input.ariaInvalid = fails ? 'true' : null;
        if (fails) input.setAttribute('aria-describedby', errors.id);
        else input.removeAttribute('aria-describedby');
      }
    };
    errors.id = 'previous-sets-error';

    const form = element(
      'form',
      { className: 'initial-state', noValidate: true },
      element('div', { className: 'ios-list' }, ...previous.nodes, errors),
      element('button', { className: 'button button--tinted' }, 'Corregir'),
      status,
    );
    form.addEventListener('input', () => {
      previous.show(played);
      status.textContent = '';
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const saved = store.state.project!;
      const previousSets: PreviousSets = previous.read(saved.initialState.setNumber, played);
      const { messages, fields: failing } = checkPreviousSetsCorrection(saved, previousSets);
      showProblems(messages, failing);
      status.textContent = '';
      if (messages.length > 0) return;
      store.update((current) => ({ ...current, initialState: { ...current.initialState, previousSets } }));
      status.textContent = 'Sets anteriores corregidos.';
    });
    node.querySelector('form')?.remove();
    node.append(form);
  };

  // Plegado no puede quedar a medias: vuelve a lo guardado.
  node.addEventListener('toggle', () => {
    if (!node.open) build();
  });

  build();
  return {
    node,
    sync: () => {
      const { initialState, events } = store.state.project!;
      const visible = !beforeFirstSet({ events }) && initialState.setNumber > 1;
      node.hidden = !visible;
      if (visible && keyOf() !== shownKey) build();
    },
  };
}
