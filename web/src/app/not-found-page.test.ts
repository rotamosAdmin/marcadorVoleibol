import { readFileSync } from 'node:fs';
import { build, type Rollup } from 'vite';
import { describe, expect, it } from 'vitest';

const TOKENS = readFileSync('src/styles/tokens.css', 'utf8');
const NOT_FOUND_CSS = readFileSync('public/404.css', 'utf8');

/** Las declaraciones `--nombre: valor;` de un bloque de CSS, sin comentarios. */
function variables(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    map.set(match[1] ?? '', (match[2] ?? '').replace(/\s+/g, ' ').trim());
  }
  return map;
}

/** El cuerpo del primer bloque `selector { … }` de un texto (sin llaves anidadas). */
function blockAfter(css: string, opening: string): string {
  const start = css.indexOf(opening);
  expect(start, `no se encuentra «${opening}»`).toBeGreaterThanOrEqual(0);
  const from = start + opening.length;
  return css.slice(from, css.indexOf('}', from));
}

describe('404.css', () => {
  const light = variables(blockAfter(NOT_FOUND_CSS, ':root {'));
  const dark = variables(blockAfter(NOT_FOUND_CSS, '@media (prefers-color-scheme: dark) {\n  :root {'));
  const tokensLight = variables(blockAfter(TOKENS, ':root {'));
  const tokensDark = variables(blockAfter(TOKENS, '@media (prefers-color-scheme: dark) {\n  :root {'));

  it('copia en claro los valores de tokens.css', () => {
    expect(light.size).toBeGreaterThan(10);
    for (const [name, value] of light) expect(tokensLight.get(name), name).toBe(value);
  });

  it('copia en oscuro los valores de tokens.css', () => {
    expect(dark.size).toBeGreaterThan(4);
    for (const [name, value] of dark) expect(tokensDark.get(name), name).toBe(value);
  });

  it('no usa ninguna variable que no defina', () => {
    const defined = new Set(light.keys());
    for (const match of NOT_FOUND_CSS.matchAll(/var\((--[\w-]+)\)/g)) {
      expect(defined.has(match[1] ?? ''), match[1]).toBe(true);
    }
  });

  it('no tiene scripts ni estilos en línea en la página', () => {
    const html = readFileSync('404.html', 'utf8');
    expect(html).not.toMatch(/<script|<style|\sstyle=/);
  });
});

describe('dist/404.html', () => {
  it('lleva la redirección a la portada y solo enlaza rutas absolutas', async () => {
    const result = (await build({ logLevel: 'silent', build: { write: false } })) as Rollup.RollupOutput | Rollup.RollupOutput[];
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((entry) => entry.output);
    const page = outputs.find((file) => file.fileName === '404.html');
    expect(page?.type).toBe('asset');
    const html = String((page as Rollup.OutputAsset).source);

    expect(html).toContain('<meta http-equiv="refresh" content="5; url=/" />');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain('Ir a la portada');
    const links = [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((match) => match[1] ?? '');
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link, link).toMatch(/^\//);
    // Todo lo que enlaza está en `public/` o es la propia portada.
    expect(links.filter((link) => link !== '/').sort()).toEqual(['/404.css', '/apple-touch-icon.png', '/apple-touch-icon.png', '/favicon.png']);
  }, 30_000);
});
