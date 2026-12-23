import type { LiveTheme, LiveThemeStorage } from '../storage/live-theme';
import { element } from '../util/element';
import { moonIcon, sunIcon } from './icons';

/**
 * Pone el tema de anotar y seguir (D5) y devuelve el botón que lo cambia. La clase va en `<html>`,
 * para que la sigan el fondo de la ventana y los diálogos, y se quita al salir de la pantalla. `storage`
 * guarda la elección.
 */
export function createLiveThemeToggle(storage: LiveThemeStorage, signal: AbortSignal): HTMLButtonElement {
  const page = document.documentElement;
  const button = element('button', { type: 'button', className: 'button button--plain live-theme' });
  const apply = (theme: LiveTheme) => {
    page.classList.toggle('theme-light', theme === 'light');
    page.classList.toggle('theme-dark', theme === 'dark');
    // El icono es el tema al que se pasa.
    button.ariaLabel = theme === 'light' ? 'Pasar a oscuro' : 'Pasar a claro';
    button.replaceChildren(theme === 'light' ? moonIcon() : sunIcon());
  };
  let theme = storage.load();
  apply(theme);
  button.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    storage.save(theme);
    apply(theme);
  });
  signal.addEventListener('abort', () => page.classList.remove('theme-light', 'theme-dark'));
  return button;
}
