import { describe, expect, it, vi } from 'vitest';
import { createInstallPrompt, type InstallHost } from './install-prompt';

class FakeHost implements InstallHost {
  private readonly target = new EventTarget();
  constructor(
    private readonly standalone = false,
    private readonly ios = false,
  ) {}
  addEventListener(type: 'beforeinstallprompt' | 'appinstalled', listener: (event: Event) => void) {
    this.target.addEventListener(type, listener);
  }
  isStandalone() {
    return this.standalone;
  }
  isIos() {
    return this.ios;
  }
  /** El navegador ofrece instalar. */
  offer(prompt = vi.fn(async () => ({ outcome: 'accepted' }))) {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
    this.target.dispatchEvent(event);
    return { event, prompt };
  }
  installed() {
    this.target.dispatchEvent(new Event('appinstalled'));
  }
}

describe('createInstallPrompt', () => {
  it('no está disponible hasta que el navegador lo ofrece', () => {
    const host = new FakeHost();
    const install = createInstallPrompt(host);
    expect(install.available).toBe(false);
    host.offer();
    expect(install.available).toBe(true);
  });

  it('avisa a quien escucha y se puede dejar de escuchar', () => {
    const host = new FakeHost();
    const install = createInstallPrompt(host);
    const listener = vi.fn();
    const stop = install.onChange(listener);
    host.offer();
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    host.installed();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('evita la invitación del navegador y la lanza al instalar', async () => {
    const host = new FakeHost();
    const install = createInstallPrompt(host);
    const { event, prompt } = host.offer();
    expect(event.defaultPrevented).toBe(true);
    await install.install();
    expect(prompt).toHaveBeenCalledTimes(1);
    // El evento solo vale una vez.
    expect(install.available).toBe(false);
    await install.install();
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it('desaparece tras instalarse', () => {
    const host = new FakeHost();
    const install = createInstallPrompt(host);
    host.offer();
    host.installed();
    expect(install.available).toBe(false);
  });

  it('no aparece si ya está instalada', () => {
    const host = new FakeHost(true);
    const install = createInstallPrompt(host);
    host.offer();
    expect(install.available).toBe(false);
  });

  it('en iOS sin instalar está disponible sin que el navegador lo ofrezca, y es a mano', () => {
    const install = createInstallPrompt(new FakeHost(false, true));
    expect(install.available).toBe(true);
    expect(install.manual).toBe(true);
  });

  it('en iOS instalada no aparece', () => {
    const install = createInstallPrompt(new FakeHost(true, true));
    expect(install.available).toBe(false);
    expect(install.manual).toBe(false);
  });

  it('sin iOS no es a mano, tampoco cuando el navegador lo ofrece', () => {
    const host = new FakeHost();
    const install = createInstallPrompt(host);
    expect(install.manual).toBe(false);
    host.offer();
    expect(install.manual).toBe(false);
  });

  it('un fallo al ofrecer no rompe nada', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const host = new FakeHost();
    const install = createInstallPrompt(host);
    host.offer(vi.fn(async () => Promise.reject(new Error('no'))));
    await expect(install.install()).resolves.toBeUndefined();
    error.mockRestore();
  });
});
