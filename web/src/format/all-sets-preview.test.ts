// «Jugar todos los sets»: lo que muestra la vista previa del diseñador en cada momento del proyecto.
import { describe, expect, it } from 'vitest';
import { replay } from '../domain/match-state';
import { scoreboardState } from '../domain/scoreboard-svg';
import { allSetsProject } from './sample-project.testing';

describe('vista previa del diseñador con todos los sets', () => {
  it('el letrero solo sale con el punto que gana el último set', () => {
    const project = allSetsProject();
    const moments = replay(project).map(({ event, state }) => [
      event.type,
      scoreboardState(project, state).matchEnd,
    ]);
    // Inicio del set 2, punto que da el ganador (sin letrero), cierre, inicio del set 3, último punto y cierre.
    expect(moments).toEqual([
      ['set_start', null],
      ['point', null],
      ['set_end', null],
      ['set_start', null],
      ['point', 'A'],
      ['set_end', 'A'],
    ]);
  });
});
