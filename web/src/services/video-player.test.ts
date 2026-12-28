import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_ADJUSTMENTS } from '../domain/image-adjustments';
import { VideoPlayer } from './video-player';

/** Lo que usa el reproductor de un `<video>`. */
class FakeVideo extends EventTarget {
  src = '';
  currentTime = 0;
  duration = 3600;
  videoWidth = 1920;
  videoHeight = 1080;
  paused = true;
  pause = () => void (this.paused = true);
  play = async () => void (this.paused = false);
  removeAttribute = () => void (this.src = '');
  load = () => void (this.currentTime = 0);
  fire = (type: string) => void this.dispatchEvent(new Event(type));
}

let media: FakeVideo;
let paths: Record<string, string | null>;
let missing: Set<string>;
let chosen: string | null;
let player: VideoPlayer;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  media = new FakeVideo();
  paths = { a: 'C:\\set 1.mp4', b: 'C:\\set 2.mp4', c: null };
  missing = new Set();
  chosen = null;
  player = new VideoPlayer(
    {
      playVideo: async (path) => (missing.has(path) ? null : `http://video/${path}`),
      chooseVideo: async () => chosen,
    },
    {
      get: (id) => ({
        video: paths[id] ?? null,
        folder: null,
        quality: 'balanced',
        name: null,
        maxBytes: null,
        unit: 'GB',
        mode: 'fast',
        image: NO_ADJUSTMENTS,
      }),
      set: async (id, change) => void (paths[id] = change.video ?? null),
    },
    media as unknown as HTMLVideoElement,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const openReady = async (id: string) => {
  await player.open(id);
  media.fire('loadedmetadata');
};

describe('abrir el vídeo del proyecto', () => {
  it('con él abierto da su momento en milisegundos enteros', async () => {
    expect(player.timeMs).toBeNull();
    await openReady('a');
    media.currentTime = 1110.2004;
    expect(player.status).toBe('ready');
    expect(player.timeMs).toBe(1_110_200);
    expect(player.durationMs).toBe(3_600_000);
  });

  it('volver a abrirlo no pierde el momento', async () => {
    await openReady('a');
    media.currentTime = 750;
    await player.open('a');
    expect(player.timeMs).toBe(750_000);
  });

  it('cada proyecto recuerda el suyo', async () => {
    await openReady('a');
    media.currentTime = 750;
    await openReady('b');
    expect(player.timeMs).toBe(0);
    await openReady('a');
    expect(player.timeMs).toBe(750_000);
  });

  it('otro vídeo del mismo proyecto empieza por el principio', async () => {
    await openReady('a');
    media.currentTime = 750;
    chosen = 'C:\\otro.mp4';
    await player.choose();
    media.fire('loadedmetadata');
    expect(paths.a).toBe('C:\\otro.mp4');
    expect(player.timeMs).toBe(0);
  });

  it('sin vídeo, o sin elegir ninguno, no hay momento', async () => {
    await player.open('c');
    await player.choose();
    expect(player.status).toBe('none');
    expect(player.timeMs).toBeNull();
  });

  it('avisa de uno movido y lo abre si vuelve', async () => {
    missing.add('C:\\set 1.mp4');
    await player.open('a');
    expect(player.status).toBe('missing');
    missing.clear();
    await openReady('a');
    expect(player.status).toBe('ready');
  });

  it.each([
    ['no se puede cargar', 'error', 1920],
    ['solo se oye', 'loadedmetadata', 0],
  ])('un formato que %s no cuenta como abierto', async (_, event, width) => {
    await player.open('a');
    media.videoWidth = width;
    media.fire(event);
    expect(player.status).toBe('unplayable');
    expect(player.timeMs).toBeNull();
  });
});

describe('moverse por el vídeo', () => {
  it('retrocede y avanza sin salirse', async () => {
    await openReady('a');
    media.currentTime = 750;
    player.skip(-5000);
    expect(player.timeMs).toBe(745_000);
    player.seek(-3000);
    expect(player.timeMs).toBe(0);
    player.seek(4_000_000);
    expect(player.timeMs).toBe(3_600_000);
  });

  it('reproduce y pausa', async () => {
    await openReady('a');
    player.toggle();
    expect(media.paused).toBe(false);
    player.toggle();
    expect(media.paused).toBe(true);
  });
});
