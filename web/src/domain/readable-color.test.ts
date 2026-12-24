import { describe, expect, it } from 'vitest';
import { contrastRatio, MIN_TEXT_CONTRAST, mutedTextColor, readableTextColor } from './readable-color';

describe('color de texto legible', () => {
  it.each([
    ['#ffffff', '#000000'],
    ['#f59e0b', '#000000'],
    ['#facc15', '#000000'],
    ['#000000', '#ffffff'],
    ['#1d4ed8', '#ffffff'],
    ['#b91c1c', '#ffffff'],
    ['#0f172a', '#ffffff'],
  ])('sobre %s se usa %s', (background, text) => {
    expect(readableTextColor(background)).toBe(text);
  });

  it('con un color que no es #rrggbb usa blanco', () => {
    expect(readableTextColor('rojo')).toBe('#ffffff');
  });
});

/** Colores de equipo extremos: los del selector, los puros, los grises medios y los más claros y oscuros. */
const EXTREME = [
  '#ffffff', '#000000', '#ffff00', '#00ffff', '#ff00ff', '#ff0000', '#00ff00', '#0000ff',
  '#777777', '#767676', '#808080', '#7f7f7f', '#f5f5f5', '#0a0a0a', '#facc15', '#1d4ed8', '#b91c1c', '#99afed',
];

describe('texto tenue sobre un color de equipo', () => {
  it.each(EXTREME)('sobre %s mantiene el contraste mínimo', (background) => {
    const muted = mutedTextColor(background);
    expect(muted).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(muted, background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it('con cualquier color de la rejilla de 32 en 32 mantiene el contraste mínimo', () => {
    const levels = [0, 32, 64, 96, 128, 160, 192, 224, 255];
    for (const r of levels) for (const g of levels) for (const b of levels) {
      const background = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      expect(contrastRatio(mutedTextColor(background), background), background).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
  });

  it('se ve más tenue que el texto normal cuando hay margen', () => {
    expect(mutedTextColor('#1d4ed8')).not.toBe('#ffffff');
    expect(mutedTextColor('#ffffff')).not.toBe('#000000');
  });

  it('con un color que no es #rrggbb usa blanco', () => {
    expect(mutedTextColor('rojo')).toBe('#ffffff');
  });
});
