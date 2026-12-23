// Cambios que hace el editor de la portada (P6). Funciones puras sobre `CoverDesign`; las cajas
// van en porcentaje de la portada, que mide `INTRO_SIZE`.
import { clampBox, isDataKind, materializeCover, pruneCoverImages, teamOf, type CoverData } from './cover';
import { INTRO_SIZE } from './package-format';
import type {
  CoverBox,
  CoverDesign,
  CoverElement,
  CoverElementStyle,
  CoverImage,
  PerTeam,
  Project,
  Team,
} from './project';

/** Distancia al centro, en porcentaje, a la que una caja se imanta a la guía (P6). */
const GUIDE_SNAP = 1;
/** La caja más pequeña que se admite, en porcentaje. */
const MIN_BOX = 1;

/** Qué ejes están centrados; son los que muestran su guía. */
export interface Guides {
  readonly x: boolean;
  readonly y: boolean;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Los elementos que no se deforman al cambiarles el tamaño. */
export function keepsRatio(element: Pick<CoverElement, 'kind'>): boolean {
  return element.kind === 'logo-A' || element.kind === 'logo-B' || element.kind === 'image';
}

/** Los que llevan texto y, por tanto, se alinean y cambian de tipografía. */
export function hasText(element: Pick<CoverElement, 'kind'>): boolean {
  return !keepsRatio(element) && element.kind !== 'band';
}

// --- El proyecto ---

/**
 * El diseño con el que se edita: el del proyecto o, si no se ha tocado la portada, la plantilla
 * «Clásica» con los datos de ahora (P1).
 */
export function coverDesignOf({ presentation, match, teams }: Pick<Project, 'presentation' | 'match' | 'teams'>): CoverDesign {
  return presentation.cover.design ?? materializeCover({ match, teams });
}

/**
 * Aplica un cambio al diseño de la portada. Si el resultado es la portada sin tocar, el proyecto
 * vuelve a no tener diseño propio, y con él la versión de paquete más baja (P5).
 */
export function editCover(project: Project, change: (design: CoverDesign) => CoverDesign): Project {
  const { cover } = project.presentation;
  const next = change(coverDesignOf(project));
  const withoutDesign = { enabled: cover.enabled, durationMs: cover.durationMs };
  return {
    ...project,
    presentation: {
      ...project.presentation,
      cover: isUntouched(next, project) ? withoutDesign : { ...withoutDesign, design: next },
    },
  };
}

/** Si es lo mismo que la plantilla «Clásica» recién puesta. */
export function isUntouched(design: CoverDesign, data: CoverData): boolean {
  return (
    Object.keys(design.images).length === 0 &&
    JSON.stringify(design) === JSON.stringify(materializeCover(data))
  );
}

// --- Cajas ---

/** La caja desplazada, entera dentro de la portada: si se sale, se queda pegada al borde. */
export function moveBox(box: CoverBox, dx: number, dy: number): CoverBox {
  const moved = clampBox({ ...box, x: box.x + dx, y: box.y + dy });
  return { ...moved, x: round(moved.x), y: round(moved.y) };
}

/** Imanta el centro de la caja al de la portada, en cada eje por separado, si está a `GUIDE_SNAP`. */
export function snapToCenter(box: CoverBox, snap = GUIDE_SNAP): { box: CoverBox; guides: Guides } {
  const offsetX = 50 - (box.x + box.width / 2);
  const offsetY = 50 - (box.y + box.height / 2);
  const x = Math.abs(offsetX) <= snap;
  const y = Math.abs(offsetY) <= snap;
  const centered = clampBox({
    ...box,
    x: x ? box.x + offsetX : box.x,
    y: y ? box.y + offsetY : box.y,
  });
  // Si la caja no cabe centrada, no hay guía que mostrar.
  return {
    box: { ...centered, x: round(centered.x), y: round(centered.y) },
    guides: { x: x && centered.x === box.x + offsetX, y: y && centered.y === box.y + offsetY },
  };
}

/**
 * La caja con otro tamaño, desde su esquina de arriba a la izquierda, sin salirse de la portada.
 * Con `keep`, la otra medida sigue a la primera que se da y se conserva la proporción en pantalla.
 */
export function resizeBox(
  box: CoverBox,
  size: { readonly width?: number; readonly height?: number },
  keep = false,
): CoverBox {
  let { width, height } = box;
  if (size.width !== undefined) width = size.width;
  if (size.height !== undefined) height = size.height;
  if (keep) {
    if (size.width !== undefined) height = (box.height * width) / box.width;
    else if (size.height !== undefined) width = (box.width * height) / box.height;
  }
  width = Math.max(MIN_BOX, width);
  height = Math.max(MIN_BOX, height);
  const room = { width: 100 - box.x, height: 100 - box.y };
  if (keep) {
    const factor = Math.min(1, room.width / width, room.height / height);
    width *= factor;
    height *= factor;
  } else {
    width = Math.min(width, room.width);
    height = Math.min(height, room.height);
  }
  return { ...box, width: round(width), height: round(height) };
}

// --- Elementos ---

export function elementById(design: CoverDesign, id: string): CoverElement | undefined {
  return design.elements.find((element) => element.id === id);
}

function changeElement(
  design: CoverDesign,
  id: string,
  change: (element: CoverElement) => CoverElement,
): CoverDesign {
  return {
    ...design,
    elements: design.elements.map((element) => (element.id === id ? change(element) : element)),
  };
}

export function setBox(design: CoverDesign, id: string, box: CoverBox): CoverDesign {
  return changeElement(design, id, (element) => ({ ...element, box: clampBox(box) }));
}

export function setStyle(
  design: CoverDesign,
  id: string,
  style: Partial<Record<keyof CoverElementStyle, CoverElementStyle[keyof CoverElementStyle] | undefined>>,
): CoverDesign {
  return changeElement(design, id, (element) => {
    const merged: Record<string, unknown> = { ...element.style, ...style };
    // `undefined` vuelve al valor del diseño.
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
    return { ...element, style: merged as CoverElementStyle };
  });
}

export function setVisible(design: CoverDesign, id: string, visible: boolean): CoverDesign {
  return changeElement(design, id, (element) => ({ ...element, visible }));
}

export function setText(design: CoverDesign, id: string, text: string): CoverDesign {
  return changeElement(design, id, (element) => ({ ...element, text }));
}

/** «Traer delante» pone el elemento el último; «Enviar atrás», el primero. */
export function moveLayer(design: CoverDesign, id: string, to: 'front' | 'back'): CoverDesign {
  const element = elementById(design, id);
  if (!element) return design;
  const others = design.elements.filter((other) => other.id !== id);
  return { ...design, elements: to === 'front' ? [...others, element] : [element, ...others] };
}

/** Si ya está delante del todo o detrás del todo, para no ofrecer lo que no cambia nada. */
export function layerEnds(design: CoverDesign, id: string): { front: boolean; back: boolean } {
  const index = design.elements.findIndex((element) => element.id === id);
  return { front: index === design.elements.length - 1, back: index === 0 };
}

/**
 * Quitar un añadido lo borra, con su imagen si nadie más la usa; uno de los datos del partido se
 * oculta, porque sigue en la plantilla y se vuelve a mostrar en «Mostrar».
 */
export function removeElement(design: CoverDesign, id: string): CoverDesign {
  const element = elementById(design, id);
  if (!element) return design;
  if (isDataKind(element.kind)) return setVisible(design, id, false);
  return pruneCoverImages({ ...design, elements: design.elements.filter((other) => other.id !== id) });
}

// --- Añadir ---

/** Un identificador libre con el prefijo dado: `text-1`, `text-2`… */
export function freeId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  let number = 1;
  while (used.has(`${prefix}-${number}`)) number++;
  return `${prefix}-${number}`;
}

const { width: WIDTH, height: HEIGHT } = INTRO_SIZE;

/** Un texto libre, centrado y delante de todo. */
export function addText(design: CoverDesign, text = 'Texto'): { design: CoverDesign; id: string } {
  const id = freeId('text', design.elements.map((element) => element.id));
  const height = (44 * 1.3 * 100) / HEIGHT;
  const element: CoverElement = {
    id,
    kind: 'text',
    visible: true,
    box: { x: 20, y: round(50 - height / 2), width: 60, height: round(height) },
    style: {},
    text,
  };
  return { design: { ...design, elements: [...design.elements, element] }, id };
}

/** Una imagen que cabe en la mitad de la portada, sin deformarse, centrada y delante de todo. */
export function addImage(design: CoverDesign, image: CoverImage): { design: CoverDesign; id: string } {
  const id = freeId('image', design.elements.map((element) => element.id));
  const key = freeId('cover', Object.keys(design.images));
  const box = fitBox(image, 50);
  const element: CoverElement = { id, kind: 'image', visible: true, box, style: {}, image: key };
  return {
    design: { ...design, elements: [...design.elements, element], images: { ...design.images, [key]: image } },
    id,
  };
}

/** Una caja centrada con la proporción de la imagen y, como mucho, `max` % del ancho y del alto. */
export function fitBox({ width, height }: Pick<CoverImage, 'width' | 'height'>, max: number): CoverBox {
  const ratio = width / height;
  // En porcentaje: el ancho de la portada es 1920 y el alto, 1080.
  let boxWidth = max;
  let boxHeight = (boxWidth * WIDTH) / (ratio * HEIGHT);
  if (boxHeight > max) {
    boxHeight = max;
    boxWidth = (boxHeight * ratio * HEIGHT) / WIDTH;
  }
  return {
    x: round(50 - boxWidth / 2),
    y: round(50 - boxHeight / 2),
    width: round(boxWidth),
    height: round(boxHeight),
  };
}

/**
 * Quita la imagen de fondo: la portada vuelve al color de fondo del diseño y la imagen se olvida si
 * ya no la usa ningún elemento (D5). Sin imagen de fondo no cambia nada.
 */
export function removeBackgroundImage(design: CoverDesign): CoverDesign {
  if (design.background.kind !== 'image') return design;
  return pruneCoverImages({ ...design, background: { kind: 'color' } });
}

/** Un identificador libre para una imagen de fondo nueva. */
export function freeBackgroundKey(design: CoverDesign): string {
  return freeId('background', Object.keys(design.images));
}

// --- Nombres ---

/** El nombre de un elemento para las listas y para los lectores de pantalla. */
export function elementLabel(
  element: Pick<CoverElement, 'id' | 'kind' | 'text'>,
  teams: PerTeam<Pick<Team, 'name'>>,
): string {
  switch (element.kind) {
    case 'competition':
      return 'Competición y categoría';
    case 'name':
      return 'Nombre del partido';
    case 'logo-A':
    case 'logo-B':
      return `Escudo de ${teams[teamOf(element.kind)].name}`;
    case 'team-A':
    case 'team-B':
      return `Nombre de ${teams[teamOf(element.kind)].name}`;
    case 'versus':
      return '«vs»';
    case 'datetime':
      return 'Fecha y hora';
    case 'venue':
      return 'Lugar';
    case 'note':
      return 'Texto libre del partido';
    case 'band':
      return 'Franja';
    case 'text': {
      const text = (element.text ?? '').trim();
      return text ? `Texto «${text}»` : 'Texto';
    }
    case 'image':
      return `Imagen ${element.id.replace(/^image-/, '')}`;
  }
}
