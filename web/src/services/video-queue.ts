import type { Desktop, VideoJob, VideoQueue } from './desktop';
import { describeProgress } from './video-progress';

/** Mientras haya algo en marcha o esperando, para que el porcentaje avance. */
const BUSY_POLL_MS = 1000;
/** Si no, solo para enterarse de que algo empieza. */
const IDLE_POLL_MS = 3000;

export const EMPTY_QUEUE: VideoQueue = { paused: false, jobs: [] };

export const isActive = (job: VideoJob): boolean => job.state === 'running' || job.state === 'waiting';

/** El que se está generando. */
export const runningJob = (queue: VideoQueue): VideoJob | undefined =>
  queue.jobs.find((job) => job.state === 'running');

export const waitingJobs = (queue: VideoQueue): readonly VideoJob[] =>
  queue.jobs.filter((job) => job.state === 'waiting');

/** El último que ha terminado, bien o mal, de un proyecto, o de cualquiera si no se dice cuál. */
export const lastFinished = (queue: VideoQueue, projectId?: string): VideoJob | undefined =>
  queue.jobs.find((job) => !isActive(job) && (projectId === undefined || job.projectId === projectId));

/**
 * El resultado que enseña «Vídeo»: el último terminado del proyecto, salvo que se esté preparando o
 * generando un vídeo (de este u otro proyecto), cuando solo se ve su avance. Uno que espera no cuenta.
 */
export const visibleOutcome = (queue: VideoQueue, projectId: string, preparing: boolean): VideoJob | null =>
  preparing || runningJob(queue) ? null : (lastFinished(queue, projectId) ?? null);

/**
 * Una sola consulta de la cola de vídeos para toda la interfaz (C8): «Vídeo» y la barra de estado se
 * suscriben aquí en lugar de preguntar cada una por su cuenta.
 */
export class VideoQueueWatcher {
  private current: VideoQueue = EMPTY_QUEUE;
  private readonly listeners = new Set<(queue: VideoQueue) => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private polling: Promise<void> | null = null;

  constructor(private readonly desktop: Pick<Desktop, 'videoQueue'>) {}

  get queue(): VideoQueue {
    return this.current;
  }

  /** Avisa de cada cambio y, al suscribirse, de lo último que se sabe. Devuelve cómo dejar de escuchar. */
  subscribe(listener: (queue: VideoQueue) => void): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => this.listeners.delete(listener);
  }

  /** Empieza a consultar. */
  start(): void {
    if (this.timer === undefined) void this.poll();
  }

  /** Consulta ya, sin esperar al siguiente turno; útil tras encolar o cancelar. */
  async refresh(): Promise<void> {
    clearTimeout(this.timer);
    await this.poll();
  }

  private poll(): Promise<void> {
    // Si ya hay una consulta en curso, vale esa.
    this.polling ??= this.fetch().finally(() => {
      this.polling = null;
    });
    return this.polling;
  }

  private async fetch(): Promise<void> {
    try {
      this.current = await this.desktop.videoQueue();
      for (const listener of [...this.listeners]) listener(this.current);
    } catch (error) {
      console.error('No se ha podido consultar la cola de vídeos', error);
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => void this.poll(),
      this.current.jobs.some(isActive) ? BUSY_POLL_MS : IDLE_POLL_MS,
    );
  }
}

/**
 * Cuántos vídeos se pararían al cerrar: los que se generan o esperan su turno. Con la cola en pausa y nada en
 * marcha, ninguno: se cierra sin preguntar y siguen en pausa al volver.
 */
export function videosStoppedByClosing(queue: VideoQueue): number {
  if (queue.paused && !runningJob(queue)) return 0;
  return queue.jobs.filter(isActive).length;
}

/** La pregunta al cerrar con vídeos por generar (C6). */
export function describeClosing(videos: number): string {
  return videos === 1
    ? 'Queda 1 vídeo por generar. Si cierras, se parará y podrás reanudarlo al volver a abrir.'
    : `Quedan ${videos} vídeos por generar. Si cierras, se pararán y podrás reanudarlos al volver a abrir.`;
}

/** `Puesto en cola: va el 2.º`. */
export function describeQueued(position: number): string {
  return `Puesto en cola: va el ${position}.º`;
}

/** Lo de la barra de estado; vacío si no hay nada que decir. */
export function describeQueue(queue: VideoQueue): string {
  const running = runningJob(queue);
  const waiting = waitingJobs(queue).length;
  if (running) {
    // «Generando el vídeo: 42 %» ya dice de qué se trata; «Preparando el marcador», no.
    const progress = describeProgress(running);
    const text = /vídeo/i.test(progress) ? progress : `Vídeo · ${progress}`;
    return waiting > 0 ? `${text} · ${waiting} en cola` : text;
  }
  if (waiting > 0) return `Vídeo · ${waiting} ${queue.paused ? 'en pausa' : 'en cola'}`;
  switch (lastFinished(queue)?.state) {
    case 'done':
      return 'Vídeo terminado';
    case 'failed':
      return 'No se ha podido generar el vídeo';
    case 'cancelled':
      return 'Vídeo cancelado';
    default:
      return '';
  }
}
