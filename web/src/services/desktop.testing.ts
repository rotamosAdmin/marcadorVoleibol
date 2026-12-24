import type { Desktop, VideoJob, VideoQueue } from './desktop';

type QueueCalls = Pick<
  Desktop,
  'enqueueVideo' | 'videoQueue' | 'cancelVideo' | 'moveVideo' | 'moveVideoTo' | 'removeVideo' | 'resumeVideos' | 'openVideoFolder'
>;

/** Una llamada de la cola que se puede hacer fallar. */
export type QueueCall = keyof QueueCalls;

/**
 * Un escritorio falso solo con la cola de vídeos, en memoria, para probar pantallas sin el `.exe`.
 * Imita lo que cuenta de verdad: en marcha primero, luego los que esperan en su orden y los terminados
 * (el último, primero). Las pruebas lo mueven con `start`, `finish` y `failOnce`.
 */
export class FakeVideoDesktop implements QueueCalls {
  paused = false;
  /** Las llamadas hechas, en orden: `['moveVideo', 'b', -1]`. */
  readonly calls: unknown[][] = [];
  readonly opened: string[] = [];
  private jobs: VideoJob[] = [];
  private failing = new Set<QueueCall>();
  private counter = 0;

  /** Pone un trabajo en la cola, como al pedir generar un vídeo; devuelve su identificador. */
  add(name: string, overrides: Partial<VideoJob> = {}): string {
    const id = `job-${++this.counter}`;
    this.jobs.push({
      id,
      state: 'waiting',
      position: null,
      projectId: 'p1',
      projectName: 'Final',
      name,
      limit: null,
      cancelling: false,
      phase: null,
      fraction: null,
      remainingSeconds: null,
      path: null,
      notices: [],
      error: null,
      ...overrides,
    });
    return id;
  }

  /** Pasa un trabajo a «en marcha». */
  start(id: string, progress: Partial<VideoJob> = {}): void {
    this.patch(id, { state: 'running', phase: 'Codificando', fraction: 0.25, ...progress });
  }

  /** Pasa un trabajo a un estado final. */
  finish(id: string, state: 'done' | 'failed' | 'cancelled', extra: Partial<VideoJob> = {}): void {
    const path = state === 'done' ? `C:/videos/${this.find(id).name}` : null;
    this.patch(id, { state, path, cancelling: false, ...extra });
  }

  /** La siguiente llamada a esa función lanza un error. */
  failOnce(call: QueueCall): void {
    this.failing.add(call);
  }

  /** Los identificadores de los que esperan, en orden. */
  waitingIds(): string[] {
    return this.jobs.filter((job) => job.state === 'waiting').map((job) => job.id);
  }

  /** El trabajo con ese identificador, tal como está ahora. */
  find(id: string): VideoJob {
    const job = this.jobs.find((candidate) => candidate.id === id);
    if (!job) throw new Error(`No hay ningún trabajo ${id}`);
    return job;
  }

  has(id: string): boolean {
    return this.jobs.some((job) => job.id === id);
  }

  async enqueueVideo(id: string): Promise<number> {
    this.enter('enqueueVideo', id);
    this.add(id);
    return this.waitingIds().length;
  }

  async videoQueue(): Promise<VideoQueue> {
    this.enter('videoQueue');
    const active = (job: VideoJob) => job.state === 'running' || job.state === 'waiting';
    const ordered = [
      ...this.jobs.filter((job) => job.state === 'running'),
      ...this.jobs.filter((job) => job.state === 'waiting'),
      ...this.jobs.filter((job) => !active(job)).reverse(),
    ];
    let place = 0;
    return { paused: this.paused, jobs: ordered.map((job) => ({ ...job, position: active(job) ? ++place : null })) };
  }

  async cancelVideo(jobId: string): Promise<boolean> {
    this.enter('cancelVideo', jobId);
    const job = this.find(jobId);
    if (job.state === 'running') this.patch(jobId, { state: 'cancelled' });
    else if (job.state === 'waiting') this.patch(jobId, { state: 'cancelled' });
    else return false;
    return true;
  }

  async moveVideo(jobId: string, offset: -1 | 1): Promise<boolean> {
    this.enter('moveVideo', jobId, offset);
    const waiting = this.waitingIds();
    const from = waiting.indexOf(jobId);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= waiting.length) return false;
    return this.reorder(jobId, to);
  }

  async moveVideoTo(jobId: string, place: number): Promise<boolean> {
    this.enter('moveVideoTo', jobId, place);
    const waiting = this.waitingIds();
    if (!waiting.includes(jobId) || place < 1 || place > waiting.length) return false;
    return this.reorder(jobId, place - 1);
  }

  async removeVideo(jobId: string): Promise<boolean> {
    this.enter('removeVideo', jobId);
    const job = this.jobs.find((candidate) => candidate.id === jobId);
    if (!job || job.state === 'running') return false;
    this.jobs = this.jobs.filter((candidate) => candidate !== job);
    return true;
  }

  async resumeVideos(): Promise<void> {
    this.enter('resumeVideos');
    this.paused = false;
  }

  async openVideoFolder(jobId: string): Promise<void> {
    this.enter('openVideoFolder', jobId);
    this.opened.push(jobId);
  }

  /** Cuenta la llamada y la hace fallar si se pidió. */
  private enter(call: QueueCall, ...args: unknown[]): void {
    this.calls.push([call, ...args]);
    if (this.failing.delete(call)) throw new Error(`Fallo simulado en ${call}`);
  }

  private patch(id: string, change: Partial<VideoJob>): void {
    this.jobs = this.jobs.map((job) => (job.id === id ? { ...job, ...change } : job));
  }

  /** Deja el trabajo en el puesto `index` (desde 0) entre los que esperan. */
  private reorder(jobId: string, index: number): boolean {
    const waiting = this.waitingIds().filter((id) => id !== jobId);
    waiting.splice(index, 0, jobId);
    const others = this.jobs.filter((job) => job.state !== 'waiting');
    this.jobs = [...others, ...waiting.map((id) => this.find(id))];
    return true;
  }
}
