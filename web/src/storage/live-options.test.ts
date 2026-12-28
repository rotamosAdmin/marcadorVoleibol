// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browserLiveOptions, DEFAULT_LIVE_OPTIONS, type LiveOptions } from './live-options';

describe('opciones de anotar en el dispositivo', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('sin elegir nada: «Fallo de saque», la rotación con botón y la del local', () => {
    expect(browserLiveOptions.load()).toEqual({ serviceError: true, rotationView: 'button', rotationTeam: 'A' });
  });

  it.each<LiveOptions>([
    { serviceError: false, rotationView: 'always', rotationTeam: 'B' },
    { serviceError: true, rotationView: 'button', rotationTeam: null },
    DEFAULT_LIVE_OPTIONS,
  ])('recuerda la elección: %o', (chosen) => {
    browserLiveOptions.save(chosen);
    expect(browserLiveOptions.load()).toEqual(chosen);
  });

  it('sin almacenamiento se ve y guardar no falla', () => {
    const fail = () => {
      throw new Error('bloqueado');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(browserLiveOptions.load()).toEqual(DEFAULT_LIVE_OPTIONS);
    expect(() => browserLiveOptions.save(DEFAULT_LIVE_OPTIONS)).not.toThrow();
  });
});
