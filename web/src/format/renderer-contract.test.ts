// Lo que el estudio y el renderer deben saber igual (D2 de `coherencia-del-contrato`): si una constante
// cambia en uno solo, falla una prueba en vez de un vídeo. Se lee de `project_package.py`, como
// `safe-svg.test.ts` lo hace con `safe_svg.py`.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, VERSION_OF } from '../domain/package-format';
import { MAX_PIECE_SIDE } from '../domain/sponsor-pieces';

// Las pruebas se ejecutan desde `web/`.
const PACKAGE = readFileSync('../renderer/src/volleyscore_renderer/project_package.py', 'utf8');

function pythonNumber(name: string): number {
  const value = new RegExp(`^${name} = ([\\d_]+)`, 'm').exec(PACKAGE)?.[1];
  if (!value) throw new Error(`No se encuentra ${name} en project_package.py`);
  return Number(value.replaceAll('_', ''));
}

describe('contrato con el renderer', () => {
  it('la versión de esquema que escribe el estudio es la que lee el renderer', () => {
    expect(pythonNumber('SCHEMA_VERSION')).toBe(SCHEMA_VERSION);
  });

  it('la versión más baja que lee el renderer es la de los paquetes sin nada posterior', () => {
    expect(pythonNumber('MIN_SCHEMA_VERSION')).toBe(VERSION_OF.base);
  });

  it('el lado más grande de una pieza de patrocinio es el mismo', () => {
    expect(pythonNumber('_MAX_PIECE_SIDE')).toBe(MAX_PIECE_SIDE);
  });

  it('cada versión de esquema que escribe el estudio es una que lee el renderer', () => {
    expect(Math.max(...Object.values(VERSION_OF))).toBeLessThanOrEqual(pythonNumber('SCHEMA_VERSION'));
  });
});
