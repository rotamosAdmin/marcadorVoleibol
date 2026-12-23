// Funciones del marcador en directo (L3, L4, L5, L9), sin depender de Vercel ni de Upstash: reciben
// una petición y el origen de quien llama, que da el adaptador de la plataforma (`vercel.ts`,
// `dev-api.ts`), y devuelven la respuesta. Las rutas están en `live-router.ts`.
//
// Claves de cada partido, todas con la misma caducidad, renovada en cada envío, y que se borran juntas:
// - `live:edit:<id>`: resumen del secreto, dispositivo que anota, código y revisión;
// - `live:summary:<código>`: el resumen público;
// - `live:log:<código>`: el registro, para importarlo o seguir anotando tras un relevo.
import {
  EDIT_KEY_HEADER,
  isCloudId,
  isEditKey,
  newReadCode,
  normalizeReadCode,
  type CloudMatch,
  type CloudMatchRecord,
  type MatchConflict,
  type MatchSaved,
} from '../domain/live-cloud';
import { summarizeLiveMatch } from '../domain/live-summary';
import { parseCloudMatch } from '../import/project-parser';
import type { LiveStore } from './live-store';
import { EVERYONE, type RateLimits } from './rate-limits';

/** Se borra 30 días después de la última modificación (`live-sharing`, «Borrado automático»). */
export const MATCH_TTL_SECONDS = 30 * 24 * 60 * 60;
/**
 * Un partido son unas decenas de KB (L3): uno de cinco sets con 300 eventos ocupa unos 45 KB. Acota
 * lo que puede ocupar cada partido en la base de datos (`LIMITS.createAll`).
 */
export const MAX_BODY_BYTES = 96 * 1024;

/** Lo sirve la CDN unos segundos: con cincuenta familias mirando, la base de datos apenas lo nota. */
export const SUMMARY_CACHE = 'public, max-age=0, s-maxage=2, stale-while-revalidate=8';
/** Para que el ejecutable, que se sirve desde otro origen, pueda leer el registro. */
const CORS = { 'Access-Control-Allow-Origin': '*' };

interface EditRecord {
  /** SHA-256 del secreto, en hexadecimal. */
  readonly keyHash: string;
  readonly deviceId: string;
  readonly code: string;
  readonly revision: number;
}

const keys = {
  edit: (id: string) => `live:edit:${id}`,
  summary: (code: string) => `live:summary:${code}`,
  log: (code: string) => `live:log:${code}`,
};

/** Reintentos si otra petición cambia el partido entre la lectura y la escritura. */
const ATTEMPTS = 3;

export interface LiveApiOptions {
  readonly store: LiveStore;
  readonly limits: RateLimits;
  readonly newCode?: () => string;
}

export type LiveApi = ReturnType<typeof liveApi>;

/**
 * Quien llama, según la plataforma. `origin` es la red con la que se cuentan los límites
 * (`networkOf`): el adaptador la saca de lo que la plataforma garantiza, nunca de una cabecera que
 * pueda poner quien llama.
 */
export interface Client {
  readonly origin: string;
}

export function liveApi({ store, limits, newCode = newReadCode }: LiveApiOptions) {
  /** Guarda el partido con su resumen y renueva la caducidad, si nadie lo ha cambiado antes. */
  const save = (id: string, before: string | null, edit: EditRecord, match: CloudMatch) => {
    const record: CloudMatchRecord = { code: edit.code, match };
    return store.commit({
      conditions: [
        { key: keys.edit(id), expected: before },
        ...(before === null ? [{ key: keys.log(edit.code), expected: null }] : []),
      ],
      writes: {
        [keys.edit(id)]: JSON.stringify(edit),
        [keys.summary(edit.code)]: JSON.stringify(summarizeLiveMatch(match)),
        [keys.log(edit.code)]: JSON.stringify(record),
      },
      ttlSeconds: MATCH_TTL_SECONDS,
    });
  };

  /** El registro de edición si el secreto es el suyo; `null` si no, exista o no el partido. */
  const authorize = async (id: string, keyHash: string) => {
    const raw = await store.get(keys.edit(id));
    const edit = raw === null ? null : (JSON.parse(raw) as EditRecord);
    return edit?.keyHash === keyHash ? { raw: raw!, edit } : null;
  };

  /**
   * Lectura por código, con los límites de L9: dos comandos (el límite y la lectura), tres si el
   * código no existe, y ninguno si el origen ya está bloqueado en este servidor.
   */
  const readByCode = async ({ origin }: Client, input: string, key: (code: string) => string) => {
    if (limits.blocked('miss', origin) || !(await limits.hit('read', origin))) return null;
    const code = normalizeReadCode(input);
    const value = code === null ? null : await store.get(key(code));
    if (value === null && !(await limits.hit('miss', origin))) return null;
    return { value };
  };

  return {
    /** `POST /api/matches` */
    async createMatch(request: Request, client: Client): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash) return forbidden();
      if (!(await limits.hit('create', client.origin))) return tooManyRequests();
      const body = await readBody(request);
      if (body === TOO_LARGE) return tooLarge();
      const document = parseDocument(body);
      const id = isObject(body) && isObject(body.match) ? body.match.id : undefined;
      if (!document || !isCloudId(id)) return badRequest();
      let counted = false;
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const raw = await store.get(keys.edit(id));
        if (raw !== null) {
          // Ya se creó (se perdió la respuesta, o se reintenta): con el mismo secreto, se da su código.
          const edit = JSON.parse(raw) as EditRecord;
          if (edit.keyHash !== keyHash) return forbidden();
          return json<MatchSaved>({ code: edit.code, revision: edit.revision });
        }
        // Solo cuenta para el tope global lo que de verdad se va a crear.
        if (!counted && !(await limits.hit('createAll', EVERYONE))) return tooManyRequests();
        counted = true;
        const edit: EditRecord = {
          keyHash,
          deviceId: document.deviceId,
          code: newCode(),
          revision: document.match.revision,
        };
        if (await save(id, null, edit, document.match)) {
          return json<MatchSaved>({ code: edit.code, revision: edit.revision }, 201);
        }
      }
      return busy();
    },

    /** `PUT /api/matches/<id>`: el registro entero, del dispositivo que anota (L3). */
    async sendMatch(request: Request, client: Client, id: string): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('write', client.origin))) return tooManyRequests();
      const body = await readBody(request);
      let document: ReturnType<typeof parseDocument> | undefined;
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const found = await authorize(id, keyHash);
        if (!found) return forbidden();
        // El cuerpo se valida solo para quien tiene el secreto.
        if (body === TOO_LARGE) return tooLarge();
        document ??= parseDocument(body);
        if (!document) return badRequest();
        const { raw, edit } = found;
        if (edit.deviceId !== document.deviceId) {
          return json<MatchConflict>({ reason: 'device', revision: edit.revision }, 409);
        }
        const { revision } = document.match;
        if (revision < edit.revision) {
          return json<MatchConflict>({ reason: 'revision', revision: edit.revision }, 409);
        }
        // La misma revisión es un reenvío: ya está guardada.
        if (revision === edit.revision) return json<MatchSaved>({ code: edit.code, revision });
        if (await save(id, raw, { ...edit, revision }, document.match)) {
          return json<MatchSaved>({ code: edit.code, revision });
        }
      }
      return busy();
    },

    /**
     * `GET /api/matches/<id>` con el secreto (D6): 204 si el partido sigue en la nube y el secreto es
     * el suyo; 403 si no o si no existe. Cuenta como un envío, no como una lectura por código: así
     * comprobar los partidos guardados no bloquea las lecturas del dispositivo.
     */
    async checkMatch(request: Request, client: Client, id: string): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('write', client.origin))) return tooManyRequests();
      if (!(await authorize(id, keyHash))) return forbidden();
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    },

    /** `POST /api/matches/<id>/control`: el relevo. Devuelve lo último que tiene la nube. */
    async takeControl(request: Request, client: Client, id: string): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('write', client.origin))) return tooManyRequests();
      const body = await readBody(request);
      const deviceId = isObject(body) ? body.deviceId : undefined;
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const found = await authorize(id, keyHash);
        if (!found) return forbidden();
        if (!isCloudId(deviceId)) return badRequest();
        const { raw, edit } = found;
        const log = await store.get(keys.log(edit.code));
        if (log === null) return forbidden();
        const saved = await store.commit({
          conditions: [{ key: keys.edit(id), expected: raw }],
          writes: { [keys.edit(id)]: JSON.stringify({ ...edit, deviceId }) },
          renew: [keys.summary(edit.code), keys.log(edit.code)],
          ttlSeconds: MATCH_TTL_SECONDS,
        });
        if (saved) return new Response(log, { headers: jsonHeaders('no-store') });
      }
      return busy();
    },

    /**
     * `DELETE /api/matches/<id>` (D7): solo el dispositivo que tiene el control. Un secreto falso o
     * un dispositivo sin el control reciben lo mismo que un partido que no existe.
     */
    async deleteMatch(request: Request, client: Client, id: string): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('delete', client.origin))) return tooManyRequests();
      const body = await readBody(request);
      const deviceId = isObject(body) ? body.deviceId : undefined;
      if (!isCloudId(deviceId)) return badRequest();
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const found = await authorize(id, keyHash);
        if (!found || found.edit.deviceId !== deviceId) return forbidden();
        const { raw, edit } = found;
        const deleted = await store.commit({
          conditions: [{ key: keys.edit(id), expected: raw }],
          writes: {},
          deletes: [keys.edit(id), keys.summary(edit.code), keys.log(edit.code)],
          ttlSeconds: MATCH_TTL_SECONDS,
        });
        if (deleted) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
      }
      return busy();
    },

    /** `GET /api/live/<código>`: el resumen público (L5). */
    async readSummary(_request: Request, client: Client, code: string): Promise<Response> {
      const result = await readByCode(client, code, keys.summary);
      if (!result) return tooManyRequests();
      if (result.value === null) return notFound();
      return new Response(result.value, { headers: { ...jsonHeaders(SUMMARY_CACHE), ...CORS } });
    },

    /** `GET /api/log/<código>`: el registro, para importarlo en el escritorio (L7). */
    async readLog(_request: Request, client: Client, code: string): Promise<Response> {
      const result = await readByCode(client, code, keys.log);
      if (!result) return tooManyRequests();
      if (result.value === null) return notFound();
      return new Response(result.value, { headers: { ...jsonHeaders('no-store'), ...CORS } });
    },
  };
}

/** `OPTIONS` de las lecturas por código. */
export function preflight(): Response {
  return new Response(null, {
    status: 204,
    headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' },
  });
}

// --- Piezas ---

/** Dispositivo y registro de crear y enviar; `null` si no son válidos. */
function parseDocument(body: unknown): { deviceId: string; match: CloudMatch } | null {
  if (!isObject(body) || !isCloudId(body.deviceId)) return null;
  try {
    const match = parseCloudMatch(body.match);
    // Que se pueda calcular el marcador con las reglas del dominio.
    summarizeLiveMatch(match);
    return { deviceId: body.deviceId, match };
  } catch {
    return null;
  }
}

/** Lo que da `readBody` si el cuerpo pasa de `MAX_BODY_BYTES`. */
const TOO_LARGE = Symbol('too-large');

/** El cuerpo en JSON; `undefined` si no lo es y `TOO_LARGE` si pasa de `MAX_BODY_BYTES`. */
async function readBody(request: Request): Promise<unknown> {
  // Si lo anuncia, se rechaza sin leerlo.
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return TOO_LARGE;
  const text = await request.text();
  // Cada carácter ocupa entre 1 y 3 bytes en UTF-8 (4 los pares de sustitutos, que son 2 caracteres).
  if (text.length > MAX_BODY_BYTES) return TOO_LARGE;
  if (text.length * 3 > MAX_BODY_BYTES && new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return TOO_LARGE;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Resumen del secreto de la cabecera; `null` si falta o no tiene la forma de L4. */
async function editKeyHash(request: Request): Promise<string | null> {
  const key = request.headers.get(EDIT_KEY_HEADER);
  if (key === null || !isEditKey(key)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function jsonHeaders(cache: string): Record<string, string> {
  return { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache };
}

function json<T>(body: T, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders('no-store') });
}

const error = (status: number, code: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error: code }), {
    status,
    headers: { ...jsonHeaders('no-store'), ...headers },
  });

const badRequest = () => error(400, 'invalid');
/** Secreto incorrecto o partido inexistente: la misma respuesta, para no revelar cuál. */
const forbidden = () => error(403, 'forbidden');
const notFound = () => error(404, 'not_found', CORS);
const tooManyRequests = () => error(429, 'rate_limited', { ...CORS, 'Retry-After': '60' });
/** El partido pasa del tamaño que admite la nube (D7): no sirve reintentarlo. */
const tooLarge = () => error(413, 'too-large');
const busy = () => error(503, 'busy');
