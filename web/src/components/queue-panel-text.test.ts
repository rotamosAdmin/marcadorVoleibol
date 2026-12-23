import { expect, it } from 'vitest';
import type { VideoJob, VideoQueue } from '../services/desktop';
import {
  canMoveDown,
  canMoveUp,
  describeChanges,
  describeFinished,
  describeHomeQueue,
  describeJobLimit,
  panelSections,
  structureKey,
  waitingPlace,
} from './queue-panel-text';

const job = (id: string, state: VideoJob['state'], extra: Partial<VideoJob> = {}): VideoJob => ({
  id,
  state,
  position: null,
  projectId: 'p',
  projectName: 'Partido',
  name: `Vídeo ${id}`,
  limit: null,
  cancelling: false,
  phase: null,
  fraction: null,
  remainingSeconds: null,
  path: null,
  notices: [],
  error: null,
  ...extra,
});

const queue = (...jobs: VideoJob[]): VideoQueue => ({ paused: false, jobs });

const three = queue(job('a', 'running'), job('b', 'waiting'), job('c', 'waiting'), job('d', 'done'), job('e', 'failed'));

it('reparte los trabajos en los tres apartados, cada uno en su orden', () => {
  const { running, waiting, finished } = panelSections(three);
  expect(running?.id).toBe('a');
  expect(waiting.map(({ id }) => id)).toEqual(['b', 'c']);
  expect(finished.map(({ id }) => id)).toEqual(['d', 'e']);
});

it('sin trabajos, los apartados están vacíos', () => {
  const { running, waiting, finished } = panelSections(queue());
  expect(running).toBeUndefined();
  expect(waiting).toEqual([]);
  expect(finished).toEqual([]);
});

it('solo se sube o se baja lo que espera, sin pasar de los extremos', () => {
  const [a, b, c, d] = three.jobs as [VideoJob, VideoJob, VideoJob, VideoJob];
  expect([canMoveUp(three, a), canMoveDown(three, a)]).toEqual([false, false]);
  expect([canMoveUp(three, b), canMoveDown(three, b)]).toEqual([false, true]);
  expect([canMoveUp(three, c), canMoveDown(three, c)]).toEqual([true, false]);
  expect([canMoveUp(three, d), canMoveDown(three, d)]).toEqual([false, false]);
});

it('el único que espera no se puede mover', () => {
  const only = queue(job('a', 'running'), job('b', 'waiting'));
  expect([canMoveUp(only, only.jobs[1]!), canMoveDown(only, only.jobs[1]!)]).toEqual([false, false]);
});

it('dice el peso máximo con su modo, y nada si se eligió una calidad', () => {
  const GB = 1024 ** 3;
  expect(describeJobLimit(job('a', 'waiting', { limit: { maxBytes: 2 * GB, mode: 'slow' } }))).toBe(
    'Peso máximo: 2,0 GB · Lento',
  );
  expect(describeJobLimit(job('a', 'waiting', { limit: { maxBytes: 500 * 1024 ** 2, mode: 'fast' } }))).toBe(
    'Peso máximo: 500,0 MB · Rápido',
  );
  expect(describeJobLimit(job('a', 'waiting'))).toBe('');
});

it('dice cómo ha acabado un trabajo', () => {
  expect(describeFinished(job('a', 'done'))).toBe('Terminado');
  expect(describeFinished(job('a', 'cancelled'))).toBe('Cancelado');
  expect(describeFinished(job('a', 'failed', { error: 'No se encuentra el vídeo del partido.' }))).toBe(
    'No se ha podido generar. No se encuentra el vídeo del partido.',
  );
  expect(describeFinished(job('a', 'failed'))).toBe('No se ha podido generar');
});

it('anuncia los cambios de estado y no el porcentaje', () => {
  const before = queue(job('a', 'running', { fraction: 0.4 }), job('b', 'waiting'), job('c', 'waiting'));
  const progress = queue(job('a', 'running', { fraction: 0.5 }), job('b', 'waiting'), job('c', 'waiting'));
  expect(describeChanges(before, progress)).toEqual([]);

  const next = queue(job('a', 'done'), job('b', 'running'), job('c', 'waiting'));
  expect(describeChanges(before, next)).toEqual(['Terminado: «Vídeo a»', 'Empieza a generarse «Vídeo b»']);
});

it('anuncia lo que falla, lo que se cancela y lo que se quita', () => {
  const before = queue(job('a', 'running'), job('b', 'waiting'), job('c', 'waiting'));
  expect(describeChanges(before, queue(job('a', 'failed'), job('b', 'waiting'), job('c', 'waiting')))).toEqual([
    'No se ha podido generar «Vídeo a»',
  ]);
  expect(describeChanges(before, queue(job('a', 'cancelled'), job('b', 'waiting'), job('c', 'waiting')))).toEqual([
    'Cancelado: «Vídeo a»',
  ]);
  expect(describeChanges(before, queue(job('a', 'running'), job('c', 'waiting')))).toEqual([
    'Quitado de la cola: «Vídeo b»',
  ]);
});

it('no anuncia lo que ya estaba al abrir ni quitar un terminado', () => {
  const before = queue(job('a', 'done'));
  expect(describeChanges(before, before)).toEqual([]);
  expect(describeChanges(before, queue())).toEqual([]);
});

it('dice el puesto de un trabajo entre los que esperan', () => {
  expect(waitingPlace(three, 'b')).toBe(1);
  expect(waitingPlace(three, 'c')).toBe(2);
  expect(waitingPlace(three, 'a')).toBeNull();
  expect(waitingPlace(three, 'x')).toBeNull();
});

it('la línea de la portada cuenta los que se generan o esperan, y calla sin trabajos', () => {
  expect(describeHomeQueue(queue())).toBe('');
  expect(describeHomeQueue(queue(job('a', 'running')))).toBe('Generando un vídeo');
  expect(describeHomeQueue(queue(job('a', 'waiting')))).toBe('1 vídeo en cola');
  expect(describeHomeQueue(three)).toBe('3 vídeos en cola');
  expect(describeHomeQueue(queue(job('a', 'done')))).toBe('Ver los vídeos generados');
  const paused = { paused: true, jobs: [job('a', 'waiting'), job('b', 'waiting'), job('c', 'waiting')] };
  expect(describeHomeQueue(paused)).toBe('3 vídeos en pausa');
  expect(describeHomeQueue({ paused: true, jobs: [job('a', 'waiting')] })).toBe('1 vídeo en pausa');
});

it('la clave de estructura ignora el avance pero no el estado ni el orden', () => {
  const a = queue(job('a', 'running', { fraction: 0.1, phase: 'Generando el vídeo', remainingSeconds: 90 }), job('b', 'waiting'));
  const later = queue(job('a', 'running', { fraction: 0.6, phase: 'Generando el vídeo', remainingSeconds: 30 }), job('b', 'waiting'));
  expect(structureKey(later)).toBe(structureKey(a));
  expect(structureKey(queue(job('a', 'running'), job('b', 'waiting'), job('c', 'waiting')))).not.toBe(
    structureKey(queue(job('a', 'running'), job('c', 'waiting'), job('b', 'waiting'))),
  );
  expect(structureKey(queue(job('a', 'running', { cancelling: true })))).not.toBe(structureKey(queue(job('a', 'running'))));
});
