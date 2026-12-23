// Seguimiento de un partido por su código (L5): se pide el resumen público cada pocos segundos y
// enseguida al volver a la pestaña o recuperar la red. Con la pestaña oculta no se pide nada. Se queda
// con el último resumen válido.
import type { LiveSummary } from '../domain/live-summary';
import type { LiveCloudClient } from './live-cloud-client';

export type FollowState =
  | { readonly kind: 'loading' }
  /** El código no existe o el partido ha caducado: no se vuelve a preguntar. */
  | { readonly kind: 'missing' }
  | {
      readonly kind: 'live';
      readonly summary: LiveSummary;
      /** `offline`: quien mira no tiene conexión. `unavailable`: no responde el servidor. */
      readonly connection: 'ok' | 'offline' | 'unavailable';
    }
  /** Sin ningún resumen todavía y sin poder pedirlo. */
  | { readonly kind: 'waiting'; readonly connection: 'offline' | 'unavailable' };

export interface LiveFollowerOptions {
  readonly pollEveryMs?: number;
  /** Con el partido terminado, para no cargar la nube mientras nadie anota. */
  readonly finishedPollEveryMs?: number;
  /** Tras un fallo del servidor: algo más lento, para no insistir si hay límite de consultas. */
  readonly retryAfterErrorMs?: number;
  /** `false` si el navegador sabe que no hay red. */
  readonly online?: () => boolean;
}

const POLL_EVERY_MS = 4_000;
const FINISHED_POLL_EVERY_MS = 30_000;
const RETRY_AFTER_ERROR_MS = 15_000;

export class LiveFollower {
  readonly #client: LiveCloudClient;
  readonly #code: string;
  readonly #pollEveryMs: number;
  readonly #finishedPollEveryMs: number;
  readonly #retryAfterErrorMs: number;
  readonly #online: () => boolean;
  readonly #listeners = new Set<() => void>();

  #state: FollowState = { kind: 'loading' };
  #timer: ReturnType<typeof setTimeout> | undefined;
  #polling = false;
  #stopped = true;

  constructor(
    client: LiveCloudClient,
    code: string,
    {
      pollEveryMs = POLL_EVERY_MS,
      finishedPollEveryMs = FINISHED_POLL_EVERY_MS,
      retryAfterErrorMs = RETRY_AFTER_ERROR_MS,
      online = () => navigator.onLine,
    }: LiveFollowerOptions = {},
  ) {
    this.#client = client;
    this.#code = code;
    this.#pollEveryMs = pollEveryMs;
    this.#finishedPollEveryMs = finishedPollEveryMs;
    this.#retryAfterErrorMs = retryAfterErrorMs;
    this.#online = online;
  }

  get state(): FollowState {
    return this.#state;
  }

  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Empieza a consultar hasta que `signal` se cancela. */
  start(signal: AbortSignal): void {
    if (!this.#stopped) return;
    this.#stopped = false;
    const wake = () => {
      if (document.visibilityState === 'visible') void this.refresh();
    };
    const lostNetwork = () => this.#connection('offline');
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    window.addEventListener('offline', lostNetwork);
    signal.addEventListener('abort', () => {
      this.#stopped = true;
      clearTimeout(this.#timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', lostNetwork);
    });
    void this.refresh();
  }

  /** Pide el resumen ya, sin esperar al siguiente turno. */
  async refresh(): Promise<void> {
    if (this.#stopped || this.#polling) return;
    // Con la pestaña oculta no se consulta ni se programa otro turno: `visibilitychange` lo reanuda.
    if (document.visibilityState === 'hidden') {
      clearTimeout(this.#timer);
      return;
    }
    this.#polling = true;
    clearTimeout(this.#timer);
    let delay = this.#pollEveryMs;
    try {
      if (!this.#online()) {
        this.#connection('offline');
      } else {
        const result = await this.#client.readSummary(this.#code);
        if (this.#stopped) return;
        switch (result.kind) {
          case 'summary':
            this.#set({ kind: 'live', summary: result.summary, connection: 'ok' });
            if (result.summary.phase === 'finished') delay = this.#finishedPollEveryMs;
            break;
          case 'missing':
            this.#set({ kind: 'missing' });
            return;
          case 'offline':
            this.#connection('offline');
            break;
          case 'unavailable':
            this.#connection('unavailable');
            delay = this.#retryAfterErrorMs;
            break;
        }
      }
    } finally {
      this.#polling = false;
    }
    if (!this.#stopped) this.#timer = setTimeout(() => void this.refresh(), delay);
  }

  /** Cambia solo la conexión, conservando el último resumen. */
  #connection(connection: 'offline' | 'unavailable'): void {
    const state = this.#state;
    if (state.kind === 'live') this.#set({ ...state, connection });
    else if (state.kind === 'loading' || state.kind === 'waiting') this.#set({ kind: 'waiting', connection });
  }

  #set(state: FollowState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }
}
