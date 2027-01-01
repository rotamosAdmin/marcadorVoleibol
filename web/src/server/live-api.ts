// Funciones del marcador en directo (L3, L4, L5, L9), sin depender de Vercel ni de Upstash: reciben
// una petición y el origen de quien llama, que da el adaptador de la plataforma (`vercel.ts`,
// `dev-api.ts`), y devuelven la respuesta. Las rutas están en `live-router.ts`.
//
// Claves de cada partido, todas con la misma caducidad, renovada en cada envío, y que se borran juntas:
// - `live:edit:<id>`: resumen del secreto, dispositivo que anota, código, revisión y escudos;
// - `live:summary:<código>`: el resumen público;
// - `live:log:<código>`: el registro, para importarlo o seguir anotando tras un relevo.
import {
  EDIT_KEY_HEADER,
  isCloudId,
  isEditKey,
  liveHash,
  newReadCode,
  normalizeReadCode,
  PUBLIC_WEB_URL,
  toCloudMatch,
  type CloudMatch,
  type CloudMatchRecord,
  type MatchCheck,
  type MatchConflict,
  type MatchLogos,
  type MatchSaved,
} from '../domain/live-cloud';
import { DEFAULT_TEAM_COLORS } from '../domain/create-project';
import { createLiveMatch } from '../domain/live-match';
import { summarizeLiveMatch } from '../domain/live-summary';
import { historyLink } from '../domain/match-share';
import { partnerMatchState, type PartnerMatchLinks, type PartnerMatchRequest, type PartnerMatchState } from '../domain/partner-match';
import type { TeamId } from '../domain/project';
import { parseCloudMatch } from '../format/cloud-match';
import { parsePartnerMatch } from '../format/partner-match';
import type { LiveStore } from './live-store';
import { allowedLogos, downloadLogo, type LogoImage, type PartnerLogoSource } from './partner-logos';
import type { Partner } from './partners';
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
/** La CDN guarda cada escudo un día: volver a importar no lo descarga otra vez. */
export const LOGO_CACHE = 'public, max-age=0, s-maxage=86400';
/** Para que el ejecutable, que se sirve desde otro origen, pueda leer el registro y los escudos. */
const CORS = { 'Access-Control-Allow-Origin': '*' };

interface EditRecord {
  /** SHA-256 del secreto, en hexadecimal. */
  readonly keyHash: string;
  /**
   * El que anota; `null` si nadie ha empezado: solo en los partidos creados por la aplicación de un club
   * (D3 de `integrar-con-rotamos`).
   */
  readonly deviceId: string | null;
  readonly code: string;
  readonly revision: number;
  /** Direcciones ya comprobadas de los escudos; falta si no hay ninguno (D2 de `escudos-desde-rotamos`). */
  readonly logos?: MatchLogos;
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
  /** Aplicaciones de los clubes; sin ninguna, sus rutas responden 401 y lo demás no cambia. */
  readonly partners?: readonly Partner[];
  /** Almacenamiento de cada club: solo se admiten escudos de ahí. Sin ninguno, no hay escudos. */
  readonly logoSources?: readonly PartnerLogoSource[];
  /** Descarga un escudo; `null` si no se puede o no es una imagen admitida. */
  readonly fetchLogo?: (url: string) => Promise<LogoImage | null>;
  /** Dirección de la web, para los enlaces que se dan a los clubes. */
  readonly webUrl?: string;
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

export function liveApi({
  store,
  limits,
  newCode = newReadCode,
  partners = [],
  logoSources = [],
  fetchLogo = downloadLogo,
  webUrl = PUBLIC_WEB_URL,
}: LiveApiOptions) {
  /** Guarda el partido con su resumen y renueva la caducidad, si nadie lo ha cambiado antes. */
  const save = (id: string, before: string | null, edit: EditRecord, match: CloudMatch) => {
    const { code, logos } = edit;
    const record: CloudMatchRecord = { code, match, ...(logos && { logos }) };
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

  /**
   * Crea el partido si no existe. Si ya se creó (se perdió la respuesta, se reintenta o se pide dos
   * veces a la vez), con el mismo secreto da el que hay. Devuelve la respuesta si no se puede.
   */
  const createOnce = async (
    id: string,
    keyHash: string,
    dailyLimit: 'createAll' | 'partnerCreateAll',
    {
      deviceId,
      match,
      logos,
    }: { readonly deviceId: string | null; readonly match: CloudMatch; readonly logos?: MatchLogos | undefined },
  ): Promise<{ readonly edit: EditRecord; readonly status: 200 | 201 } | Response> => {
    let counted = false;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const raw = await store.get(keys.edit(id));
      if (raw !== null) {
        const edit = JSON.parse(raw) as EditRecord;
        return edit.keyHash === keyHash ? { edit, status: 200 } : forbidden();
      }
      // Solo cuenta para el tope global lo que de verdad se va a crear.
      if (!counted && !(await limits.hit(dailyLimit, EVERYONE))) return tooManyRequests();
      counted = true;
      const edit: EditRecord = {
        keyHash,
        deviceId,
        code: newCode(),
        revision: match.revision,
        ...(logos && { logos }),
      };
      if (await save(id, null, edit, match)) return { edit, status: 201 };
    }
    return busy();
  };

  /** El nombre del club al que pertenece la credencial; `null` si no es de ninguno. No gasta comandos. */
  const authorizePartner = async (request: Request): Promise<string | null> => {
    const token = /^Bearer +(\S+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
    if (!token) return null;
    const tokenHash = await sha256(token);
    let name: string | null = null;
    // Se comparan todas, y enteras: el tiempo no dice si se ha acertado una parte.
    for (const partner of partners) if (sameHash(partner.tokenHash, tokenHash)) name = partner.name;
    return name;
  };

  /** El registro de edición si el secreto es el suyo; `null` si no, exista o no el partido. */
  const authorize = async (id: string, keyHash: string) => {
    const raw = await store.get(keys.edit(id));
    const edit = raw === null ? null : (JSON.parse(raw) as EditRecord);
    return edit?.keyHash === keyHash ? { raw: raw!, edit } : null;
  };

  const readRecord = async (code: string): Promise<CloudMatchRecord | null> => {
    const log = await store.get(keys.log(code));
    return log === null ? null : (JSON.parse(log) as CloudMatchRecord);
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
      const created = await createOnce(id, keyHash, 'createAll', document);
      if (created instanceof Response) return created;
      const { edit, status } = created;
      return json<MatchSaved>({ code: edit.code, revision: edit.revision }, status);
    },

    /**
     * `POST /api/partner/matches` (D1 y D3 de `integrar-con-rotamos`): un partido sin empezar, que nadie
     * anota todavía, y sus enlaces. Repetirla da los mismos.
     */
    async createPartnerMatch(request: Request): Promise<Response> {
      const partner = await authorizePartner(request);
      if (partner === null) return unauthorized();
      const keyHash = await editKeyHash(request);
      if (!keyHash) return forbidden();
      if (!(await limits.hit('partner', partner))) return tooManyRequests();
      const body = await readBody(request);
      if (body === TOO_LARGE) return tooLarge();
      const wanted = parseRequest(body);
      if (!wanted) return badRequest();
      const match = preparedMatch(wanted);
      const logos = allowedLogos(partner, wanted.teams, logoSources);
      const created = await createOnce(wanted.id, keyHash, 'partnerCreateAll', { deviceId: null, match, logos });
      if (created instanceof Response) return created;
      const { edit, status } = created;
      return json<PartnerMatchLinks>(
        {
          code: edit.code,
          editUrl: `${webUrl}/${liveHash(wanted.id, request.headers.get(EDIT_KEY_HEADER)!)}`,
          followUrl: historyLink(webUrl, edit.code),
        },
        status,
      );
    },

    /**
     * `GET /api/partner/matches/<id>`: cómo va el partido (D5 de `integrar-con-rotamos`). Solo lee: no
     * cambia quién lo anota ni renueva la caducidad.
     */
    async readPartnerMatch(request: Request, id: string): Promise<Response> {
      const partner = await authorizePartner(request);
      if (partner === null) return unauthorized();
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('partner', partner))) return tooManyRequests();
      const edit = (await authorize(id, keyHash))?.edit;
      const record = edit && (await readRecord(edit.code));
      if (!record) return forbidden();
      return json<PartnerMatchState>(partnerMatchState(record, edit.deviceId !== null));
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
     * `GET /api/matches/<id>` con el secreto (D6): 200 si el partido sigue en la nube y el secreto es
     * el suyo; 403 si no o si no existe. Dice si alguien ha empezado a anotarlo y, si no, los datos para
     * empezarlo (D3 de `integrar-con-rotamos`). Cuenta como un envío, no como una lectura por código: así
     * comprobar los partidos guardados no bloquea las lecturas del dispositivo.
     */
    async checkMatch(request: Request, client: Client, id: string): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('write', client.origin))) return tooManyRequests();
      const edit = (await authorize(id, keyHash))?.edit;
      if (!edit) return forbidden();
      if (edit.deviceId !== null) return json<MatchCheck>({ started: true });
      const record = await readRecord(edit.code);
      if (!record) return forbidden();
      const { teams, bestOf, rules } = record.match;
      return json<MatchCheck>({
        started: false,
        match: { teams, bestOf, ...(rules.playAllSets && { playAllSets: true }) },
      });
    },

    /**
     * `POST /api/matches/<id>/control`: el relevo. Devuelve lo último que tiene la nube. Con
     * `onlyIfUnstarted`, 409 si ya lo anota otro dispositivo (D4 de `integrar-con-rotamos`); si es este
     * mismo, se perdió la respuesta y se repite.
     */
    async takeControl(request: Request, client: Client, id: string): Promise<Response> {
      const keyHash = await editKeyHash(request);
      if (!keyHash || !isCloudId(id)) return forbidden();
      if (!(await limits.hit('write', client.origin))) return tooManyRequests();
      const body = await readBody(request);
      const { deviceId, onlyIfUnstarted } = isObject(body) ? body : {};
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const found = await authorize(id, keyHash);
        if (!found) return forbidden();
        if (!isCloudId(deviceId)) return badRequest();
        const { raw, edit } = found;
        if (onlyIfUnstarted === true && edit.deviceId !== null && edit.deviceId !== deviceId) {
          return json<MatchConflict>({ reason: 'device', revision: edit.revision }, 409);
        }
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

    /**
     * `GET /api/logo/<código>/<A|B>`: la imagen del escudo (D4 de `escudos-desde-rotamos`), que se descarga
     * del almacenamiento del club. Un partido sin ese escudo no cuenta como un código que no existe.
     */
    async readLogo(_request: Request, client: Client, code: string, team: string): Promise<Response> {
      const result = await readByCode(client, code, keys.log);
      if (!result) return tooManyRequests();
      if (result.value === null || (team !== 'A' && team !== 'B')) return notFound();
      const url = (JSON.parse(result.value) as CloudMatchRecord).logos?.[team];
      if (!url) return notFound();
      const image = await fetchLogo(url);
      if (!image) return badGateway();
      return new Response(image.bytes, {
        headers: {
          'Content-Type': image.type,
          'Cache-Control': LOGO_CACHE,
          'X-Content-Type-Options': 'nosniff',
          ...CORS,
        },
      });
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

/** Lo que pide la aplicación de un club; `null` si no es válido. */
function parseRequest(body: unknown): PartnerMatchRequest | null {
  try {
    return parsePartnerMatch(body);
  } catch {
    return null;
  }
}

/** El partido que pide la aplicación de un club, listo para empezar. El saque se elige al empezar. */
function preparedMatch({ teams, bestOf, playAllSets = false }: PartnerMatchRequest): CloudMatch {
  const team = (id: TeamId) => ({ name: teams[id].name, color: teams[id].color ?? DEFAULT_TEAM_COLORS[id].primary });
  return toCloudMatch(
    createLiveMatch({ teams: { A: team('A'), B: team('B') }, bestOf, playAllSets, firstServe: 'A' }),
  );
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
  return key === null || !isEditKey(key) ? null : sha256(key);
}

/** SHA-256 en hexadecimal. */
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Compara dos resúmenes en un tiempo que no depende de en qué se diferencian. */
function sameHash(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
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
/** La credencial no es de ningún club dado de alta. */
const unauthorized = () => error(401, 'unauthorized', { 'WWW-Authenticate': 'Bearer' });
/** Secreto incorrecto o partido inexistente: la misma respuesta, para no revelar cuál. */
const forbidden = () => error(403, 'forbidden');
const notFound = () => error(404, 'not_found', CORS);
const tooManyRequests = () => error(429, 'rate_limited', { ...CORS, 'Retry-After': '60' });
/** El partido pasa del tamaño que admite la nube (D7): no sirve reintentarlo. */
const tooLarge = () => error(413, 'too-large');
/** El escudo no se puede descargar o no es una imagen admitida. */
const badGateway = () => error(502, 'logo_unavailable', CORS);
const busy = () => error(503, 'busy');
