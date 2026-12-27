import type { InstallPrompt } from '../services/install-prompt';
import { element } from '../util/element';
import { choiceDialog } from './choice-dialog';
import { downloadIcon, shareUpIcon } from './icons';

/** En iPhone y iPad no se puede instalar desde la web: se dice cómo. */
function showInstallSteps(): void {
  const steps = element(
    'ol',
    {},
    element('li', {}, 'Compartir ', shareUpIcon()),
    element('li', {}, 'Añadir a pantalla de inicio'),
  );
  const note = element('p', {}, 'Los partidos anotados aquí no pasan a la app.');
  void choiceDialog([steps, note], [], { title: 'Instalar', cancelLabel: 'Cerrar' });
}

/** «Instalar» junto a la versión: solo se ve si se puede instalar la web. */
export function createInstallButton(install: InstallPrompt): HTMLButtonElement {
  const button = element('button', { type: 'button', className: 'button button--plain install' }, downloadIcon(), 'Instalar');
  const render = () => {
    button.hidden = !install.available;
  };
  button.addEventListener('click', () => {
    if (install.manual) showInstallSteps();
    else void install.install();
  });
  // La portada se vuelve a crear al navegar: el aviso del navegador no debe seguir llamando a una vieja.
  const stop = install.onChange(() => (button.isConnected ? render() : stop()));
  render();
  return button;
}
