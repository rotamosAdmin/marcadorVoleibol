import {
  assignShortcut,
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  type ShortcutAction,
  type Shortcuts,
} from '../domain/shortcuts';
import { element } from '../util/element';

/** Configuración de los atajos. `onChange` devuelve si se han podido guardar. */
export function createShortcutSettings(
  initial: Shortcuts,
  onChange: (shortcuts: Shortcuts) => Promise<boolean>,
): HTMLElement {
  let shortcuts = initial;
  let waiting: ShortcutAction | null = null;
  const error = element('p', { className: 'error', role: 'alert' });

  const rows = SHORTCUT_ACTIONS.map(({ id, label }) => {
    const button = element('button', { type: 'button', className: 'button button--tinted' });
    button.addEventListener('click', () => {
      waiting = id;
      error.textContent = '';
      show();
    });
    button.addEventListener('blur', () => {
      if (waiting !== id) return;
      waiting = null;
      show();
    });
    button.addEventListener('keydown', (event) => {
      if (waiting !== id || event.key === 'Tab') return;
      if (['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Escape') {
        waiting = null;
        error.textContent = '';
        show();
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey) {
        error.textContent = 'Pulsa una sola tecla, sin Ctrl, Alt ni Windows.';
        return;
      }
      const result = assignShortcut(shortcuts, id, event.key);
      if (result.ok) apply(result.shortcuts);
      else error.textContent = result.error;
    });
    return { id, label, button };
  });

  const reset = element('button', { type: 'button', className: 'button button--tinted' }, 'Restablecer');
  reset.addEventListener('click', () => apply(DEFAULT_SHORTCUTS));

  const apply = (changed: Shortcuts) => {
    waiting = null;
    shortcuts = changed;
    error.textContent = '';
    show();
    void onChange(changed).then((saved) => {
      if (!saved) error.textContent = 'No se han podido guardar los atajos; se perderán al salir.';
    });
  };

  const show = () => {
    for (const { id, label, button } of rows) {
      const text = waiting === id ? 'Pulsa una tecla…' : shortcuts[id].toUpperCase() || 'Sin tecla';
      button.textContent = text;
      button.ariaLabel = `${label}: ${text}`;
    }
  };
  show();

  return element(
    'details',
    { className: 'card shortcut-settings' },
    element('summary', {}, 'Atajos de teclado'),
    element('p', { className: 'muted' }, 'Pulsa un botón y después la tecla nueva. Esc cancela.'),
    ...rows.map(({ label, button }) =>
      element('div', { className: 'shortcut' }, element('span', {}, label), button),
    ),
    error,
    element('div', { className: 'actions' }, reset),
  );
}
