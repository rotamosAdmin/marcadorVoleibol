import { confirmDialog } from '../components/confirm-dialog';
import { element } from '../util/element';
import { createDesignControls } from '../components/design-controls';
import { createDesignPreview } from '../components/design-preview';
import { errorMessage, listGroup, row, segmented } from '../components/field';
import { createOverlayVisibility } from '../components/overlay-visibility';
import { createPresentationPreview } from '../components/presentation-preview';
import {
  activeDesign,
  addDesign,
  duplicateActiveDesign,
  removeDesign,
  selectDesign,
  updateActiveDesign,
} from '../domain/designs';
import type { Project } from '../domain/project';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';
import { createPresentationCard } from './presentation-card';
import { projectHash } from '../routes/routes';

type PreviewView = 'match' | 'cover' | 'lineup';

const VIEWS: readonly (readonly [PreviewView, string])[] = [
  ['match', 'Partido'],
  ['cover', 'Portada'],
  ['lineup', 'Alineación'],
];

/** Diseño del marcador: los guardados, sus ajustes, la vista previa, cuándo se ve y la portada. */
export function createDesignView(
  store: ProjectStore,
  signal: AbortSignal,
  context: AppContext,
): HTMLElement {
  const { player, sponsors } = context;
  const project = () => store.state.project!;
  const controls = element('div', { className: 'design-controls' });
  const overlayVisibility = createOverlayVisibility(store);

  // Una sola ventana con tres vistas (D1). Se crean una vez y se ocultan, para no perder el arrastre
  // ni volver a reducir escudos. El vídeo solo puede estar en una: la que se ve lo coge al redibujar.
  const view = segmented('Vista previa', 'design-preview-view', VIEWS, 'match');
  let showPosition: ReturnType<typeof createDesignControls>['showPosition'];
  const preview = createDesignPreview(project(), signal, player, {
    moving: (position) => showPosition(position),
    moved: (position) => {
      store.update((current) => updateActiveDesign(current, () => ({ position })));
      showPosition(position);
    },
    ownsVideo: () => view.value === 'match',
  });
  const presentation = createPresentationPreview(store, signal, player, sponsors, {
    ownsVideo: () => view.value === 'cover',
    // Elegir un elemento desde «Personalizar elementos» enseña la portada (D2).
    showCover: () => {
      if (view.value === 'cover') return;
      view.value = 'cover';
      showView();
    },
    openSponsors: () => {
      location.hash = projectHash(project().id, 'sponsors');
    },
  });
  const views: Record<PreviewView, { screen: HTMLElement; caption: HTMLElement; redraw?: () => void }> = {
    match: preview,
    cover: presentation.cover,
    lineup: presentation.lineup,
  };
  function showView() {
    for (const [key, { screen, caption }] of Object.entries(views)) {
      screen.hidden = key !== view.value;
      caption.hidden = key !== view.value;
    }
    views[view.value].redraw?.();
  }
  view.node.addEventListener('change', showView);
  showView();

  const saved = element('select');
  const name = element('input', { autocomplete: 'off' });
  const nameError = errorMessage('design-name-error', name);
  const add = element('button', { type: 'button', className: 'button button--tinted' }, 'Nuevo');
  const duplicate = element('button', { type: 'button', className: 'button button--tinted' }, 'Duplicar');
  const remove = element('button', { type: 'button', className: 'button button--destructive' }, 'Eliminar');

  const showNames = () => {
    const { designs, activeDesignId } = project();
    saved.replaceChildren(
      ...designs.map((design) => element('option', { value: design.id }, design.name)),
    );
    saved.value = activeDesignId;
  };

  /** Al cambiar de diseño hay que rehacer los controles con sus valores. */
  const showDesign = () => {
    const design = activeDesign(project());
    showNames();
    name.value = design.name;
    nameError('');
    remove.disabled = project().designs.length === 1;
    remove.title = remove.disabled ? 'Es el único diseño: no se puede eliminar.' : '';
    const settings = createDesignControls(
      project(),
      design,
      (change) => {
        store.update((current) => updateActiveDesign(current, change));
        preview.show(activeDesign(project()));
      },
      [preview.resolutionRow, preview.momentRow],
      overlayVisibility,
    );
    showPosition = settings.showPosition;
    controls.replaceChildren(...settings.nodes);
    preview.show(design);
  };

  const apply = (change: (current: Project) => Project) => {
    store.update(change);
    showDesign();
  };

  saved.addEventListener('change', () => apply((current) => selectDesign(current, saved.value)));
  add.addEventListener('click', () => apply(addDesign));
  duplicate.addEventListener('click', () => apply(duplicateActiveDesign));
  remove.addEventListener('click', async () => {
    const design = activeDesign(project());
    const confirmed = await confirmDialog(`¿Eliminar el diseño «${design.name}»?`, 'Eliminar');
    if (!confirmed || signal.aborted) return;
    apply((current) => removeDesign(current, design.id));
  });
  name.addEventListener('input', () => {
    const value = name.value.trim();
    nameError(value ? '' : 'El nombre es obligatorio; se conserva el anterior.');
    if (!value) return;
    store.update((current) => updateActiveDesign(current, () => ({ name: value })));
    showNames();
  });

  showDesign();
  return element(
    'div',
    { className: 'design-view' },
    // En ancho, la columna izquierda. En estrecho no se ve la columna: así la ventana de la vista
    // previa queda fija arriba mientras se baja.
    element(
      'div',
      { className: 'design-view__preview' },
      element(
        'section',
        { className: 'preview-section', ariaLabel: 'Vista previa' },
        element('h3', { className: 'ios-group__title' }, 'Vista previa'),
        element(
          'div',
          { className: 'preview-window' },
          view.node,
          element('div', { className: 'preview-window__views' }, ...Object.values(views).map(({ screen }) => screen)),
        ),
        ...Object.values(views).map(({ caption }) => caption),
      ),
      createPresentationCard(store, signal, context, presentation),
    ),
    element(
      'form',
      { className: 'design-view__saved', onsubmit: (event) => event.preventDefault() },
      listGroup(
        'Diseño',
        row('Diseño en uso', saved),
        row('Nombre del diseño', name),
        nameError.node,
        element('div', { className: 'ios-row actions' }, add, duplicate, remove),
      ),
    ),
    element('div', { className: 'design-view__controls' }, controls),
  );
}
