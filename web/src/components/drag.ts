// Mover algo sobre una vista previa con ratón, dedo o flechas. Lo usan el diseñador del marcador y
// el editor de la portada; cada uno pone lo que significa «mover» en su caso.

/** Las flechas y cuánto se desplazan, en unidades de paso. */
const ARROWS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Píxeles de pantalla a partir de los que pulsar es arrastrar. */
export const DRAG_THRESHOLD = 3;

/** Con una flecha, en porcentaje de la vista previa; con `Mayús`, a saltos mayores. */
export const NUDGE_STEP = 0.5;
export const NUDGE_BIG_STEP = 5;

/** Lo que hace falta del tirador; así se puede probar sin un navegador. */
export type Handle = Pick<SVGElement, 'addEventListener' | 'focus' | 'setPointerCapture'>;

export interface Movable<Origin> {
  /**
   * Al pulsar: de dónde se parte, o `null` si todavía no se puede mover. Se llama antes de saber si
   * será un arrastre o solo una pulsación, así que sirve para seleccionar.
   */
  begin(): Origin | null;
  /** Mientras se arrastra, con lo que se ha desplazado el puntero desde que se pulsó, en píxeles. */
  drag(origin: Origin, dx: number, dy: number): void;
  /** Al soltar tras arrastrar de verdad. */
  drop(): void;
  /** Escape, o un gesto que se interrumpe: hay que volver a `origin`. */
  cancel(origin: Origin): void;
  /**
   * Con una flecha: `x` e `y` valen -1, 0 o 1 por el paso (0,5 o 5 con `Mayús`). `false` si no ha
   * hecho nada, para que la flecha siga su curso.
   */
  nudge(x: number, y: number, step: number): boolean | void;
}

/** Los gestos de `handle`. Devuelve la función que cancela el arrastre en curso, si lo hay. */
export function makeMovable<Origin>(handle: Handle, movable: Movable<Origin>): () => void {
  let drag: {
    readonly pointerId: number;
    readonly from: { readonly x: number; readonly y: number };
    readonly origin: Origin;
    moved: boolean;
  } | null = null;

  const cancel = () => {
    if (!drag) return;
    const { origin } = drag;
    drag = null;
    movable.cancel(origin);
  };

  handle.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0) return;
    const origin = movable.begin();
    if (origin === null) return;
    event.preventDefault();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, from: { x: event.clientX, y: event.clientY }, origin, moved: false };
  });
  handle.addEventListener('pointermove', (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const x = event.clientX - drag.from.x;
    const y = event.clientY - drag.from.y;
    if (!drag.moved && Math.hypot(x, y) < DRAG_THRESHOLD) return;
    drag.moved = true;
    movable.drag(drag.origin, x, y);
  });
  handle.addEventListener('pointerup', (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const dropped = drag.moved;
    drag = null;
    if (dropped) movable.drop();
  });
  handle.addEventListener('pointercancel', cancel);
  handle.addEventListener('lostpointercapture', cancel);
  // Que al arrastrar con el dedo no se desplace la página.
  handle.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });

  handle.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') return cancel();
    const arrow = ARROWS[event.key];
    if (!arrow || drag || event.ctrlKey || event.altKey || event.metaKey) return;
    if (movable.nudge(arrow[0], arrow[1], event.shiftKey ? NUDGE_BIG_STEP : NUDGE_STEP) !== false) {
      event.preventDefault();
    }
  });

  return cancel;
}
