import { element } from '../util/element';
import { choice, errorMessage, groupFooter, listGroup, row } from '../components/field';
import { createCoverPlacement } from '../components/cover-editor';
import type { createPresentationPreview } from '../components/presentation-preview';
import {
  MAX_SCREEN_MS,
  MIN_SCREEN_MS,
  presentationWarnings,
  screenDurationProblem,
  type PresentationScreenKind,
} from '../domain/presentation';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';

const LABELS: Record<PresentationScreenKind, string> = {
  cover: 'Portada',
  lineup: 'Alineación',
};

/**
 * Los recuadros «Portada» y «Alineación» (D3): cada uno empieza por su interruptor y, desactivado,
 * muestra solo ese interruptor, sin perder los ajustes. Sus avisos van al pie. Van en «Diseño», bajo
 * la sección «Vista previa», que es donde se ven.
 */
export function createPresentationCard(
  store: ProjectStore,
  signal: AbortSignal,
  { player }: AppContext,
  preview: ReturnType<typeof createPresentationPreview>,
): HTMLElement {
  const project = () => store.state.project!;
  const change = (kind: PresentationScreenKind, screen: Partial<{ enabled: boolean; durationMs: number }>) => {
    store.update((current) => ({
      ...current,
      presentation: {
        ...current.presentation,
        [kind]: { ...current.presentation[kind], ...screen },
      },
    }));
    showWarnings();
  };

  const lineupWarnings = element('ul', { className: 'warnings' });
  const showWarnings = () => {
    lineupWarnings.replaceChildren(
      ...presentationWarnings(project()).map((text) => element('li', {}, text)),
    );
  };

  /** Un recuadro: el interruptor, la duración y lo propio de su pantalla, y los avisos al pie. */
  const card = (kind: PresentationScreenKind, own: (duration: HTMLElement[]) => HTMLElement[], warnings: HTMLElement) => {
    const label = LABELS[kind];
    const { enabled, durationMs } = project().presentation[kind];
    const toggle = element('input', { type: 'checkbox', checked: enabled });

    const seconds = element('input', {
      type: 'number',
      min: String(MIN_SCREEN_MS / 1000),
      max: String(MAX_SCREEN_MS / 1000),
      step: '1',
      inputMode: 'numeric',
      value: String(durationMs / 1000),
    });
    const error = errorMessage(`presentation-${kind}-duration-error`, seconds);
    seconds.addEventListener('input', () => {
      const ms = seconds.value === '' ? NaN : Number(seconds.value) * 1000;
      const problem = screenDurationProblem(ms);
      error(problem ? `${problem} Se conserva la anterior.` : '');
      if (!problem) change(kind, { durationMs: ms });
    });
    // Al salir del campo vuelve a verse lo guardado.
    seconds.addEventListener('change', () => {
      seconds.value = String(project().presentation[kind].durationMs / 1000);
      error('');
    });

    const group = listGroup(
      label,
      choice(toggle, `${label} en el vídeo`),
      ...own([row(`Duración de la ${label.toLowerCase()} (segundos)`, seconds, 'short'), error.node]),
    );
    group.append(groupFooter(warnings));
    const list = group.querySelector('.ios-list')!;
    // Plegado, solo queda el interruptor; lo demás sigue ahí con sus valores.
    const fold = () => {
      list.classList.toggle('ios-list--folded', !toggle.checked);
    };
    toggle.addEventListener('change', () => {
      change(kind, { enabled: toggle.checked });
      fold();
    });
    fold();
    return group;
  };

  const placement = createCoverPlacement(store, signal, player, () => preview.refresh());
  const cover = card('cover', (duration) => [...placement.nodes, ...duration, ...preview.cover.rows], placement.warning);
  const lineup = card('lineup', (duration) => duration, lineupWarnings);

  showWarnings();
  return element(
    'section',
    { className: 'design-view__presentation', ariaLabel: 'Portada y alineación' },
    cover,
    lineup,
  );
}
