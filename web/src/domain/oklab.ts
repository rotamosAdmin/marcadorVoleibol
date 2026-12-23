// Color en OKLab (Björn Ottosson, 2020): perceptualmente uniforme, de modo que la distancia euclídea
// (ΔE_OK) se parece a lo distintos que ve el ojo dos colores. Base de `colores-desde-el-escudo`.

/** `l` de 0 (negro) a 1 (blanco); `a` y `b`, aproximadamente de −0,4 a 0,4. */
export interface Oklab {
  readonly l: number;
  readonly a: number;
  readonly b: number;
}

const toLinear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

const toGamma = (channel: number) =>
  channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;

/** Canales sRGB de 0 a 255. */
export function rgbToOklab(r: number, g: number, b: number): Oklab {
  const [lr, lg, lb] = [r, g, b].map((channel) => toLinear(channel / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Canales sRGB de 0 a 255, recortados a la gama (sin redondear). */
function oklabToRgb({ l, a, b }: Oklab): [number, number, number] {
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return linear.map((channel) => Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, channel))))) * 255) as [
    number,
    number,
    number,
  ];
}

/** `#rrggbb` o `#rgb`; un texto que no lo es se toma como negro. */
export function hexToOklab(hex: string): Oklab {
  let digits = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(digits)) digits = [...digits].map((digit) => digit + digit).join('');
  if (!/^[0-9a-f]{6}$/i.test(digits)) digits = '000000';
  const [r, g, b] = [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16)) as [
    number,
    number,
    number,
  ];
  return rgbToOklab(r, g, b);
}

/** `#rrggbb` en minúsculas; lo que cae fuera de sRGB se recorta. */
export function oklabToHex(color: Oklab): string {
  return `#${oklabToRgb(color)
    .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** ΔE_OK: distancia euclídea en OKLab. */
export function deltaE(first: Oklab, second: Oklab): number {
  return Math.hypot(first.l - second.l, first.a - second.a, first.b - second.b);
}

/** Saturación percibida: la distancia al eje de los grises. */
export function chroma({ a, b }: Oklab): number {
  return Math.hypot(a, b);
}
