import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  adjustPixels,
  channelTables,
  hasAdjustments,
  NO_ADJUSTMENTS,
  readAdjustments,
  type ImageAdjustments,
} from './image-adjustments';

interface Case {
  readonly name: string;
  readonly adjustments: ImageAdjustments;
  readonly input: readonly (readonly [number, number, number])[];
  readonly expected: readonly (readonly [number, number, number])[];
}

/** Los mismos que comprueban las pruebas de Python. */
const cases = JSON.parse(await readFile('../fixtures/image-adjustments.json', 'utf-8')) as Case[];

it.each(cases.map((entry) => [entry.name, entry] as const))('caso compartido: %s', (_, { adjustments, input, expected }) => {
  const tables = channelTables(adjustments);
  expect(input.map(([y, u, v]) => [tables.y[y], tables.u[u], tables.v[v]])).toEqual(expected);
});

it('con todo a 0 no cambia ningún valor', () => {
  const identity = Uint8Array.from({ length: 256 }, (_, value) => value);
  expect(channelTables(NO_ADJUSTMENTS)).toEqual({ y: identity, u: identity, v: identity });
});

it('lo que falta o no vale se lee como 0', () => {
  expect(readAdjustments({ brightness: 30, contrast: 101, shadows: 1.5, saturation: '3' })).toEqual({
    ...NO_ADJUSTMENTS,
    brightness: 30,
  });
  for (const value of [undefined, null, 3, 'x']) expect(readAdjustments(value)).toEqual(NO_ADJUSTMENTS);
  expect(hasAdjustments(NO_ADJUSTMENTS)).toBe(false);
  expect(hasAdjustments({ ...NO_ADJUSTMENTS, temperature: -1 })).toBe(true);
});

describe('imagen de la pantalla', () => {
  const adjust = (color: readonly number[], adjustments: Partial<ImageAdjustments>, matrix = 'bt709' as const) => {
    const target = new Uint8ClampedArray(4);
    adjustPixels(new Uint8ClampedArray([...color, 255]), target, { ...NO_ADJUSTMENTS, ...adjustments }, matrix);
    return [...target];
  };

  it('sin ajustes es la original', () => {
    expect(adjust([3, 250, 17], {})).toEqual([3, 250, 17, 255]);
  });

  it('el brillo aclara un gris sin teñirlo', () => {
    const [r, g, b, a] = adjust([100, 100, 100], { brightness: 50 });
    expect(r).toBeGreaterThan(115);
    expect([g, b, a]).toEqual([r, r, 255]);
  });

  it('sin saturación queda gris y la temperatura sube el rojo y baja el azul', () => {
    const [r, g, b] = adjust([200, 80, 40], { saturation: -100 });
    expect([g, b]).toEqual([r, r]);
    const warm = adjust([128, 128, 128], { temperature: 100 });
    expect(warm[0]).toBeGreaterThan(135);
    expect(warm[2]).toBeLessThan(110);
  });

  // Los valores que da la misma cuenta hecha en las pruebas del renderer, con la matriz de la grabación.
  it('usa la matriz de la grabación', () => {
    const color = [192, 128, 64];
    const strong = { brightness: 40, contrast: 20, shadows: 30, saturation: 50, temperature: 30 };
    const target = new Uint8ClampedArray(4);
    adjustPixels(new Uint8ClampedArray([...color, 255]), target, strong, 'bt601');
    expect([...target]).not.toEqual(adjust(color, strong));
  });
});
