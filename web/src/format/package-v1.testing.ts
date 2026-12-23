// El paquete exportado por la versión 1 y lo que contiene: lo leen las pruebas del formato y las del
// almacenamiento del navegador.
import { readFile } from 'node:fs/promises';
import { expect } from 'vitest';
import type { Project, ScoreboardDesign } from '../domain/project';
import { sampleProject } from './sample-project.testing';


/** Exportado por la versión 1; no se regenera. */
export const packageV1 = async () => new Blob([await readFile('../fixtures/match-v1.zip')]);

/** Lo que contiene, con los valores de E8. */
export function expectedProjectV1(): Project {
  const project = sampleProject();
  const [first, second] = project.designs as [ScoreboardDesign, ScoreboardDesign];
  return {
    ...project,
    // La versión 1 no tenía tiempos muertos.
    events: project.events.filter(({ type }) => type !== 'timeout'),
    designs: [
      { ...first, position: position('top-left', 40, 40) },
      // Solo un equipo tiene nombre corto.
      { ...second, nameStyle: 'short', position: position('bottom-right', 40, 60) },
    ],
  };
}

function position(anchor: ScoreboardDesign['position']['anchor'], x: number, y: number) {
  return {
    anchor,
    offsetX: expect.closeTo(x / 19.2, 10) as number,
    offsetY: expect.closeTo(y / 10.8, 10) as number,
  };
}
