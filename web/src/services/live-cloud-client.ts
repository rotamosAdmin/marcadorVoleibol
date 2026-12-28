// Peticiones a las funciones de `api/` del marcador en directo (L3, L4). Cada respuesta se reduce a lo
// que necesita quien anota: guardado, conflicto, rechazo definitivo o fallo pasajero que se reintenta.
import {
  EDIT_KEY_HEADER,
  toCloudMatch,
  type CloudMatchRecord,
  type CreateMatchRequest,
  type DeleteMatchRequest,
  type MatchCheck,
  type MatchConflict,
  type MatchSaved,
  type PreparedMatch,
  type SendMatchRequest,
  type TakeControlRequest,
} from '../domain/live-cloud';
import type { LiveMatch } from '../domain/live-match';
import { isLiveSummary, type LiveSummary } from '../domain/live-summary';
import { parseCloudMatch } from '../format/cloud-match';

export type SendResult =
  | ({ readonly kind: 'saved' } & MatchSaved)
  /** Anota otro dispositivo, o la nube tiene una revisión más reciente: se pierde el control. */
  | ({ readonly kind: 'conflict' } & MatchConflict)
  /**
   * No se reintenta: el secreto no vale o el partido ya no existe (403), los datos no valen (400) o
   * el partido pasa del tamaño que admite la nube (413, D7).
   */
  | { readonly kind: 'rejected'; readonly reason: 'forbidden' | 'invalid' | 'too-large' }
  /** Sin red, límite de consultas o servidor no disponible: se reintenta. */
  | { readonly kind: 'failed' };

export type ControlResult =
  | { readonly kind: 'taken'; readonly record: CloudMatchRecord }
  | { readonly kind: 'rejected'; readonly reason: 'forbidden' | 'invalid' }
  | { readonly kind: 'failed' };

/** Empezar un partido preparado por un club (D4 de `integrar-con-rotamos`). */
export type StartResult =
  | ControlResult
  /** Ya lo anota otro dispositivo: no se le quita. */
  | { readonly kind: 'already-started' };

/** Borrar de la nube (D7). */
export type DeleteResult =
  | { readonly kind: 'deleted' }
  /** El secreto no vale, el dispositivo no tiene el control o el partido ya no existe: no se sabe cuál. */
  | { readonly kind: 'forbidden' }
  /** No ha llegado respuesta: sin conexión. */
  | { readonly kind: 'offline' }
  /** Límite de consultas o servidor no disponible. */
  | { readonly kind: 'unavailable' };

/** Si un partido guardado en el dispositivo sigue en la nube (D6). */
export type CheckResult =
  /** Sigue, y el secreto es el suyo. `prepared`, si nadie ha empezado a anotarlo; si no, `null`. */
  | { readonly kind: 'exists'; readonly prepared: PreparedMatch | null }
  /** Ya no está (caducado o borrado), o el secreto no vale: no se puede anotar. */
  | { readonly kind: 'gone' }
  /** Sin conexión, límite de consultas o servidor no disponible: no se sabe. */
  | { readonly kind: 'unknown' };

/** Lo que ve quien sigue un partido (L5). */
export type SummaryResult =
  | { readonly kind: 'summary'; readonly summary: LiveSummary }
  /** El código no existe o el partido ha caducado (404). */
  | { readonly kind: 'missing' }
  /** No ha llegado respuesta: quien mira no tiene conexión. Se reintenta. */
  | { readonly kind: 'offline' }
  /** Límite de consultas o servidor no disponible. Se reintenta. */
  | { readonly kind: 'unavailable' };

/** El registro completo de un partido, para importarlo (L7). */
export type LogResult =
  | { readonly kind: 'record'; readonly record: CloudMatchRecord }
  | { readonly kind: 'missing' }
  | { readonly kind: 'offline' }
  /** Límite de consultas, servidor no disponible o respuesta que no es un registro válido. */
  | { readonly kind: 'unavailable' };

export type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/** Una petición que no responde en este tiempo se trata como una red caída (D5). */
const REQUEST_TIMEOUT_MS = 10_000;

export class LiveCloudClient {
  readonly #fetch: Fetch;
  readonly #base: string;
  readonly #timeoutMs: number;

  /**
   * `base` es la dirección de la web publicada; vacía, la misma desde la que se sirve la página.
   * `timeoutMs` es lo que se espera una respuesta antes de darla por perdida.
   */
  constructor(
    fetch: Fetch = (input, init) => globalThis.fetch(input, init),
    base = '',
    timeoutMs = REQUEST_TIMEOUT_MS,
  ) {
    this.#fetch = fetch;
    this.#base = base;
    this.#timeoutMs = timeoutMs;
  }

  /** Crea el partido en la nube; repetirlo con el mismo secreto devuelve el mismo código. */
  create(match: LiveMatch, deviceId: string): Promise<SendResult> {
    const body: CreateMatchRequest = { deviceId, match: { ...toCloudMatch(match), id: match.id } };
    return this.#save('POST', '/api/matches', match.cloud.editKey, body);
  }

  /** Envía el registro entero (L3). */
  send(match: LiveMatch, deviceId: string): Promise<SendResult> {
    const body: SendMatchRequest = { deviceId, match: toCloudMatch(match) };
    return this.#save('PUT', `/api/matches/${match.id}`, match.cloud.editKey, body);
  }

  /** El relevo: este dispositivo pasa a anotar y recibe lo último que tiene la nube. */
  async takeControl(id: string, editKey: string, deviceId: string): Promise<ControlResult> {
    return controlResult(await this.#control(id, editKey, { deviceId }));
  }

  /** Como `takeControl`, pero solo si nadie ha empezado a anotar el partido. */
  async startMatch(id: string, editKey: string, deviceId: string): Promise<StartResult> {
    const response = await this.#control(id, editKey, { deviceId, onlyIfUnstarted: true });
    return response?.status === 409 ? { kind: 'already-started' } : controlResult(response);
  }

  #control(id: string, editKey: string, body: TakeControlRequest): Promise<Response | null> {
    return this.#request('POST', `/api/matches/${id}/control`, editKey, body);
  }

  /** Borra el partido de la nube: su código y su enlace dejan de servir. */
  async deleteMatch(id: string, editKey: string, deviceId: string): Promise<DeleteResult> {
    const body: DeleteMatchRequest = { deviceId };
    const response = await this.#request('DELETE', `/api/matches/${id}`, editKey, body);
    if (!response) return { kind: 'offline' };
    if (response.ok) return { kind: 'deleted' };
    return { kind: response.status === 403 ? 'forbidden' : 'unavailable' };
  }

  /**
   * Comprueba con el enlace de edición que el partido sigue en la nube (D6). No cuenta como lectura
   * por código: no bloquea las lecturas de este dispositivo.
   */
  async checkMatch(id: string, editKey: string): Promise<CheckResult> {
    const response = await this.#request('GET', `/api/matches/${id}`, editKey);
    if (!response) return { kind: 'unknown' };
    if (response.ok) {
      const check = await readJson<MatchCheck>(response);
      return check ? { kind: 'exists', prepared: check.match ?? null } : { kind: 'unknown' };
    }
    return { kind: response.status === 403 ? 'gone' : 'unknown' };
  }

  /** El resumen público de un partido por su código de lectura (L5). Sin credenciales. */
  async readSummary(code: string): Promise<SummaryResult> {
    const response = await this.#read(`/api/live/${code}`);
    if (typeof response === 'object') {
      const summary = await readJson<unknown>(response);
      return isLiveSummary(summary) ? { kind: 'summary', summary } : { kind: 'unavailable' };
    }
    return { kind: response };
  }

  /** El registro completo por su código de lectura, para importarlo (L7). Sin credenciales. */
  async readLog(code: string): Promise<LogResult> {
    const response = await this.#read(`/api/log/${code}`);
    if (typeof response !== 'object') return { kind: response };
    const body = await readJson<unknown>(response);
    try {
      if (typeof body !== 'object' || body === null || !('match' in body)) throw new Error();
      return { kind: 'record', record: { code, match: parseCloudMatch(body.match) } };
    } catch {
      return { kind: 'unavailable' };
    }
  }

  /** Lectura por código: la respuesta si es correcta o, si no, qué ha pasado. */
  async #read(path: string): Promise<Response | 'missing' | 'offline' | 'unavailable'> {
    let response: Response;
    try {
      response = await this.#fetch(this.#base + path, {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(this.#timeoutMs),
      });
    } catch {
      return 'offline';
    }
    if (response.status === 404) return 'missing';
    return response.ok ? response : 'unavailable';
  }

  async #save(method: string, path: string, editKey: string, body: unknown): Promise<SendResult> {
    const response = await this.#request(method, path, editKey, body);
    if (!response) return { kind: 'failed' };
    if (response.ok) {
      const saved = await readJson<MatchSaved>(response);
      return saved ? { kind: 'saved', code: saved.code, revision: saved.revision } : { kind: 'failed' };
    }
    if (response.status === 409) {
      const conflict = await readJson<MatchConflict>(response);
      if (conflict) return { kind: 'conflict', reason: conflict.reason, revision: conflict.revision };
      return { kind: 'failed' };
    }
    if (response.status === 413) return { kind: 'rejected', reason: 'too-large' };
    return rejection(response.status) ?? { kind: 'failed' };
  }

  /**
   * La respuesta, o `null` si no ha llegado (sin red, corte a mitad, sin respuesta a tiempo). Sin
   * `body`, la petición va sin cuerpo.
   */
  async #request(method: string, path: string, editKey: string, body?: unknown): Promise<Response | null> {
    try {
      return await this.#fetch(this.#base + path, {
        method,
        headers:
          body === undefined
            ? { [EDIT_KEY_HEADER]: editKey }
            : { 'Content-Type': 'application/json', [EDIT_KEY_HEADER]: editKey },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: 'no-store',
        signal: AbortSignal.timeout(this.#timeoutMs),
      });
    } catch {
      return null;
    }
  }
}

async function controlResult(response: Response | null): Promise<ControlResult> {
  if (!response) return { kind: 'failed' };
  if (response.ok) {
    const record = await readJson<CloudMatchRecord>(response);
    return record ? { kind: 'taken', record } : { kind: 'failed' };
  }
  return rejection(response.status) ?? { kind: 'failed' };
}

function rejection(status: number) {
  if (status === 403) return { kind: 'rejected', reason: 'forbidden' } as const;
  if (status === 400) return { kind: 'rejected', reason: 'invalid' } as const;
  return null;
}

/** El cuerpo, o `null` si se corta al leerlo o no es JSON. */
async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
