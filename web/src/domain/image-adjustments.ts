// Luz y color de la grabación: la misma fórmula que `renderer/src/volleyscore_renderer/image_adjustments.py`,
// para verla en la pantalla sin llamar a FFmpeg (D2 y D4 de `ajustes-de-imagen`). Los casos de
// `fixtures/image-adjustments.json` son comunes: si cambia una, cambia la otra.

/** Enteros de −100 a 100; 0 es no tocar. */
export interface ImageAdjustments {
  readonly brightness: number;
  readonly contrast: number;
  readonly shadows: number;
  readonly saturation: number;
  readonly temperature: number;
}

export const ADJUSTMENT_LIMIT = 100;

/** En el orden en que se muestran. */
export const ADJUSTMENT_NAMES = ['brightness', 'contrast', 'shadows', 'saturation', 'temperature'] as const;

export const NO_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  shadows: 0,
  saturation: 0,
  temperature: 0,
};

/** Si cambian algo. */
export function hasAdjustments(adjustments: ImageAdjustments): boolean {
  return ADJUSTMENT_NAMES.some((name) => adjustments[name] !== 0);
}

/** De lo guardado: lo que falte o no valga es 0 (D7). */
export function readAdjustments(value: unknown): ImageAdjustments {
  if (typeof value !== 'object' || value === null) return NO_ADJUSTMENTS;
  const saved = value as Record<string, unknown>;
  const read = (name: (typeof ADJUSTMENT_NAMES)[number]) => {
    const number = saved[name];
    return typeof number === 'number' && Number.isInteger(number) && Math.abs(number) <= ADJUSTMENT_LIMIT
      ? number
      : 0;
  };
  return {
    brightness: read('brightness'),
    contrast: read('contrast'),
    shadows: read('shadows'),
    saturation: read('saturation'),
    temperature: read('temperature'),
  };
}

// Hasta dónde llega cada uno en su límite.
const BRIGHTNESS_STOPS = 0.8;
const SHADOWS_UP = 2;
const SHADOWS_DOWN = 0.9;
const CONTRAST_GAIN = 0.5;
const TEMPERATURE_U = -12;
const TEMPERATURE_V = 8;
// Rango limitado.
const BLACK = 16;
const WHITE = 235;
const COLOR_MIN = 16;
const COLOR_MAX = 240;
const GRAY = 128;

/** Lo que pasa a ser cada uno de los 256 valores de cada canal. */
export interface ChannelTables {
  readonly y: Uint8Array;
  readonly u: Uint8Array;
  readonly v: Uint8Array;
}

export function channelTables(adjustments: ImageAdjustments): ChannelTables {
  const shadowsAmount = adjustments.shadows / ADJUSTMENT_LIMIT;
  const temperature = adjustments.temperature / ADJUSTMENT_LIMIT;
  const power = 2 ** -((BRIGHTNESS_STOPS * adjustments.brightness) / ADJUSTMENT_LIMIT);
  // Con estos límites la curva nunca se invierte.
  const shadows = shadowsAmount * (shadowsAmount > 0 ? SHADOWS_UP : SHADOWS_DOWN);
  const contrast = 1 + (CONTRAST_GAIN * adjustments.contrast) / ADJUSTMENT_LIMIT;
  const saturation = 1 + adjustments.saturation / ADJUSTMENT_LIMIT;
  const changesLight = adjustments.brightness !== 0 || adjustments.contrast !== 0 || adjustments.shadows !== 0;
  const changesColor = adjustments.saturation !== 0 || adjustments.temperature !== 0;

  const table = (value: (input: number) => number) => Uint8Array.from({ length: 256 }, (_, input) => value(input));
  const color = (shift: number) =>
    table((value) =>
      changesColor ? round(clip(GRAY + (value - GRAY) * saturation + shift, COLOR_MIN, COLOR_MAX)) : value,
    );
  return {
    y: table((value) => {
      if (!changesLight) return value;
      let light = (clip(value, BLACK, WHITE) - BLACK) / (WHITE - BLACK);
      light = light ** power;
      light += shadows * light * (1 - light) ** 3;
      light = clip(0.5 + (light - 0.5) * contrast, 0, 1);
      return round(BLACK + (WHITE - BLACK) * light);
    }),
    u: color(TEMPERATURE_U * temperature),
    v: color(TEMPERATURE_V * temperature),
  };
}

/** La de la grabación, que dice Python: el mismo color tiene otros valores en cada una. */
export type ColorMatrix = 'bt601' | 'bt709' | 'bt2020';

/** Pesos del rojo y del azul en la luz. */
const WEIGHTS: Record<ColorMatrix, readonly [red: number, blue: number]> = {
  bt601: [0.299, 0.114],
  bt709: [0.2126, 0.0722],
  bt2020: [0.2627, 0.0593],
};

/**
 * Una imagen RGBA con los ajustes: cada píxel pasa a los canales de la grabación, por las tablas y
 * vuelta. `source` no se toca; el resultado va en `target`, del mismo tamaño.
 */
export function adjustPixels(
  source: Uint8ClampedArray,
  target: Uint8ClampedArray,
  adjustments: ImageAdjustments,
  matrix: ColorMatrix,
): void {
  // Sin ajustes, la original: la ida y vuelta redondearía.
  if (!hasAdjustments(adjustments)) {
    target.set(source);
    return;
  }
  const tables = channelTables(adjustments);
  const [kr, kb] = WEIGHTS[matrix];
  const kg = 1 - kr - kb;
  const blueScale = 2 - 2 * kb;
  const redScale = 2 - 2 * kr;
  for (let at = 0; at < source.length; at += 4) {
    const r = source[at]! / 255;
    const g = source[at + 1]! / 255;
    const b = source[at + 2]! / 255;
    const luma = kr * r + kg * g + kb * b;
    const y = tables.y[round(BLACK + (WHITE - BLACK) * luma)]!;
    const u = tables.u[round(GRAY + (224 * (b - luma)) / blueScale)]!;
    const v = tables.v[round(GRAY + (224 * (r - luma)) / redScale)]!;
    const newLuma = (y - BLACK) / (WHITE - BLACK);
    const red = newLuma + ((v - GRAY) / 224) * redScale;
    const blue = newLuma + ((u - GRAY) / 224) * blueScale;
    // `Uint8ClampedArray` redondea y recorta a 0-255.
    target[at] = red * 255;
    target[at + 1] = ((newLuma - kr * red - kb * blue) / kg) * 255;
    target[at + 2] = blue * 255;
    target[at + 3] = source[at + 3]!;
  }
}

function clip(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/** Las mitades hacia arriba, como en FFmpeg y en Python. */
function round(value: number): number {
  return Math.floor(value + 0.5);
}
