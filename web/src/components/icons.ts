/** Iconos de línea; toman el color del texto y los lectores de pantalla los ignoran. */
function icon(paths: string): SVGSVGElement {
  const template = document.createElement('template');
  template.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  return template.content.firstElementChild as SVGSVGElement;
}

export const undoIcon = (): SVGSVGElement =>
  icon('<path d="M9 14 5 10l4-4M5 10h11a4 4 0 0 1 0 8h-1"/>');

export const redoIcon = (): SVGSVGElement =>
  icon('<path d="m15 14 4-4-4-4M19 10H8a4 4 0 0 0 0 8h1"/>');

export const filmIcon = (): SVGSVGElement =>
  icon(
    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4"/>',
  );

/** Flecha hacia abajo sobre una bandeja: descargar e importar. */
export const downloadIcon = (): SVGSVGElement =>
  icon('<path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>');

export const playIcon = (): SVGSVGElement => icon('<path d="M7 5.5v13L18 12Z"/>');

export const trashIcon = (): SVGSVGElement =>
  icon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>');

export const paletteIcon = (): SVGSVGElement =>
  icon(
    '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2.5a2 2 0 0 0-1.5 3.3c.9 1 .2 2.7-2 2.7Z"/><path d="M7 12h.01M9.5 7.5h.01M14.5 7h.01M17.5 11h.01"/>',
  );

export const pencilIcon = (): SVGSVGElement =>
  icon('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4"/>');

export const folderIcon = (): SVGSVGElement =>
  icon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>');

export const shareIcon = (): SVGSVGElement =>
  icon(
    '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.7 10.7 6.6-3.4M8.7 13.3l6.6 3.4"/>',
  );

/** Compartir como en iOS: flecha que sale de una caja. */
export const shareUpIcon = (): SVGSVGElement =>
  icon('<path d="M12 15V3M8 7l4-4 4 4M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>');

/** Una foto: marco con sol y montañas. */
export const imageIcon = (): SVGSVGElement =>
  icon('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-9 9"/>');

export const cameraIcon = (): SVGSVGElement =>
  icon(
    '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="3.5"/>',
  );

/** Hoja con la esquina doblada y renglones: el PDF. */
export const documentIcon = (): SVGSVGElement =>
  icon('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>');

export const linkIcon = (): SVGSVGElement =>
  icon(
    '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  );

export const barChartIcon =(): SVGSVGElement => icon('<path d="M3 21h18M6 21v-7M12 21V4M18 21V10"/>');

export const volleyballIcon = (): SVGSVGElement =>
  icon(
    '<circle cx="12" cy="12" r="9"/><path d="M12 12a8 8 0 0 0 8 4M7.5 13.5A12 12 0 0 0 16 20M12 12a8 8 0 0 0-7.5 4.9M13 7.4A12 12 0 0 0 3.1 11.5M12 12a8 8 0 0 0-.5-8.9M15.5 15.1a12 12 0 0 0 1.4-10.6"/>',
  );

export const clockIcon = (): SVGSVGElement => icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');

/** Un aspa en un círculo: el fallo de saque. */
export const faultIcon = (): SVGSVGElement => icon('<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>');

export const closeIcon = (): SVGSVGElement => icon('<path d="m6 6 12 12M18 6 6 18"/>');

/** Flecha en círculo: la rotación de un equipo. */
export const rotationIcon = (): SVGSVGElement => icon('<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/>');

/** Cronómetro: la duración de un partido o de un set. */
export const stopwatchIcon = (): SVGSVGElement =>
  icon('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9.5 2h5M12 2v3"/>');

/** Flechas arriba y abajo; en horizontal se giran con CSS a izquierda y derecha. */
export const swapIcon = (): SVGSVGElement => icon('<path d="M8 20V4M4 8l4-4 4 4M16 4v16m-4-4 4 4 4-4"/>');

export const gearIcon = (): SVGSVGElement =>
  icon(
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  );

/** Esquinas hacia fuera y hacia dentro: pantalla completa y volver a la ventana. */
export const expandIcon = (): SVGSVGElement =>
  icon('<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>');

export const shrinkIcon = (): SVGSVGElement =>
  icon('<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>');

export const backIcon = (): SVGSVGElement => icon('<path d="m15 18-6-6 6-6"/>');

export const moonIcon = (): SVGSVGElement => icon('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>');

export const sunIcon = (): SVGSVGElement =>
  icon(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  );

export const arrowUpIcon = (): SVGSVGElement => icon('<path d="M12 19V5M6 11l6-6 6 6"/>');

/** Seis puntos, el asa para arrastrar. */
export const gripIcon = (): SVGSVGElement =>
  icon('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>');

export const arrowDownIcon = (): SVGSVGElement => icon('<path d="M12 5v14M6 13l6 6 6-6"/>');
