/** El tema de anotar y seguir, elegido en cada dispositivo (D5). */
export type LiveTheme = 'light' | 'dark';

export interface LiveThemeStorage {
  /** Claro si no se ha elegido otro o no se puede leer. */
  load(): LiveTheme;
  /** Si no se puede guardar, la elección vale solo mientras no se salga de la pantalla. */
  save(theme: LiveTheme): void;
}

const KEY = 'volleyscore.live-theme';

/** En el navegador. */
export const browserLiveTheme: LiveThemeStorage = {
  load() {
    try {
      return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  },
  save(theme) {
    try {
      localStorage.setItem(KEY, theme);
    } catch (error) {
      console.error('No se ha podido guardar el tema', error);
    }
  },
};
