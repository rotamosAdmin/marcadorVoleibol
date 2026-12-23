import { APP_VERSION, versionLabel } from '../domain/app-info';
import type { Desktop } from '../services/desktop';
import { element } from '../util/element';

/** La versión, al pie de la portada y de los partidos disputados. */
export function createVersionLine(desktop: Desktop | null): HTMLElement {
  // En un navegador no hay fecha de versión: solo la versión. En el programa, la fecha llega después.
  const about = element('p', { className: 'muted version' }, versionLabel(APP_VERSION, undefined));
  void desktop?.appInfo().then(
    ({ version, date }) => {
      about.textContent = versionLabel(version, date);
    },
    (error) => console.error('No se ha podido leer la versión', error),
  );
  return about;
}
