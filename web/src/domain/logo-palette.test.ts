import { describe, expect, it } from 'vitest';
import { logoPalette, PALETTE_SIZE } from './logo-palette';
import { image, insideShield, noisy, rgba, TRANSPARENT } from './logo-palette.testing';
import { deltaE, hexToOklab } from './oklab';

const near = (expected: string) => ({
  asymmetricMatch: (actual: string) => deltaE(hexToOklab(actual), hexToOklab(expected)) < 0.1,
  toString: () => `cerca de ${expected}`,
});

const RED = rgba('#c8102e');
const YELLOW = rgba('#ffcd00');
const BLUE = rgba('#0033a0');
const WHITE = rgba('#ffffff');
const BLACK = rgba('#000000');

describe('paleta del escudo', () => {
  it('rojo con detalles amarillos sobre transparente: rojo y amarillo', () => {
    const logo = image(256, (x, y) => {
      if (Math.hypot(x - 0.5, y - 0.5) > 0.45) return TRANSPARENT;
      return Math.abs(y - 0.5) < 0.08 ? YELLOW : RED;
    });

    expect(logoPalette(logo)).toEqual([near('#c8102e'), near('#ffcd00')]);
  });

  it('azul en un JPEG de fondo blanco: el blanco del borde no cuenta', () => {
    const logo = image(300, (x, y) => noisy(Math.hypot(x - 0.5, y - 0.5) < 0.3 ? BLUE : WHITE, x, y));

    const palette = logoPalette(logo);

    expect(palette[0]).toEqual(near('#0033a0'));
    expect(palette).not.toContainEqual(near('#ffffff'));
  });

  it('en blanco y negro sigue teniendo blanco', () => {
    const logo = image(128, (x, y) => {
      if (insideShield(x, y) < 0.5) return TRANSPARENT;
      return x > 0.4 && x < 0.6 ? WHITE : BLACK;
    });

    expect(logoPalette(logo)).toEqual([near('#000000'), near('#ffffff')]);
  });

  it('un escudo todo blanco sobre su fondo blanco no se queda sin colores', () => {
    expect(logoPalette(image(64, () => WHITE))).toEqual(['#ffffff']);
  });

  it('una franja roja pequeña adelanta a un gris grande', () => {
    const logo = image(100, (x) => (x < 0.3 ? RED : rgba('#808080')));

    expect(logoPalette(logo)[0]).toEqual(near('#c8102e'));
  });

  it('un degradado da como mucho seis colores, siempre los mismos', () => {
    const logo = image(512, (x, y) => [Math.round(x * 255), Math.round(y * 255), 128, 255]);

    const palette = logoPalette(logo);

    expect(palette.length).toBeGreaterThan(1);
    expect(palette.length).toBeLessThanOrEqual(PALETTE_SIZE);
    expect(logoPalette(logo)).toEqual(palette);
  });

  it('sin píxeles opacos, vacía', () => {
    expect(logoPalette(image(32, () => rgba('#ff0000', 40)))).toEqual([]);
    expect(logoPalette({ width: 0, height: 0, data: [] })).toEqual([]);
  });

  it('una imagen alargada también se reduce y se cuenta', () => {
    const logo = image(400, (x) => (x < 0.5 ? RED : BLUE), 40);

    expect(logoPalette(logo)).toHaveLength(2);
  });

  describe('escudos con silueta, borde suavizado y ruido', () => {
    const shield = (fill: (x: number, y: number) => readonly [number, number, number, number], background = TRANSPARENT) =>
      image(512, (x, y) => {
        const inside = insideShield(x, y);
        const color = fill(x, y);
        if (background[3] === 0) return noisy([color[0], color[1], color[2], Math.round(inside * 255)], x, y);
        const mix = (channel: number) => Math.round(color[channel]! * inside + background[channel]! * (1 - inside));
        return noisy([mix(0), mix(1), mix(2), 255], x, y);
      });

    it.each([
      ['rayas rojas y blancas', shield((x) => (Math.floor(x * 10) % 2 ? WHITE : RED)), '#c8102e', '#ffffff'],
      ['azul marino con celeste', shield((x) => (x < 0.5 ? rgba('#0b1f4b') : rgba('#6cace4'))), '#6cace4', '#0b1f4b'],
      ['negro con franja amarilla, fondo blanco', shield((_, y) => (y > 0.3 && y < 0.45 ? YELLOW : BLACK), WHITE), '#000000', '#ffcd00'],
      ['morado y blanco sobre gris', shield((x, y) => (x + y < 1 ? rgba('#5b2c83') : WHITE), rgba('#d0d0d0')), '#5b2c83', '#ffffff'],
    ])('%s', (_, logo, first, second) => {
      const palette = logoPalette(logo);
      expect(palette.slice(0, 2)).toEqual([near(first), near(second)]);
      expect(logoPalette(logo)).toEqual(palette);
    });
  });

  it('con fondo blanco, el blanco del escudo se pierde, pero el verde sigue de principal', () => {
    // Riesgo aceptado (C1): el fondo y el blanco del escudo son el mismo color.
    const logo = image(512, (x, y) => {
      const inside = insideShield(x, y) > 0.5;
      return noisy(inside && Math.abs(y - 0.4) >= 0.06 ? rgba('#00843d') : WHITE, x, y);
    });

    expect(logoPalette(logo)[0]).toEqual(near('#00843d'));
  });

  it('calcula la paleta de un escudo de 1024 px', () => {
    // Sin aserción de tiempo: dependía del reloj y fallaba en un equipo cargado (D2 de `pruebas-de-pantallas`).
    const logo = image(1024, (x, y) => noisy(insideShield(x, y) > 0.5 ? (x < 0.5 ? RED : YELLOW) : WHITE, x, y));

    expect(logoPalette(logo).slice(0, 2)).toEqual(expect.arrayContaining([near('#c8102e'), near('#ffcd00')]));
  });
});
