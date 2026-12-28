// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browserLiveOptions } from './live-options';

describe('opciones de anotar en el dispositivo', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('«Fallo de saque» se ve si no se ha elegido otra cosa', () => {
    expect(browserLiveOptions.load()).toEqual({ serviceError: true });
  });

  it('recuerda la elección', () => {
    browserLiveOptions.save({ serviceError: false });
    expect(browserLiveOptions.load()).toEqual({ serviceError: false });
    browserLiveOptions.save({ serviceError: true });
    expect(browserLiveOptions.load()).toEqual({ serviceError: true });
  });

  it('sin almacenamiento se ve y guardar no falla', () => {
    const fail = () => {
      throw new Error('bloqueado');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(browserLiveOptions.load()).toEqual({ serviceError: true });
    expect(() => browserLiveOptions.save({ serviceError: false })).not.toThrow();
  });
});
