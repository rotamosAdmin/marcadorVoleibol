import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { VideoJob, VideoQueue } from './desktop';
import {
  describeClosing,
  describeQueue,
  describeQueued,
  lastFinished,
  runningJob,
  VideoQueueWatcher,
  videosStoppedByClosing,
  visibleOutcome,
  waitingJobs,
} from './video-queue';

const job = (id: string, state: VideoJob['state'], projectId = 'p'): VideoJob => ({
  id,
  state,
  position: state === 'running' || state === 'waiting' ? 1 : null,
  projectId,
  projectName: 'Partido',
  name: `${id}.mp4`,
  limit: null,
  cancelling: false,
  phase: null,
  fraction: null,
  remainingSeconds: null,
  path: null,
  notices: [],
  error: null,
});

const queue = (...jobs: VideoJob[]): VideoQueue => ({ paused: false, jobs });
const paused = (...jobs: VideoJob[]): VideoQueue => ({ paused: true, jobs });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('separa el que está en marcha, los que esperan y el último terminado', () => {
  const all = queue(
    job('a', 'running'),
    job('b', 'waiting'),
    job('c', 'waiting'),
    job('d', 'failed', 'x'),
    job('e', 'done', 'y'),
  );
  expect(runningJob(all)?.id).toBe('a');
  expect(waitingJobs(all).map(({ id }) => id)).toEqual(['b', 'c']);
  expect(lastFinished(all)?.id).toBe('d');
  expect(lastFinished(all, 'y')?.id).toBe('e');
  expect(lastFinished(all, 'z')).toBeUndefined();
});

it('dice en qué puesto va', () => {
  expect(describeQueued(2)).toBe('Puesto en cola: va el 2.º');
});

it('consulta una sola vez para todos y avisa a cada uno', async () => {
  const videoQueue = vi.fn(async () => queue(job('a', 'running')));
  const watcher = new VideoQueueWatcher({ videoQueue });
  const first = vi.fn();
  const second = vi.fn();
  watcher.subscribe(first);
  watcher.subscribe(second);
  watcher.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(videoQueue).toHaveBeenCalledOnce();
  expect(first).toHaveBeenLastCalledWith(queue(job('a', 'running')));
  expect(second).toHaveBeenLastCalledWith(queue(job('a', 'running')));
});

it('consulta cada segundo con trabajos y cada tres sin ellos', async () => {
  let busy = true;
  const videoQueue = vi.fn(async () => queue(...(busy ? [job('a', 'running')] : [job('a', 'done')])));
  new VideoQueueWatcher({ videoQueue }).start();
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(1000);
  expect(videoQueue).toHaveBeenCalledTimes(2);
  busy = false;
  await vi.advanceTimersByTimeAsync(1000);
  expect(videoQueue).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(2999);
  expect(videoQueue).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(videoQueue).toHaveBeenCalledTimes(4);
});

it('refresh no duplica una consulta en curso', async () => {
  const videoQueue = vi.fn(async () => queue());
  const watcher = new VideoQueueWatcher({ videoQueue });
  await Promise.all([watcher.refresh(), watcher.refresh()]);
  expect(videoQueue).toHaveBeenCalledOnce();
});

it('si falla la consulta, sigue intentándolo', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const videoQueue = vi
    .fn<() => Promise<VideoQueue>>()
    .mockRejectedValueOnce(new Error('no'))
    .mockResolvedValue(queue(job('a', 'running')));
  const watcher = new VideoQueueWatcher({ videoQueue });
  watcher.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(watcher.queue.jobs).toEqual([]);
  await vi.advanceTimersByTimeAsync(3000);
  expect(watcher.queue.jobs).toHaveLength(1);
});

it('quien deja de escuchar no recibe más avisos', async () => {
  const watcher = new VideoQueueWatcher({ videoQueue: async () => queue() });
  const listener = vi.fn();
  const stop = watcher.subscribe(listener);
  stop();
  listener.mockClear();
  await watcher.refresh();
  expect(listener).not.toHaveBeenCalled();
});

it('la barra de estado cuenta los que esperan', () => {
  const running = { ...job('a', 'running'), phase: 'Generando el vídeo', fraction: 0.42 };
  expect(describeQueue(queue(running))).toBe('Generando el vídeo: 42 %');
  expect(describeQueue(queue(running, job('b', 'waiting'), job('c', 'waiting')))).toBe(
    'Generando el vídeo: 42 % · 2 en cola',
  );
  expect(describeQueue(queue({ ...running, phase: 'Preparando el marcador', fraction: null }))).toBe(
    'Vídeo · Preparando el marcador…',
  );
});

it.each([
  ['done', 'Vídeo terminado'],
  ['failed', 'No se ha podido generar el vídeo'],
  ['cancelled', 'Vídeo cancelado'],
] as const)('la barra de estado dice cómo acabó el último: %s', (state, text) => {
  expect(describeQueue(queue(job('a', state)))).toBe(text);
  expect(describeQueue(queue())).toBe('');
});

it('sin nada en marcha, solo dice cuántos esperan', () => {
  expect(describeQueue(queue(job('a', 'waiting'), job('b', 'waiting')))).toBe('Vídeo · 2 en cola');
  expect(describeQueue(paused(job('a', 'waiting'), job('b', 'waiting')))).toBe('Vídeo · 2 en pausa');
});

it('al cerrar, cuenta los vídeos que se pararían', () => {
  expect(videosStoppedByClosing(queue(job('a', 'running'), job('b', 'waiting'), job('c', 'done')))).toBe(2);
  expect(videosStoppedByClosing(queue(job('c', 'done')))).toBe(0);
  // En pausa no se para nada: siguen en pausa al volver a abrir.
  expect(videosStoppedByClosing(paused(job('a', 'waiting'), job('b', 'waiting')))).toBe(0);
});

it('la pregunta al cerrar dice que se podrán reanudar', () => {
  expect(describeClosing(1)).toBe(
    'Queda 1 vídeo por generar. Si cierras, se parará y podrás reanudarlo al volver a abrir.',
  );
  expect(describeClosing(3)).toBe(
    'Quedan 3 vídeos por generar. Si cierras, se pararán y podrás reanudarlos al volver a abrir.',
  );
});

it('no enseña el resultado anterior mientras hay un vídeo en marcha ni mientras se prepara', () => {
  const before = queue(job('old', 'cancelled'));
  expect(visibleOutcome(before, 'p', false)?.id).toBe('old');
  expect(visibleOutcome(before, 'p', true)).toBeNull();
  const running = queue(job('new', 'running'), job('old', 'cancelled'));
  expect(visibleOutcome(running, 'p', false)).toBeNull();
});

it('enseña el resultado del nuevo cuando acaba: cancelado o terminado', () => {
  expect(visibleOutcome(queue(job('new', 'cancelled'), job('old', 'done')), 'p', false)?.id).toBe('new');
  expect(visibleOutcome(queue(job('new', 'done'), job('old', 'cancelled')), 'p', false)?.state).toBe('done');
});

it('oculta el resultado si el vídeo en marcha es de otro proyecto', () => {
  const other = queue(job('x', 'running', 'otro'), job('old', 'done', 'p'));
  expect(visibleOutcome(other, 'p', false)).toBeNull();
});

it('con la cola en pausa o un vídeo esperando, sigue viéndose el resultado anterior', () => {
  const waiting = paused(job('w', 'waiting'), job('old', 'done'));
  expect(visibleOutcome(waiting, 'p', false)?.id).toBe('old');
});
