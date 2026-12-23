// «Patrocinadores» del proyecto (S6): vista previa con barra de tiempo, los patrocinadores del proyecto
// (elegirlos de la biblioteca, ordenarlos y ponerlos al día) y las piezas que los muestran en el vídeo.
import { createPiecePanel, type PiecePanel } from '../components/sponsor-piece-options';
import { createSponsorPreview } from '../components/sponsor-preview';
import { element } from '../util/element';
import { groupFooter } from '../components/field';
import type { Project, SponsorPieceKind } from '../domain/project';
import {
  addPieceProblem,
  addProjectSponsor,
  addSponsorPiece,
  moveProjectSponsor,
  removeProjectSponsor,
} from '../domain/sponsor-edit';
import { MAX_SPONSOR_PIECES, PIECE_LABELS } from '../domain/sponsor-pieces';
import { newerInLibrary, updateFromLibrary, type Sponsor } from '../domain/sponsor';
import type { ProjectStore } from '../services/project-store';
import type { AppContext } from './app-context';
import { SPONSORS_HASH } from '../routes/routes';

const KINDS: readonly SponsorPieceKind[] = ['fixed', 'carousel', 'ticker', 'bumper', 'breaks', 'closing'];

export function createProjectSponsorsView(
  store: ProjectStore,
  signal: AbortSignal,
  { player, sponsors: library }: AppContext,
): HTMLElement {
  const project = () => store.state.project!;
  const preview = createSponsorPreview(store, signal, player);
  const sticky = element('div', { className: 'project-sponsors__preview' }, preview.node);
  // Lo que queda fijo no debe tapar el control que se enfoca: se le deja ese margen al desplazar.
  const root = element('div', { className: 'project-sponsors' });
  const resize = new ResizeObserver(() => root.style.setProperty('--sponsor-sticky', `${sticky.offsetHeight}px`));
  resize.observe(sticky);
  signal.addEventListener('abort', () => resize.disconnect());

  // --- Los del proyecto y los de la biblioteca ---

  let inLibrary: Sponsor[] = [];
  let libraryLoaded = false;
  let urls: string[] = [];
  const release = () => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
  };
  signal.addEventListener('abort', release);

  const logo = (sponsor: Sponsor) => {
    const url = URL.createObjectURL(new Blob([sponsor.logo.png], { type: 'image/png' }));
    urls.push(url);
    return element('img', { className: 'sponsor-logo', src: url, alt: '' });
  };
  const action = (text: string, name: string, key: string, onClick: () => void, className = 'button button--tinted') => {
    const node = element('button', { type: 'button', className, ariaLabel: `${text} «${name}»` }, text);
    node.dataset['key'] = key;
    node.addEventListener('click', () => {
      focusKey = key;
      onClick();
    });
    return node;
  };
  /** Tras redibujar la lista, el foco vuelve a donde estaba. */
  let focusKey: string | null = null;

  const used = element('div', { className: 'ios-list sponsor-used', role: 'list', ariaLabel: 'Patrocinadores del proyecto' });
  const available = element('div', { className: 'ios-list sponsor-available', role: 'list', ariaLabel: 'Patrocinadores de la biblioteca' });
  const updates = element('div', { className: 'ios-list' });
  const libraryNote = element('p', { className: 'ios-row muted', role: 'status' });
  const libraryError = element('p', { className: 'error', role: 'alert' });
  const usedGroup = element(
    'fieldset',
    { className: 'ios-group' },
    element('legend', { className: 'ios-group__title' }, 'Del proyecto'),
    updates,
    used,
  );
  const availableGroup = element(
    'fieldset',
    { className: 'ios-group' },
    element('legend', { className: 'ios-group__title' }, 'De la biblioteca'),
    available,
    libraryNote,
    libraryError,
  );

  const sponsorRow = (sponsor: Sponsor, ...actions: HTMLElement[]) =>
    element(
      'div',
      { className: 'ios-row sponsor-row', role: 'listitem' },
      logo(sponsor),
      element('span', { className: 'sponsor-row__name' }, sponsor.name),
      element('span', { className: 'actions' }, ...actions),
    );

  function renderSponsors() {
    release();
    const current = project();
    const chosen = current.sponsors ?? [];
    used.replaceChildren(
      ...(chosen.length === 0
        ? [element('p', { className: 'ios-row muted' }, 'Todavía no has elegido ninguno.')]
        : chosen.map((sponsor, index) => {
            const up = action('Subir', sponsor.name, `up:${sponsor.id}`, () =>
              store.update((p) => moveProjectSponsor(p, sponsor.id, -1)),
            );
            const down = action('Bajar', sponsor.name, `down:${sponsor.id}`, () =>
              store.update((p) => moveProjectSponsor(p, sponsor.id, 1)),
            );
            up.disabled = index === 0;
            down.disabled = index === chosen.length - 1;
            const remove = action('Quitar', sponsor.name, `remove:${sponsor.id}`, () => {
              focusKey = null;
              store.update((p) => removeProjectSponsor(p, sponsor.id));
            }, 'button button--destructive');
            return sponsorRow(sponsor, up, down, remove);
          })),
    );

    const chosenIds = new Set(chosen.map(({ id }) => id));
    const rest = inLibrary.filter(({ id }) => !chosenIds.has(id));
    available.replaceChildren(
      ...rest.map((sponsor) =>
        sponsorRow(
          sponsor,
          action('Añadir', sponsor.name, `add:${sponsor.id}`, () => store.update((p) => addProjectSponsor(p, sponsor)), 'button button--filled'),
        ),
      ),
    );
    available.hidden = rest.length === 0;
    libraryNote.replaceChildren();
    if (libraryLoaded && inLibrary.length === 0) {
      libraryNote.append(
        'La biblioteca está vacía. ',
        element('a', { className: 'button button--tinted', href: SPONSORS_HASH }, 'Añadir el primero'),
      );
    } else if (libraryLoaded && rest.length === 0) {
      libraryNote.textContent = 'Ya están todos los de la biblioteca.';
    }

    const newer = newerInLibrary(current, inLibrary);
    updates.replaceChildren(
      ...(newer.length === 0
        ? []
        : [
            element(
              'div',
              { className: 'ios-row sponsor-update' },
              element(
                'span',
                {},
                newer.length === 1
                  ? `«${newer[0]!.name}» ha cambiado en la biblioteca.`
                  : `${newer.length} patrocinadores han cambiado en la biblioteca.`,
              ),
              (() => {
                const update = element('button', { type: 'button', className: 'button button--filled' }, 'Actualizar desde la biblioteca');
                update.addEventListener('click', () => {
                  focusKey = null;
                  store.update((p) => updateFromLibrary(p, inLibrary));
                });
                return update;
              })(),
            ),
          ]),
    );

    if (focusKey) {
      const target = [...document.querySelectorAll<HTMLElement>('.project-sponsors [data-key]')].find(
        (node) => node.dataset['key'] === focusKey,
      );
      // Si ya no se puede (el primero que sube), se queda en su pareja.
      const fallback = focusKey.startsWith('up:')
        ? focusKey.replace('up:', 'down:')
        : focusKey.startsWith('down:')
          ? focusKey.replace('down:', 'up:')
          : null;
      const next =
        target && !(target as HTMLButtonElement).disabled
          ? target
          : [...document.querySelectorAll<HTMLElement>('.project-sponsors [data-key]')].find((node) => node.dataset['key'] === fallback);
      next?.focus();
      focusKey = null;
    }
  }

  // --- Piezas ---

  const panels = new Map<string, PiecePanel>();
  const pieceList = element('div', { className: 'cover-panels sponsor-pieces' });
  const addSelect = element(
    'select',
    { ariaLabel: 'Añadir una pieza' },
    element('option', { value: '' }, 'Añadir una pieza…'),
    ...KINDS.map((kind) => element('option', { value: kind }, PIECE_LABELS[kind])),
  );
  const addNote = element('p', { className: 'ios-row muted', role: 'status' });
  let opening: string | null = null;
  addSelect.addEventListener('change', () => {
    const kind = addSelect.value as SponsorPieceKind | '';
    addSelect.value = '';
    if (!kind) return;
    const added = addSponsorPiece(project(), kind);
    if (!added.id) return;
    opening = added.id;
    store.update(() => added.project);
  });
  const piecesGroup = element(
    'fieldset',
    { className: 'ios-group' },
    element('legend', { className: 'ios-group__title' }, 'Piezas'),
    element('div', { className: 'ios-list' }, element('div', { className: 'ios-row' }, addSelect), addNote),
    pieceList,
  );

  function renderPieces() {
    const current = project();
    const pieces = current.sponsorPieces ?? [];
    for (const [id, panel] of panels) {
      if (pieces.some((piece) => piece.id === id)) continue;
      panel.node.remove();
      panels.delete(id);
    }
    for (const piece of pieces) {
      if (panels.has(piece.id)) continue;
      const panel = createPiecePanel(store, signal, piece, () => addSelect.focus());
      panels.set(piece.id, panel);
    }
    // El orden de la lista es el de las capas.
    const nodes = pieces.map(({ id }) => panels.get(id)!.node);
    if (pieceList.children.length !== nodes.length || nodes.some((node, index) => pieceList.children[index] !== node)) {
      pieceList.replaceChildren(...nodes);
    }
    for (const panel of panels.values()) panel.sync(current);

    if (opening) {
      const panel = panels.get(opening);
      if (panel) {
        panel.node.open = true;
        panel.node.querySelector('summary')?.focus();
      }
      opening = null;
    }

    for (const option of addSelect.querySelectorAll('option')) {
      if (option.value) option.disabled = addPieceProblem(current, option.value as SponsorPieceKind) !== null;
    }
    addNote.textContent =
      pieces.length >= MAX_SPONSOR_PIECES ? `Como mucho, ${MAX_SPONSOR_PIECES} piezas.` : '';
    addNote.hidden = addNote.textContent === '';
    // El tamaño y el aspecto de las piezas no valen sin patrocinadores.
    pieceList.hidden = pieces.length === 0;
  }

  function render() {
    renderSponsors();
    renderPieces();
  }

  let last: Project | null = null;
  const unsubscribe = store.subscribe(({ project: next }) => {
    // Los cambios de nombre no tocan nada de aquí.
    if (!next || (last && last.sponsors === next.sponsors && last.sponsorPieces === next.sponsorPieces)) {
      last = next;
      return;
    }
    last = next;
    render();
  });
  signal.addEventListener('abort', unsubscribe);

  void library
    .list()
    .then((list) => {
      if (signal.aborted) return;
      inLibrary = list;
      libraryLoaded = true;
      renderSponsors();
    })
    .catch((error) => {
      console.error('No se ha podido leer la biblioteca de patrocinadores', error);
      libraryError.textContent = 'No se ha podido leer la biblioteca de patrocinadores.';
    });
  last = project();
  render();

  root.append(
    sticky,
    ...preview.below,
    groupFooter(preview.warnings),
    usedGroup,
    availableGroup,
    piecesGroup,
  );
  return root;
}
