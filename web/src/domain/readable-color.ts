/** Contraste mínimo de WCAG AA para texto. */
export const MIN_TEXT_CONTRAST = 4.5;

type Rgb = readonly [number, number, number];

function parseHex(color: string): Rgb | null {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!match) return null;
  return [parseInt(match[1]!, 16), parseInt(match[2]!, 16), parseInt(match[3]!, 16)];
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function ratio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const toHex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

/** Blanco o negro, el que mejor se lee sobre un color `#rrggbb`. */
export function readableTextColor(background: string): '#000000' | '#ffffff' {
  const rgb = parseHex(background);
  if (!rgb) return '#ffffff';
  // Contraste con el blanco, (1.05) / (L + 0.05), frente al contraste con el negro, (L + 0.05) / 0.05.
  return luminance(rgb) > 0.179 ? '#000000' : '#ffffff';
}

/**
 * El texto legible sobre `background` mezclado hacia él hasta quedarse en el contraste mínimo: se ve
 * más tenue que el texto normal y se sigue leyendo, con cualquier color de equipo. Un color que no es
 * `#rrggbb` da el blanco, como `readableTextColor`.
 */
export function mutedTextColor(background: string, minimum: number = MIN_TEXT_CONTRAST): string {
  const rgb = parseHex(background);
  const text = readableTextColor(background);
  if (!rgb) return text;
  const full = parseHex(text)!;
  const mix = (amount: number): Rgb =>
    [0, 1, 2].map((index) => full[index]! + (rgb[index]! - full[index]!) * amount) as unknown as Rgb;
  // Con un pequeño margen para que el redondeo a enteros no deje el contraste por debajo.
  const target = minimum + 0.05;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;
    if (ratio(mix(middle), rgb) >= target) low = middle;
    else high = middle;
  }
  return toHex(mix(low));
}

/** Contraste entre dos colores `#rrggbb`; 1 si alguno no lo es. */
export function contrastRatio(a: string, b: string): number {
  const first = parseHex(a);
  const second = parseHex(b);
  return first && second ? ratio(first, second) : 1;
}
