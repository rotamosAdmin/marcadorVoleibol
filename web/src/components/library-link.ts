import type { SponsorStore } from '../services/sponsor-store';
import { SPONSORS_HASH } from '../routes/routes';
import { element } from '../util/element';

/** Lo único del enlace que se toca: si se ve. */
export interface Revealable {
  hidden: boolean | string;
}

/**
 * Enlace «Patrocinadores» del inicio: solo se ve si la biblioteca tiene alguno. Con la biblioteca
 * vacía se llega a ella desde «Patrocinadores» de un proyecto. La consulta se hace al montar; como la
 * vista se rehace al volver al inicio, refleja las altas y bajas sin suscripción.
 */
export function createLibraryLink(sponsors: Pick<SponsorStore, 'list'>): HTMLAnchorElement {
  const link = element(
    'a',
    { className: 'button menu__library', href: SPONSORS_HASH, hidden: true },
    'Patrocinadores',
  );
  void revealIfAny(link, sponsors);
  return link;
}

/** Muestra el enlace si hay algún patrocinador; si no se puede leer la biblioteca, se queda oculto. */
export async function revealIfAny(link: Revealable, sponsors: Pick<SponsorStore, 'list'>): Promise<void> {
  try {
    link.hidden = (await sponsors.list()).length === 0;
  } catch (error) {
    console.error('No se ha podido leer la biblioteca de patrocinadores', error);
    link.hidden = true;
  }
}
