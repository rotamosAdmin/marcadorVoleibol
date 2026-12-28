// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { InstallPrompt } from '../services/install-prompt';
import { buttonNamed, installDialogs } from '../util/dom.testing';
import { createInstallButton } from './install-button';

installDialogs();

function fakePrompt(available: boolean, manual = false) {
  const listeners = new Set<() => void>();
  const state = {
    available,
    manual,
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    install: vi.fn(async () => undefined),
  };
  return { state: state as InstallPrompt & { available: boolean }, change: () => listeners.forEach((l) => l()), listeners };
}

describe('createInstallButton', () => {
  it('está oculto hasta que el navegador ofrece instalar', () => {
    const { state, change } = fakePrompt(false);
    const button = createInstallButton(state);
    document.body.append(button);
    expect(button.hidden).toBe(true);
    state.available = true;
    change();
    expect(button.hidden).toBe(false);
    expect(button.textContent).toBe('Instalar');
  });

  it('lleva un icono que no cambia su nombre', () => {
    const button = createInstallButton(fakePrompt(true).state);
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(button.textContent).toBe('Instalar');
  });

  it('se oculta al instalarse', () => {
    const { state, change } = fakePrompt(true);
    const button = createInstallButton(state);
    document.body.append(button);
    expect(button.hidden).toBe(false);
    state.available = false;
    change();
    expect(button.hidden).toBe(true);
  });

  it('al pulsarlo pide instalar', () => {
    const { state } = fakePrompt(true);
    const button = createInstallButton(state);
    button.click();
    expect(state.install).toHaveBeenCalledTimes(1);
  });

  it('a mano, al pulsarlo enseña los pasos; «Cerrar» los cierra y el botón sigue', async () => {
    const { state } = fakePrompt(true, true);
    const button = createInstallButton(state);
    document.body.replaceChildren(button);
    button.click();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.ariaLabel).toBe('Instalar');
    expect([...dialog.querySelectorAll('li')].map((step) => step.textContent?.trim())).toEqual([
      'Compartir',
      'Añadir a pantalla de inicio',
    ]);
    expect(dialog.querySelector('li svg')).not.toBeNull();
    expect(dialog.textContent).toContain('Los partidos anotados aquí no pasan a la app.');
    expect(state.install).not.toHaveBeenCalled();
    // jsdom no envía formularios `method="dialog"`: se cierra como lo hace el navegador con ese botón.
    dialog.close(buttonNamed(dialog, 'Cerrar').value);
    await vi.waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    expect(button.hidden).toBe(false);
  });

  it('un botón que ya no está en la página deja de escuchar', () => {
    const { state, change, listeners } = fakePrompt(true);
    createInstallButton(state);
    change();
    expect(listeners.size).toBe(0);
  });
});
