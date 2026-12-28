// Constantes de la aplicación. Sin dependencias de la interfaz ni del navegador.
import { PUBLIC_WEB_URL } from './live-cloud';

/** La de `__version__` en `renderer/src/volleyscore_renderer/__init__.py`, fijada al compilar (`vite.config.ts`). */
declare const __APP_VERSION__: string;

export const APP_NAME = 'Marcador';
export const APP_VERSION = __APP_VERSION__;

/** `fecha` es `AAAA-MM-DD`; `null` si no se ha empaquetado; `undefined` si no hay (un navegador). */
export function versionLabel(version: string, date: string | null | undefined): string {
  const parts = [`${APP_NAME} v${version}`];
  if (date !== undefined) parts.push(date === null ? 'desarrollo' : formatBuildDate(date));
  return parts.join(' · ');
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** `2026-12-09` como `9 dic 2026`; lo que no tenga ese formato, tal cual. */
export function formatBuildDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const month = match && MONTHS[Number(match[2]) - 1];
  return match && month ? `${Number(match[3])} ${month} ${match[1]}` : date;
}

/**
 * Web publicada, con las funciones de la nube: de ella importa el ejecutable los partidos anotados en
 * directo. En un navegador se usa la misma dirección desde la que se sirve la página.
 * `VITE_LIVE_CLOUD_URL` la cambia al compilar, para probar con `npm run dev` o una versión de prueba.
 */
export const PUBLISHED_WEB_URL: string =
  (import.meta.env.VITE_LIVE_CLOUD_URL as string | undefined) || PUBLIC_WEB_URL;
