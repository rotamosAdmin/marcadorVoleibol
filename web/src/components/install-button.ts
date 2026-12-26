import type { InstallPrompt } from '../services/install-prompt';
import { element } from '../util/element';
import { downloadIcon } from './icons';

/** «Instalar» junto a la versión: solo se ve mientras el navegador ofrece instalar la web. */
export function createInstallButton(install: InstallPrompt): HTMLButtonElement {
  const button = element('button', { type: 'button', className: 'button button--plain install' }, downloadIcon(), 'Instalar');
  const render = () => {
    button.hidden = !install.available;
  };
  button.addEventListener('click', () => void install.install());
  // La portada se vuelve a crear al navegar: el aviso del navegador no debe seguir llamando a una vieja.
  const stop = install.onChange(() => (button.isConnected ? render() : stop()));
  render();
  return button;
}
