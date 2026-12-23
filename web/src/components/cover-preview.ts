// La vista previa de la portada, que es también el editor (P6): el dibujo que saldrá en el vídeo y,
// encima, un tirador por elemento para seleccionarlo, moverlo y cambiarle el tamaño.
import { moveBox, resizeBox, snapToCenter, keepsRatio, type Guides } from '../domain/cover-edit';
import { INTRO_SIZE } from '../domain/package-format';
import type { CoverBox, CoverElementKind } from '../domain/project';
import { makeMovable } from './drag';
import { element } from '../util/element';

const SVG = 'http://www.w3.org/2000/svg';
const { width: WIDTH, height: HEIGHT } = INTRO_SIZE;

/** Lo que hay que enseñar; el editor lo calcula en cada cambio. */
export interface CoverView {
  /** La portada, dibujada. */
  readonly svg: string;
  /** Los elementos que se ven, en su orden de capas: el último, delante. */
  readonly handles: readonly CoverHandle[];
  readonly selected: string | null;
  /** Con vídeo detrás, el fotograma del momento indicado. */
  readonly frame: { readonly media: HTMLVideoElement; readonly timeMs: number } | null;
  /** Las proporciones del escenario: las del vídeo si se ve, y si no, las de la portada. */
  readonly aspect: { readonly width: number; readonly height: number };
}

interface CoverHandle {
  readonly id: string;
  readonly kind: CoverElementKind;
  /** Su nombre para los lectores de pantalla. */
  readonly label: string;
  readonly box: CoverBox;
}

export interface CoverPreviewHooks {
  select(id: string | null): void;
  /** Mientras se arrastra: todavía no se guarda. */
  moving(id: string, box: CoverBox): void;
  /** Al soltar o con una flecha. */
  moved(id: string, box: CoverBox): void;
}

/** En cada extremo del tirador de tamaño, el lado del cuadrito, en unidades de la portada. */
const KNOB = 28;

function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function setBox(node: SVGElement, { x, y, width, height }: CoverBox) {
  node.setAttribute('x', String((x / 100) * WIDTH));
  node.setAttribute('y', String((y / 100) * HEIGHT));
  node.setAttribute('width', String((width / 100) * WIDTH));
  node.setAttribute('height', String((height / 100) * HEIGHT));
}

export function createCoverPreview(hooks: CoverPreviewHooks) {
  const picture = element('div', { className: 'cover-picture', ariaHidden: 'true' });
  const overlay = svgElement('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: 'cover-overlay' });
  overlay.setAttribute('role', 'group');
  overlay.setAttribute('aria-label', 'Elementos de la portada');
  /** Para deseleccionar al pulsar donde no hay nada. */
  const ground = svgElement('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, class: 'cover-ground' });
  const guideX = svgElement('line', { x1: WIDTH / 2, x2: WIDTH / 2, y1: 0, y2: HEIGHT, class: 'cover-guide' });
  const guideY = svgElement('line', { x1: 0, x2: WIDTH, y1: HEIGHT / 2, y2: HEIGHT / 2, class: 'cover-guide' });
  guideX.setAttribute('visibility', 'hidden');
  guideY.setAttribute('visibility', 'hidden');
  const knob = svgElement('rect', { width: KNOB, height: KNOB, class: 'cover-knob', tabindex: 0, role: 'button' });
  knob.setAttribute('visibility', 'hidden');
  overlay.append(ground, guideX, guideY);
  const stack = element('div', { className: 'cover-stack' }, picture, overlay);

  let view: CoverView | undefined;
  const handles = new Map<string, SVGRectElement>();
  const boxOf = (id: string) => view?.handles.find((handle) => handle.id === id)?.box;

  const showGuides = ({ x, y }: Guides) => {
    guideX.setAttribute('visibility', x ? 'visible' : 'hidden');
    guideY.setAttribute('visibility', y ? 'visible' : 'hidden');
  };

  /** Porcentaje de la portada por píxel de pantalla, en cada eje. */
  const percentPerPixel = () => {
    // Las unidades de la portada por píxel; la portada va encajada, así que es la misma en los dos ejes.
    const pixels = overlay.getScreenCTM()?.a || 1;
    return { x: 100 / WIDTH / pixels, y: 100 / HEIGHT / pixels };
  };

  /** Mientras se arrastra: la última caja, que es la que se guarda al soltar. */
  let current: { id: string; box: CoverBox } | null = null;

  const handleFor = (id: string): SVGRectElement => {
    const existing = handles.get(id);
    if (existing) return existing;
    const handle = svgElement('rect', { class: 'cover-handle', tabindex: 0, role: 'button' });
    handle.addEventListener('focus', () => {
      if (view?.selected !== id) hooks.select(id);
    });
    makeMovable<{ box: CoverBox; scale: { x: number; y: number } }>(handle, {
      begin: () => {
        const box = boxOf(id);
        if (!box) return null;
        hooks.select(id);
        current = { id, box };
        return { box, scale: percentPerPixel() };
      },
      drag: ({ box, scale }, dx, dy) => {
        const { box: snapped, guides } = snapToCenter(moveBox(box, dx * scale.x, dy * scale.y));
        current = { id, box: snapped };
        showGuides(guides);
        hooks.moving(id, snapped);
      },
      drop: () => {
        showGuides({ x: false, y: false });
        if (current) hooks.moved(id, current.box);
        current = null;
      },
      cancel: ({ box }) => {
        showGuides({ x: false, y: false });
        current = null;
        hooks.moving(id, box);
      },
      nudge: (x, y, step) => {
        const box = boxOf(id);
        if (!box) return false;
        hooks.moved(id, moveBox(box, x * step, y * step));
      },
    });
    handles.set(id, handle);
    return handle;
  };

  // El tirador de tamaño sirve al elemento seleccionado.
  const selectedHandle = () => view?.handles.find(({ id }) => id === view?.selected);
  makeMovable<{ id: string; box: CoverBox; keep: boolean; scale: { x: number; y: number } }>(knob, {
    begin: () => {
      const selected = selectedHandle();
      if (!selected) return null;
      return { id: selected.id, box: selected.box, keep: keepsRatio(selected), scale: percentPerPixel() };
    },
    drag: ({ id, box, keep, scale }, dx, dy) => {
      const size = keep ? { width: box.width + dx * scale.x } : { width: box.width + dx * scale.x, height: box.height + dy * scale.y };
      const resized = resizeBox(box, size, keep);
      current = { id, box: resized };
      hooks.moving(id, resized);
    },
    drop: () => {
      if (current) hooks.moved(current.id, current.box);
      current = null;
    },
    cancel: ({ id, box }) => {
      current = null;
      hooks.moving(id, box);
    },
    nudge: (x, y, step) => {
      const selected = selectedHandle();
      if (!selected) return false;
      // Con la proporción fija, cualquier flecha cambia las dos medidas a la vez.
      const keep = keepsRatio(selected);
      const size = keep
        ? x
          ? { width: selected.box.width + x * step }
          : { height: selected.box.height + y * step }
        : { width: selected.box.width + x * step, height: selected.box.height + y * step };
      hooks.moved(selected.id, resizeBox(selected.box, size, keep));
    },
  });
  ground.addEventListener('pointerdown', () => hooks.select(null));

  let parsedFor: string | undefined;

  return {
    node: stack,
    /** Pone al día lo que se ve; los tiradores existentes se conservan para no perder el gesto en curso. */
    show(next: CoverView) {
      view = next;
      stack.style.aspectRatio = `${next.aspect.width} / ${next.aspect.height}`;
      stack.style.setProperty('--ratio', String(next.aspect.width / next.aspect.height));

      if (next.svg !== parsedFor) {
        parsedFor = next.svg;
        const parsed = new DOMParser().parseFromString(next.svg, 'image/svg+xml').documentElement;
        parsed.setAttribute('width', '100%');
        parsed.setAttribute('height', '100%');
        picture.replaceChildren(document.importNode(parsed, true));
      }

      const { frame } = next;
      stack.classList.toggle('on-video', frame !== null);
      if (frame) {
        if (frame.media.parentNode !== stack) stack.prepend(frame.media);
        const seconds = frame.timeMs / 1000;
        if (Math.abs(frame.media.currentTime - seconds) > 0.005) frame.media.currentTime = seconds;
      } else {
        stack.querySelector('video')?.remove();
      }

      const ids = new Set(next.handles.map(({ id }) => id));
      for (const [id, handle] of handles) {
        if (ids.has(id)) continue;
        handle.remove();
        handles.delete(id);
      }
      const nodes = next.handles.map(({ id, kind, label, box }) => {
        const handle = handleFor(id);
        setBox(handle, box);
        handle.setAttribute('aria-label', `Mover ${label}: arrástralo o usa las flechas; con Mayús, a saltos mayores`);
        handle.setAttribute('aria-pressed', String(id === next.selected));
        handle.dataset['kind'] = kind;
        handle.classList.toggle('is-selected', id === next.selected);
        return handle;
      });
      // El orden del DOM es el de las capas, que también es el del tabulador. Solo se toca si cambia.
      const order = [...overlay.querySelectorAll('.cover-handle')];
      if (order.length !== nodes.length || order.some((node, index) => node !== nodes[index])) {
        overlay.append(...nodes);
      }

      const selected = next.handles.find(({ id }) => id === next.selected);
      if (selected) {
        knob.setAttribute('x', String(((selected.box.x + selected.box.width) / 100) * WIDTH - KNOB / 2));
        knob.setAttribute('y', String(((selected.box.y + selected.box.height) / 100) * HEIGHT - KNOB / 2));
        knob.setAttribute('aria-label', `Cambiar el tamaño de ${selected.label}: arrástralo o usa las flechas`);
        knob.setAttribute('visibility', 'visible');
        // Siempre encima de los tiradores.
        if (overlay.lastElementChild !== knob) overlay.append(knob);
      } else {
        knob.setAttribute('visibility', 'hidden');
        if (knob.parentNode) knob.remove();
      }
    },
  };
}
