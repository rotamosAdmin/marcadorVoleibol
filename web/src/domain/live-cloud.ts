// Lo que comparten quien anota, quien sigue el partido y el servidor (L4, L6): el formato que guarda
// la nube, las credenciales y las peticiones a `api/`.
import type { LiveMatch, LiveTeam } from './live-match';
import type { BestOf, PerTeam } from './project';

/** Dirección de la web publicada. */
export const PUBLIC_WEB_URL = 'https://marcador.rotamos.es';

/**
 * Lo que guarda la nube de un partido: sin el id, que forma parte del enlace de edición, ni el
 * estado de envío, las credenciales, lo que se puede rehacer y el intercambio de posiciones, que
 * solo le importan al móvil.
 */
export type CloudMatch = Omit<LiveMatch, 'id' | 'sent' | 'cloud' | 'redo' | 'swapped' | 'rotation'>;

export function toCloudMatch(match: LiveMatch): CloudMatch {
  const { createdAt, updatedAt, teams, bestOf, rules, pauses, firstServe, initialState, events, revision } = match;
  return {
    createdAt,
    updatedAt,
    teams,
    bestOf,
    rules,
    // Sin `pauses` si no se han cambiado: el registro queda como antes de poder cambiarlas (P2).
    ...(pauses && { pauses }),
    firstServe,
    // Solo en un partido ya comenzado: los demás se guardan igual que antes.
    ...(initialState && { initialState }),
    events,
    revision,
  };
}

// --- Credenciales ---

/** Cabecera con el secreto del enlace de edición. */
export const EDIT_KEY_HEADER = 'X-Edit-Key';

/** Sin 0/O ni 1/I/L, para dictarlo o copiarlo a mano sin errores. */
export const READ_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const READ_CODE_LENGTH = 6;

const READ_CODE = new RegExp(`^[${READ_CODE_ALPHABET}]{${READ_CODE_LENGTH}}$`);
const EDIT_KEY = /^[\w-]{22}$/;
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

/** Código de lectura escrito por una persona, en mayúsculas y sin espacios; `null` si no lo es. */
export function normalizeReadCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, '').toUpperCase();
  return READ_CODE.test(code) ? code : null;
}

/** Lo que se puede haber escrito o pegado para importar un partido. */
export type LiveReference =
  | { readonly kind: 'code'; readonly code: string }
  /** El enlace para anotar no lleva el código de lectura. */
  | { readonly kind: 'edit-link' }
  | { readonly kind: 'invalid' };

// `/v/<código>` o `#/ver/<código>`, en cualquier punto del texto. El dominio no se comprueba: solo
// se usa el código, y la consulta va siempre a nuestro servidor.
const FOLLOW_LINK = /(?:\/v\/|#\/ver\/)([a-z\d]+)/i;
const EDIT_LINK = /#\/anotar\//i;

/** El código de lectura, escrito tal cual o dentro de un enlace para seguir el partido. */
export function parseLiveReference(input: string): LiveReference {
  const code = normalizeReadCode(input) ?? normalizeReadCode(FOLLOW_LINK.exec(input)?.[1] ?? '');
  if (code) return { kind: 'code', code };
  return { kind: EDIT_LINK.test(input) ? 'edit-link' : 'invalid' };
}

/** Dirección para anotar un partido; con `editKey`, el enlace de edición, que se pasa a quien toma el relevo. */
export function liveHash(matchId: string, editKey?: string): string {
  return `#/anotar/${matchId}` + (editKey ? `?k=${editKey}` : '');
}

export function newReadCode(): string {
  // Se descartan los bytes del final para que todas las letras salgan con la misma probabilidad.
  const limit = 256 - (256 % READ_CODE_ALPHABET.length);
  let code = '';
  while (code.length < READ_CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(READ_CODE_LENGTH))) {
      if (byte < limit && code.length < READ_CODE_LENGTH) {
        code += READ_CODE_ALPHABET[byte % READ_CODE_ALPHABET.length];
      }
    }
  }
  return code;
}

/** Secreto del enlace de edición: 128 bits aleatorios en base64url (22 caracteres). */
export function newEditKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function isEditKey(value: string): boolean {
  return EDIT_KEY.test(value);
}

/** Id de un partido o de un dispositivo: un UUID en minúsculas, como `crypto.randomUUID()`. */
export function isCloudId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

// --- Peticiones (todas con el secreto en `EDIT_KEY_HEADER` salvo las de lectura) ---

/** `POST /api/matches`. Si el partido ya existe con el mismo secreto, devuelve su código. */
export interface CreateMatchRequest {
  readonly deviceId: string;
  readonly match: CloudMatch & { readonly id: string };
}

/** `PUT /api/matches/<id>`: el registro entero (L3). */
export interface SendMatchRequest {
  readonly deviceId: string;
  readonly match: CloudMatch;
}

/** `POST /api/matches/<id>/control`: este dispositivo pasa a ser el que anota. */
export interface TakeControlRequest {
  readonly deviceId: string;
  /**
   * Solo si nadie ha empezado a anotarlo (D4 de `integrar-con-rotamos`): si ya lo anota otro
   * dispositivo, 409 con `MatchConflict`, en lugar de quitárselo.
   */
  readonly onlyIfUnstarted?: boolean;
}

/** Respuesta de `GET /api/matches/<id>`: el partido sigue en la nube y el secreto es el suyo. */
export interface MatchCheck {
  /** Algún dispositivo ha empezado a anotarlo. Es `false` en los que ha creado la aplicación de un club. */
  readonly started: boolean;
  /** Los datos para empezarlo; solo si no ha empezado. */
  readonly match?: PreparedMatch;
}

/** Lo que ya trae puesto el formulario de un partido que nadie ha empezado (`integrar-con-rotamos`). */
export interface PreparedMatch {
  readonly teams: PerTeam<LiveTeam>;
  readonly bestOf: BestOf;
  readonly playAllSets?: boolean;
}

/** `DELETE /api/matches/<id>` (D7): solo lo puede borrar el dispositivo que tiene el control. */
export interface DeleteMatchRequest {
  readonly deviceId: string;
}

/** Respuesta de crear (201, o 200 si ya existía) y de enviar (200). */
export interface MatchSaved {
  readonly code: string;
  /** La revisión que guarda la nube. */
  readonly revision: number;
}

/**
 * 409 al enviar, si lo anota otro dispositivo o la nube ya tiene una revisión más reciente, y al
 * empezar (`onlyIfUnstarted`), si ya lo anota otro dispositivo.
 */
export interface MatchConflict {
  readonly reason: 'device' | 'revision';
  readonly revision: number;
}

/** Respuesta de tomar el control y de `GET /api/log/<código>` (para importar). */
export interface CloudMatchRecord {
  readonly code: string;
  readonly match: CloudMatch;
  /**
   * Solo si el club que creó el partido los dio. No va en `match`, que el móvil sustituye en cada envío
   * (D2 de `escudos-desde-rotamos`).
   */
  readonly logos?: MatchLogos;
}

/** Dirección del escudo de cada equipo. La imagen se pide con `GET /api/logo/<código>/<A|B>`. */
export type MatchLogos = Partial<PerTeam<string>>;

