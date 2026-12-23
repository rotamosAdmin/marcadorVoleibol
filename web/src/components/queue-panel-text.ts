import { formatSize } from '../domain/size-limit';
import type { VideoJob, VideoQueue } from '../services/desktop';
import { isActive, runningJob, waitingJobs } from '../services/video-queue';
import { MODE_LABELS } from './size-limit-text';

/** Los tres apartados del panel «Trabajos pendientes», cada uno en su orden. */
export interface PanelSections {
  readonly running: VideoJob | undefined;
  readonly waiting: readonly VideoJob[];
  readonly finished: readonly VideoJob[];
}

export function panelSections(queue: VideoQueue): PanelSections {
  return {
    running: runningJob(queue),
    waiting: waitingJobs(queue),
    finished: queue.jobs.filter((job) => !isActive(job)),
  };
}

/** Solo los que esperan se mueven, y no más allá de los extremos. */
export function canMoveUp(queue: VideoQueue, job: VideoJob): boolean {
  return job.state === 'waiting' && waitingJobs(queue)[0]?.id !== job.id;
}

export function canMoveDown(queue: VideoQueue, job: VideoJob): boolean {
  return job.state === 'waiting' && waitingJobs(queue).at(-1)?.id !== job.id;
}

/** `Peso máximo: 2,0 GB · Lento`; vacío si se eligió una calidad. */
export function describeJobLimit(job: VideoJob): string {
  return job.limit ? `Peso máximo: ${formatSize(job.limit.maxBytes)} · ${MODE_LABELS[job.limit.mode]}` : '';
}

/** Cómo acabó un trabajo que ya no está en marcha ni espera. */
export function describeFinished(job: VideoJob): string {
  switch (job.state) {
    case 'done':
      return 'Terminado';
    case 'failed':
      return job.error ? `No se ha podido generar. ${job.error}` : 'No se ha podido generar';
    case 'cancelled':
      return 'Cancelado';
    case 'running':
    case 'waiting':
      return '';
  }
}

/**
 * Lo que cambia de estado entre dos fotos de la cola, para la región viva. El porcentaje no entra: cambia
 * cada segundo y los lectores de pantalla no deben repetirlo.
 */
export function describeChanges(before: VideoQueue, after: VideoQueue): string[] {
  const notes: string[] = [];
  const earlier = new Map(before.jobs.map((job) => [job.id, job]));
  for (const job of after.jobs) {
    const old = earlier.get(job.id);
    if (!old || old.state === job.state) continue;
    switch (job.state) {
      case 'running':
        notes.push(`Empieza a generarse «${job.name}»`);
        break;
      case 'done':
        notes.push(`Terminado: «${job.name}»`);
        break;
      case 'failed':
        notes.push(`No se ha podido generar «${job.name}»`);
        break;
      case 'cancelled':
        notes.push(`Cancelado: «${job.name}»`);
        break;
      case 'waiting':
        break;
    }
  }
  const later = new Set(after.jobs.map(({ id }) => id));
  for (const job of before.jobs) {
    if (isActive(job) && !later.has(job.id)) notes.push(`Quitado de la cola: «${job.name}»`);
  }
  return notes;
}

/** El puesto de un trabajo entre los que esperan, a partir de 1, o `null` si ya no espera. */
export function waitingPlace(queue: VideoQueue, jobId: string): number | null {
  const index = waitingJobs(queue).findIndex(({ id }) => id === jobId);
  return index < 0 ? null : index + 1;
}

/** Lo de la portada; vacío si no hay trabajos. */
export function describeHomeQueue(queue: VideoQueue): string {
  const active = queue.jobs.filter(isActive).length;
  if (active === 0) return queue.jobs.length > 0 ? 'Ver los vídeos generados' : '';
  const where = queue.paused && !runningJob(queue) ? 'en pausa' : 'en cola';
  if (active === 1) return runningJob(queue) ? 'Generando un vídeo' : `1 vídeo ${where}`;
  return `${active} vídeos ${where}`;
}

/**
 * Lo que obliga a dibujar el panel de nuevo: todo salvo lo que cambia cada segundo (fase, porcentaje y
 * tiempo restante), que se actualiza en su sitio para no perder el foco.
 */
export function structureKey(queue: VideoQueue): string {
  return JSON.stringify([
    queue.paused,
    queue.jobs.map(({ id, state, cancelling, name, projectName, limit, path, error, notices }) => [
      id,
      state,
      cancelling,
      name,
      projectName,
      limit,
      path,
      error,
      notices,
    ]),
  ]);
}
