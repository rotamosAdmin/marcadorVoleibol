import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserLiveTheme } from './live-theme';

const { load: loadLiveTheme, save: saveLiveTheme } = browserLiveTheme;

const memory = () => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
};

describe('tema de anotar y seguir', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('es claro mientras no se elija otro', () => {
    vi.stubGlobal('localStorage', memory());
    expect(loadLiveTheme()).toBe('light');
  });

  it('recuerda la elección', () => {
    vi.stubGlobal('localStorage', memory());
    saveLiveTheme('dark');
    expect(loadLiveTheme()).toBe('dark');
    saveLiveTheme('light');
    expect(loadLiveTheme()).toBe('light');
  });

  it('sin almacenamiento, sigue en claro y no falla', () => {
    const fail = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => saveLiveTheme('dark')).not.toThrow();
    expect(loadLiveTheme()).toBe('light');
  });
});
