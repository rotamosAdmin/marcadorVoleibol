// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { InstallPrompt } from '../services/install-prompt';
import { createInstallButton } from './install-button';

function fakePrompt(available: boolean) {
  const listeners = new Set<() => void>();
  const state = {
    available,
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

  it('un botón que ya no está en la página deja de escuchar', () => {
    const { state, change, listeners } = fakePrompt(true);
    createInstallButton(state);
    change();
    expect(listeners.size).toBe(0);
  });
});
