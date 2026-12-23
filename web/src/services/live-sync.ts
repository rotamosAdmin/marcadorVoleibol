// Envío a la nube del partido que se anota (L3): siempre el registro entero y de uno en uno, sin
// hacer esperar a quien anota. Si falla, se reintenta al volver la red o pasado un rato.
import {
  hasUnsentChanges,
  loseControl,
  markSent,
  type LiveMatch,
  withReadCode,
} from '../domain/live-match';
import type { LiveCloudClient, SendResult } from './live-cloud-client';
import type { LiveMatchKeeper } from './live-match-keeper';

export type SyncStatus =
  /** La nube tiene lo último. */
  | 'sent'
  /** Hay cambios y se están enviando. */
  | 'sending'
  /** El último intento no ha llegado: se reintentará. */
  | 'offline'
  /** El enlace no vale o el partido ha caducado: no se reintenta. */
  | 'rejected'
  /** El partido pasa del tamaño que admite la nube (D7): no se reintenta; sigue en el dispositivo. */
  | 'too-large'
  /** Anota otro dispositivo. */
  | 'lost';

export interface LiveSyncOptions {
  /** Esperas entre reintentos tras un fallo; la última se repite. */
  readonly retryDelaysMs?: readonly number[];
  /** Cada cuánto se comprueba, sin cambios pendientes, que este dispositivo sigue anotando. */
  readonly checkEveryMs?: number;
  /** `false` si el navegador sabe que no hay red: no se intenta hasta que vuelva. */
  readonly online?: () => boolean;
}

const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 30_000];
const CHECK_EVERY_MS = 30_000;

export class LiveSync {
  readonly #keeper: LiveMatchKeeper;
  readonly #client: LiveCloudClient;
  readonly #deviceId: string;
  readonly #retryDelaysMs: readonly number[];
  readonly #checkEveryMs: number;
  readonly #online: () => boolean;
  readonly #listeners = new Set<() => void>();

  #status: SyncStatus;
  #running: Promise<void> | null = null;
  /** Se ha pedido otra ronda mientras había una en marcha. */
  #again = false;
  /** La próxima ronda envía aunque no haya cambios, para saber si se sigue teniendo el control. */
  #check = false;
  #failures = 0;
  #retry: ReturnType<typeof setTimeout> | undefined;

  constructor(
    keeper: LiveMatchKeeper,
    client: LiveCloudClient,
    deviceId: string,
    {
      retryDelaysMs = RETRY_DELAYS_MS,
      checkEveryMs = CHECK_EVERY_MS,
      online = () => navigator.onLine !== false,
    }: LiveSyncOptions = {},
  ) {
    this.#keeper = keeper;
    this.#client = client;
    this.#deviceId = deviceId;
    this.#retryDelaysMs = retryDelaysMs;
    this.#checkEveryMs = checkEveryMs;
    this.#online = online;
    this.#status = keeper.match.cloud.lost ? 'lost' : this.#idleStatus();
  }

  get status(): SyncStatus {
    return this.#status;
  }

  /** Avisa cuando cambian el estado o lo enviado. Devuelve la función para dejar de escuchar. */
  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /**
   * Envía lo pendiente; tras un cambio basta con llamarla, sin esperar. Si ya hay un envío en
   * marcha, se hace otra ronda al terminar, con la última versión. Termina cuando no queda nada
   * que enviar o el intento falla.
   */
  flush(): Promise<void> {
    this.#again = true;
    this.#running ??= this.#drain().finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  /** Comprueba, aunque no haya cambios, que este dispositivo sigue anotando. */
  check(): Promise<void> {
    this.#check = true;
    return this.flush();
  }

  /**
   * Envía ahora y cada vez que vuelva la red o la pestaña, y comprueba el control cada poco.
   * Se detiene al cancelar `signal`, al salir de la pantalla.
   */
  start(signal: AbortSignal): void {
    const visible = () => document.visibilityState === 'visible';
    window.addEventListener('online', () => void this.flush(), { signal });
    document.addEventListener('visibilitychange', () => visible() && void this.check(), { signal });
    const timer = setInterval(() => visible() && void this.check(), this.#checkEveryMs);
    signal.addEventListener('abort', () => {
      clearInterval(timer);
      clearTimeout(this.#retry);
    });
    void this.flush();
  }

  async #drain(): Promise<void> {
    while (this.#again) {
      this.#again = false;
      if (!(await this.#round())) return;
    }
  }

  /** Un envío; `false` si no hay que seguir (falla, o se ha perdido el control). */
  async #round(): Promise<boolean> {
    const match = this.#keeper.match;
    if (match.cloud.lost || this.#status === 'rejected' || this.#status === 'too-large') return false;
    const check = this.#check;
    const pending = match.cloud.code === null || hasUnsentChanges(match);
    if (!pending && !check) {
      this.#setStatus('sent');
      return true;
    }
    if (!this.#online()) {
      // Sin red no se intenta: lo reanuda el evento `online`.
      this.#setStatus(pending ? 'offline' : 'sent');
      return false;
    }
    this.#check = false;
    if (pending) this.#setStatus('sending');
    clearTimeout(this.#retry);

    const result =
      match.cloud.code === null
        ? await this.#client.create(match, this.#deviceId)
        : await this.#client.send(match, this.#deviceId);
    return this.#handle(match, result);
  }

  #handle(match: LiveMatch, result: SendResult): boolean {
    switch (result.kind) {
      case 'saved':
        this.#failures = 0;
        this.#keeper.apply((current) => {
          const coded = withReadCode(current, result.code);
          // Crear un partido que ya existía da la revisión de la nube, que puede ser anterior.
          return result.revision === match.revision ? markSent(coded, match) : coded;
        });
        // Si mientras tanto ha habido cambios, se envían en otra ronda.
        this.#again ||= hasUnsentChanges(this.#keeper.match);
        this.#setStatus(this.#idleStatus());
        return true;
      case 'conflict':
        this.#keeper.apply(loseControl);
        this.#setStatus('lost');
        return false;
      case 'rejected':
        this.#setStatus(result.reason === 'too-large' ? 'too-large' : 'rejected');
        return false;
      case 'failed': {
        const delay = this.#retryDelaysMs[Math.min(this.#failures, this.#retryDelaysMs.length - 1)];
        this.#failures++;
        clearTimeout(this.#retry);
        this.#retry = setTimeout(() => void this.flush(), delay);
        this.#setStatus(hasUnsentChanges(this.#keeper.match) ? 'offline' : 'sent');
        return false;
      }
    }
  }

  #idleStatus(): SyncStatus {
    const match = this.#keeper.match;
    return match.cloud.code !== null && !hasUnsentChanges(match) ? 'sent' : 'sending';
  }

  #setStatus(status: SyncStatus): void {
    this.#status = status;
    for (const listener of this.#listeners) listener();
  }
}
