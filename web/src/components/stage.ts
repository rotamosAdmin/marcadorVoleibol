// Escenario (D6 de `apple-ios-ui-redesign`): fondo oscuro con cuadrícula de transparencia y una
// píldora que dice de dónde viene el partido. Lo usan la vista previa del diseño, el reproductor de
// «Marcador» y la vista previa de la presentación.
import { isStillLive } from '../domain/live-import';
import type { Project } from '../domain/project';
import { element } from '../util/element';

export interface Stage {
  readonly node: HTMLElement;
  /** Pone «EN DIRECTO» o «LOCAL» según el proyecto. */
  showSource(project: Project): void;
}

export function createStage(...content: Node[]): Stage {
  const pill = element('span', { className: 'pill stage__source' });
  const node = element('div', { className: 'stage theme-dark' }, pill, ...content);
  return {
    node,
    showSource(project) {
      const live = isStillLive(project);
      const text = live ? 'EN DIRECTO' : 'LOCAL';
      if (pill.textContent !== text) pill.textContent = text;
      pill.classList.toggle('pill--live', live);
      pill.title = live ? 'Importado de un partido en directo que aún no había terminado.' : '';
    },
  };
}
