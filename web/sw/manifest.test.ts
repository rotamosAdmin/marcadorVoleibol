import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Icon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

describe('manifest.webmanifest de dist/', () => {
  it('es JSON válido con los campos de D1, y sus iconos existen', () => {
    // Vite copia `public/` tal cual a `dist/`: lo que hay en `public/` es lo que se publica.
    const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf-8')) as Record<string, unknown> & { icons: Icon[] };
    expect(manifest).toMatchObject({
      name: 'Marcador',
      short_name: 'Marcador',
      lang: 'es',
      start_url: '/',
      scope: '/',
      display: 'standalone',
    });
    for (const color of [manifest.background_color, manifest.theme_color]) expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png');
      const png = readFileSync(new URL(`../public/${icon.src}`, import.meta.url));
      const [side] = icon.sizes.split('x').map(Number);
      // Cabecera PNG: ancho y alto en los bytes 16 a 23.
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([side, side]);
    }
  });

  it('index.html lo enlaza con theme-color', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
    expect(html).toContain('<link rel="manifest" href="./manifest.webmanifest" />');
    const theme = /<meta name="theme-color" content="(#[0-9a-f]{6})"/i.exec(html)?.[1];
    const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf-8')) as {
      theme_color: string;
    };
    expect(theme).toBe(manifest.theme_color);
  });
});
