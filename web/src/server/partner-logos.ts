// Escudos de los partidos que crean los clubes (`escudos-desde-rotamos`, D3 y D4): qué direcciones se
// admiten y cómo se descarga la imagen. Cada adaptador de la plataforma lee `PARTNER_LOGO_URLS` de su
// entorno.
import type { MatchLogos } from '../domain/live-cloud';
import { MAX_LOGO_URL_LENGTH, type PartnerMatchRequest } from '../domain/partner-match';
import { logoFileType, type LogoFileType } from '../domain/team-logo';

/** El almacenamiento de un club: el nombre es el de `PARTNER_TOKENS`. */
export interface PartnerLogoSource {
  readonly name: string;
  /** Con lo que empieza la dirección de todos sus escudos. */
  readonly prefix: string;
}

/** Un escudo del club pesa como mucho 450 KB. */
export const MAX_PARTNER_LOGO_BYTES = 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 5_000;

/**
 * `nombre=prefijo` separados por comas. Como en `PARTNER_TOKENS`, lo mal escrito se descarta sin afectar
 * a lo demás y se avisa con su posición.
 */
export function parseLogoSources(
  value: string | undefined,
  warn: (message: string) => void = console.error,
): PartnerLogoSource[] {
  const sources: PartnerLogoSource[] = [];
  for (const [index, entry] of (value ?? '').split(',').entries()) {
    const text = entry.trim();
    if (!text) continue;
    const [, name, address] = /^([\w-]+)=(\S+)$/.exec(text) ?? [];
    const url = parseHttps(address);
    // Sin la barra final, el prefijo valdría también para otro dominio o carpeta que empiece igual.
    if (name && url && !url.username && !url.password && !url.search && !url.hash && address?.endsWith('/')) {
      sources.push({ name, prefix: url.href });
    } else {
      warn(`PARTNER_LOGO_URLS: la entrada ${index + 1} no es «nombre=https://…/» y se descarta.`);
    }
  }
  return sources;
}

/** Los escudos del partido que están en el almacenamiento del club; `undefined` si no hay ninguno. */
export function allowedLogos(
  partner: string,
  teams: PartnerMatchRequest['teams'],
  sources: readonly PartnerLogoSource[],
): MatchLogos | undefined {
  const A = allowedLogoUrl(partner, teams.A.logoUrl, sources);
  const B = allowedLogoUrl(partner, teams.B.logoUrl, sources);
  return A || B ? { ...(A && { A }), ...(B && { B }) } : undefined;
}

/** La dirección normalizada, o `null` si está mal escrita o no es del almacenamiento de ese club. */
function allowedLogoUrl(
  partner: string,
  address: string | undefined,
  sources: readonly PartnerLogoSource[],
): string | null {
  if (!address || address.length > MAX_LOGO_URL_LENGTH) return null;
  // Al normalizarla se resuelven los `..` y queda a la vista un usuario delante del dominio.
  const url = parseHttps(address);
  if (!url || url.href.length > MAX_LOGO_URL_LENGTH) return null;
  // Una barra codificada no se resuelve aquí, pero el almacenamiento podría tomarla por una carpeta.
  if (/%(2f|5c)/i.test(url.pathname)) return null;
  return sources.some(({ name, prefix }) => name === partner && url.href.startsWith(prefix)) ? url.href : null;
}

function parseHttps(address: string | undefined): URL | null {
  const url = address ? URL.parse(address) : null;
  return url?.protocol === 'https:' ? url : null;
}

export interface LogoImage {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly type: Exclude<LogoFileType, 'image/svg+xml'>;
}

/**
 * Descarga un escudo; `null` si no se puede, tarda o pesa demasiado, redirige a otra dirección o no es
 * PNG, JPEG o WebP por su contenido. Un SVG no se admite: puede llevar código.
 */
export async function downloadLogo(url: string, timeoutMs = DOWNLOAD_TIMEOUT_MS): Promise<LogoImage | null> {
  let bytes: Uint8Array<ArrayBuffer> | null;
  try {
    // El plazo cubre también la lectura del contenido.
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    bytes = response.ok ? await readUpTo(response, MAX_PARTNER_LOGO_BYTES) : null;
    if (!response.ok) await response.body?.cancel();
  } catch {
    return null;
  }
  const type = bytes && logoFileType(bytes);
  return bytes && type && type !== 'image/svg+xml' ? { bytes, type } : null;
}

/** El contenido, o `null` si pasa de `max`: se deja de leer ahí, lo anuncie o no `Content-Length`. */
async function readUpTo(response: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}
