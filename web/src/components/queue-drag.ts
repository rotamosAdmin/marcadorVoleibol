// Arrastrar un trabajo que espera a otro puesto, en el panel «Trabajos pendientes». La lógica no toca el
// DOM: el panel le da las filas y dibuja lo que se le pide, así se prueba con eventos de puntero simulados.

/** Una fila de las que esperan, en coordenadas de pantalla. */
export interface DragRow {
  readonly id: string;
  readonly top: number;
  readonly bottom: number;
}

/** Un área, en coordenadas de pantalla. */
export interface DragView {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Lo que hay que dibujar mientras se arrastra. */
export interface DragFeedback {
  readonly id: string;
  /** Dónde está el puntero. */
  readonly x: number;
  readonly y: number;
  /** Dónde irá la línea de destino, en coordenadas de pantalla. */
  readonly line: number;
  /** El puesto en el que quedaría, entre los que esperan, desde 0. */
  readonly place: number;
}

export interface DragHost {
  /** Las filas que esperan, en su orden y con la posición de ahora (cambia al desplazar). */
  rows(): readonly DragRow[];
  /** La zona que se desplaza: cerca de sus bordes la lista se desplaza sola. */
  view(): DragView;
  /** Dónde se puede soltar: todo el panel. Fuera, soltar cancela. */
  area(): DragView;
  scrollBy(dy: number): void;
  show(feedback: DragFeedback): void;
  /** Quita la copia flotante y la línea. */
  clear(): void;
  requestFrame(callback: () => void): number;
  cancelFrame(handle: number): void;
}

/** Distancia al borde, en píxeles, a partir de la cual la lista se desplaza sola. */
export const EDGE = 48;
/** Lo máximo que se desplaza por fotograma. */
export const MAX_SCROLL = 16;

/** Antes de qué fila se soltaría: cuántas filas tienen el centro por encima del puntero. */
export function insertionIndex(rows: readonly DragRow[], y: number): number {
  return rows.filter((row) => (row.top + row.bottom) / 2 < y).length;
}

/** El puesto final de la fila `from` si se suelta antes de la `insertion`, ya sin ella en su sitio. */
export function finalPlace(from: number, insertion: number): number {
  return insertion > from ? insertion - 1 : insertion;
}

/** Dónde se dibuja la línea para soltar antes de la fila `insertion`. */
export function lineAt(rows: readonly DragRow[], insertion: number): number {
  const before = rows[insertion - 1];
  const after = rows[insertion];
  if (!before) return after?.top ?? 0;
  return after ? (before.bottom + after.top) / 2 : before.bottom;
}

/** Cuánto desplazar: negativo hacia arriba, positivo hacia abajo y 0 si el puntero no está cerca del borde. */
export function scrollSpeed(y: number, view: DragView): number {
  if (y < view.top + EDGE) return -Math.min(MAX_SCROLL, Math.ceil(((view.top + EDGE - y) / EDGE) * MAX_SCROLL));
  if (y > view.bottom - EDGE) return Math.min(MAX_SCROLL, Math.ceil(((y - (view.bottom - EDGE)) / EDGE) * MAX_SCROLL));
  return 0;
}

function inside(view: DragView, x: number, y: number): boolean {
  return x >= view.left && x <= view.right && y >= view.top && y <= view.bottom;
}

export class QueueDrag {
  private current: { id: string; from: number; x: number; y: number } | null = null;
  private frame: number | null = null;

  constructor(
    private readonly host: DragHost,
    /** Al soltar en otro puesto de los que esperan. */
    private readonly onDrop: (id: string, place: number) => void,
  ) {}

  get active(): boolean {
    return this.current !== null;
  }

  get jobId(): string | null {
    return this.current?.id ?? null;
  }

  /** `false` si ese trabajo no está entre los que esperan. */
  start(id: string, x: number, y: number): boolean {
    if (this.current) return false;
    const from = this.host.rows().findIndex((row) => row.id === id);
    if (from < 0) return false;
    this.current = { id, from, x, y };
    this.update();
    return true;
  }

  move(x: number, y: number): void {
    if (!this.current) return;
    this.current.x = x;
    this.current.y = y;
    this.update();
    this.schedule();
  }

  /** Soltar dentro suelta; fuera, cancela. Solo avisa si el puesto cambia. */
  drop(x: number, y: number): void {
    const current = this.current;
    if (!current) return;
    this.move(x, y);
    const place = this.place();
    const dropped = inside(this.host.area(), x, y);
    this.finish();
    if (dropped && place !== null && place !== current.from) this.onDrop(current.id, place);
  }

  cancel(): void {
    if (this.current) this.finish();
  }

  private place(): number | null {
    if (!this.current) return null;
    return finalPlace(this.current.from, insertionIndex(this.host.rows(), this.current.y));
  }

  private update(): void {
    if (!this.current) return;
    const rows = this.host.rows();
    if (rows.length === 0) return;
    const insertion = insertionIndex(rows, this.current.y);
    this.host.show({
      id: this.current.id,
      x: this.current.x,
      y: this.current.y,
      line: lineAt(rows, insertion),
      place: finalPlace(this.current.from, insertion),
    });
  }

  /** Mientras el puntero siga cerca de un borde, desplaza un poco en cada fotograma. */
  private schedule(): void {
    if (this.frame !== null || !this.current) return;
    if (scrollSpeed(this.current.y, this.host.view()) === 0) return;
    this.frame = this.host.requestFrame(() => {
      this.frame = null;
      if (!this.current) return;
      const speed = scrollSpeed(this.current.y, this.host.view());
      if (speed === 0) return;
      this.host.scrollBy(speed);
      this.update();
      this.schedule();
    });
  }

  private finish(): void {
    this.current = null;
    if (this.frame !== null) this.host.cancelFrame(this.frame);
    this.frame = null;
    this.host.clear();
  }
}

/** Lo que hace falta del asa; así se puede probar sin un navegador. */
export type GripHandle = Pick<HTMLElement, 'addEventListener' | 'setPointerCapture'>;

/** Los gestos del asa de un trabajo: pulsar, mover, soltar o interrumpirse. */
export function bindGrip(handle: GripHandle, id: string, drag: QueueDrag): void {
  let pointer: number | null = null;
  handle.addEventListener('pointerdown', (event) => {
    if (drag.active || event.button !== 0) return;
    event.preventDefault();
    if (!drag.start(id, event.clientX, event.clientY)) return;
    pointer = event.pointerId;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (pointer === event.pointerId) drag.move(event.clientX, event.clientY);
  });
  handle.addEventListener('pointerup', (event) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    drag.drop(event.clientX, event.clientY);
  });
  const interrupted = () => {
    pointer = null;
    drag.cancel();
  };
  handle.addEventListener('pointercancel', interrupted);
  handle.addEventListener('lostpointercapture', interrupted);
  // Que al arrastrar con el dedo no se desplace la página.
  handle.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
}
