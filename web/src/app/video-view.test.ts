// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/create-project';
import { appendEvent, createEvent } from '../domain/event-list';
import { NO_ADJUSTMENTS, type ImageAdjustments } from '../domain/image-adjustments';
import type { Project } from '../domain/project';
import { proposeSet } from '../domain/volleyball-rules';
import type { Desktop, VideoCheck, VideoFrameCheck, VideoPreview, VideoQueue } from '../services/desktop';
import { MemoryProjectRepository } from '../services/memory-repositories.testing';
import { ProjectStore } from '../services/project-store';
import { VideoQueueWatcher } from '../services/video-queue';
import { DesktopSettings } from '../storage/desktop-settings';
import { VideoSettings } from '../storage/video-settings';
import { buttonNamed, groupOf, named, setChecked, type } from '../util/dom.testing';
import type { AppContext } from './app-context';
import { createVideoView } from './video-view';

/** Dos píxeles grises: lo que «decodifica» cualquier fotograma. */
const PICTURE = { width: 2, height: 1, data: new Uint8ClampedArray([100, 100, 100, 255, 100, 100, 100, 255]) };
vi.mock('../services/picture-loader', () => ({ loadPicture: async () => PICTURE }));
// Sin tipografías en jsdom: ni se mide ni se empaqueta.
vi.mock('../services/save-copy', () => ({ createPackage: async () => new Blob() }));
vi.mock('../services/text-measurer', () => ({ loadTextMeasurer: () => new Promise(() => {}) }));

const CHECK: VideoCheck = {
  found: true,
  name: 'set1.mp4',
  folder: 'C:\\Vídeos',
  width: 1920,
  height: 1080,
  durationMs: 1_800_000,
  errors: [],
  warnings: [],
};
const FRAME: VideoFrameCheck = { errors: [], frame: { image: 'x', matrix: 'bt709' } };

/** Lo último pintado en la imagen: el rojo del primer píxel. */
let painted: number | null;
let controller: AbortController;
let videos: VideoSettings;
let store: ProjectStore;
let project: Project;
let view: HTMLElement;
let check: VideoCheck;
const videoFrame = vi.fn<Desktop['videoFrame']>();
const prepareVideo = vi.fn<Desktop['prepareVideo']>();
const enqueueVideo = vi.fn<Desktop['enqueueVideo']>();
const suggestAdjustments = vi.fn<Desktop['suggestAdjustments']>();
const startPreview = vi.fn<Desktop['startPreview']>();
const previewStatus = vi.fn<Desktop['previewStatus']>();
const cancelPreview = vi.fn<Desktop['cancelPreview']>();
const chooseVideo = vi.fn<Desktop['chooseVideo']>();
const PREVIEW: VideoPreview = {
  state: 'done',
  phase: null,
  fraction: null,
  remainingSeconds: null,
  startMs: 75_000,
  url: 'http://127.0.0.1/x/preview?1',
  error: null,
};

const EMPTY_QUEUE: VideoQueue = { paused: false, jobs: [] };

function playedProject(): Project {
  const empty = createProject({ name: 'Final' });
  const set = createEvent(
    { type: 'set_start', videoTimeMs: 75_000, payload: proposeSet(empty, 1) },
    new Date('2026-12-01T10:00:00Z'),
  );
  return { ...empty, events: appendEvent(empty, set) };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  painted = null;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: (image: ImageData) => (painted = image.data[0]!),
  } as unknown as ReturnType<HTMLCanvasElement['getContext']>);
  check = CHECK;
  videoFrame.mockReset().mockResolvedValue(FRAME);
  prepareVideo.mockReset().mockResolvedValue({ id: '1', errors: [], warnings: [] });
  enqueueVideo.mockReset().mockResolvedValue(1);
  suggestAdjustments.mockReset().mockResolvedValue({ errors: [], adjustments: { ...NO_ADJUSTMENTS, brightness: 30 } });
  startPreview.mockReset().mockResolvedValue('p1');
  previewStatus.mockReset().mockResolvedValue(PREVIEW);
  cancelPreview.mockReset().mockResolvedValue(true);
  chooseVideo.mockReset().mockResolvedValue('C:\\otro.mp4');
  // jsdom no reproduce vídeo.
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  let content: string | null = null;
  videos = new VideoSettings(
    await DesktopSettings.load({
      readSettings: async () => content,
      saveSettings: async (next) => void (content = next),
    }),
  );
  store = new ProjectStore(new MemoryProjectRepository());
  project = playedProject();
  await store.add(project);
  await videos.set(project.id, { video: 'C:\\set1.mp4' });
  controller = new AbortController();
});

afterEach(() => {
  controller.abort();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function mount() {
  const desktop = {
    checkVideo: async () => check,
    estimateLimit: async () => ({ errors: [], limit: null }),
    videoFrame,
    prepareVideo,
    enqueueVideo,
    suggestAdjustments,
    startPreview,
    previewStatus,
    cancelPreview,
    chooseVideo,
    videoQueue: async () => EMPTY_QUEUE,
  } as unknown as Desktop;
  const queue = new VideoQueueWatcher(desktop);
  view = createVideoView(store, controller.signal, { desktop, videos, queue } as unknown as AppContext);
  document.body.append(view);
  await settle();
}

const settle = () => vi.advanceTimersByTimeAsync(500);
const panel = () => view.querySelector('details')!;
const header = () => panel().querySelector('summary')!.textContent;
const slider = (name: string) => named(panel(), name);
const move = async (name: string, value: number) => {
  type(slider(name), String(value));
  await settle();
};
const click = async (name: string) => {
  buttonNamed(view, name).click();
  await settle();
};
/** Despliega el grupo y espera a la imagen. */
async function open() {
  panel().open = true;
  panel().dispatchEvent(new Event('toggle'));
  await settle();
}
const image = (change: Partial<ImageAdjustments>) => ({ ...NO_ADJUSTMENTS, ...change });
const savedImage = () => videos.get(project.id).image;

describe('grupo «Imagen»', () => {
  it('no aparece sin vídeo', async () => {
    await videos.set(project.id, { video: null });
    await mount();
    expect(panel().hidden).toBe(true);
  });

  it('no aparece si el vídeo ya no está', async () => {
    check = { ...CHECK, found: false, width: null, height: null, durationMs: null };
    await mount();
    expect(panel().hidden).toBe(true);
  });

  it('aparece aunque el vídeo no se pueda generar', async () => {
    check = { ...CHECK, errors: ['No vale.'] };
    await mount();
    expect(panel().hidden).toBe(false);
  });

  it('plegado de partida, dice si hay ajustes y no pide la imagen hasta desplegarlo', async () => {
    await videos.set(project.id, { image: image({ brightness: 30 }) });
    await mount();
    expect(panel().open).toBe(false);
    expect(header()).toBe('ImagenCon ajustes');
    expect(slider('Brillo').value).toBe('30');
    expect(videoFrame).not.toHaveBeenCalled();
    await open();
    expect(videoFrame).toHaveBeenCalledOnce();
  });

  it('empieza en el primer evento con tiempo y, sin él, a un tercio', async () => {
    await mount();
    await open();
    expect(videoFrame).toHaveBeenLastCalledWith('C:\\set1.mp4', 75_000);
    expect(slider('Momento').value).toBe('01:15');

    controller.abort();
    document.body.replaceChildren();
    controller = new AbortController();
    await store.add({ ...createProject({ name: 'Otro' }) });
    await videos.set(store.state.project!.id, { video: 'C:\\set2.mp4' });
    await mount();
    await open();
    expect(videoFrame).toHaveBeenLastCalledWith('C:\\set2.mp4', 600_000);
  });

  it('se puede elegir otro momento; vale solo el último', async () => {
    await mount();
    await open();
    videoFrame.mockClear();
    const range = slider('Momento en el vídeo');
    type(range, '100000');
    type(range, '200000');
    await settle();
    expect(videoFrame.mock.calls).toEqual([['C:\\set1.mp4', 200_000]]);

    type(slider('Momento'), '12:30');
    await settle();
    expect(videoFrame).toHaveBeenLastCalledWith('C:\\set1.mp4', 750_000);
    expect(range.getAttribute('aria-valuetext')).toBe('12:30');

    // Más allá del final, el último instante; lo que no es un tiempo, se deshace.
    type(slider('Momento'), '59:00');
    await settle();
    expect(videoFrame).toHaveBeenLastCalledWith('C:\\set1.mp4', 1_799_999);
    type(slider('Momento'), 'x');
    expect(slider('Momento').value).toBe('29:59');
  });

  it('la imagen cambia al mover un control y se compara con la original', async () => {
    await mount();
    await open();
    expect(painted).toBe(100);
    videoFrame.mockClear();

    slider('Brillo').value = '50';
    slider('Brillo').dispatchEvent(new Event('input'));
    await settle();
    expect(painted).toBeGreaterThan(115);
    // Sin soltarlo aún no se guarda.
    expect(savedImage()).toEqual(NO_ADJUSTMENTS);

    const compare = groupOf(panel(), 'Imagen mostrada');
    const [original, adjusted] = [...compare.querySelectorAll('input')];
    setChecked(original!, true);
    await settle();
    expect(painted).toBe(100);
    setChecked(adjusted!, true);
    await settle();
    expect(painted).toBeGreaterThan(115);
    expect(videoFrame).not.toHaveBeenCalled();
  });

  it('si no se puede leer la imagen, se avisa y los ajustes se pueden cambiar', async () => {
    videoFrame.mockResolvedValue({ errors: ['No se puede leer la imagen de ese momento.'], frame: null });
    await mount();
    await open();
    expect(panel().querySelector('[role="alert"]')!.textContent).toBe('No se puede leer la imagen de ese momento.');
    expect(panel().querySelector('canvas')!.hidden).toBe(true);
    await move('Contraste', 20);
    expect(savedImage()).toEqual(image({ contrast: 20 }));
  });

  it('avisa también si falla la llamada', async () => {
    videoFrame.mockRejectedValue(new Error('roto'));
    await mount();
    await open();
    expect(panel().querySelector('[role="alert"]')!.textContent).toBe('No se puede leer la imagen de ese momento.');
  });

  it('guarda lo elegido y «Restablecer» lo pone a 0', async () => {
    await mount();
    expect(buttonNamed(view, 'Restablecer').disabled).toBe(true);
    await move('Brillo', 30);
    await move('Temperatura', -12);
    expect(savedImage()).toEqual(image({ brightness: 30, temperature: -12 }));
    expect(header()).toBe('ImagenCon ajustes');
    await click('Restablecer');
    expect(savedImage()).toEqual(NO_ADJUSTMENTS);
    expect(slider('Temperatura').value).toBe('0');
    expect(header()).toBe('ImagenSin ajustes');
  });

  it('«Usar los últimos» solo aparece si otro proyecto tiene ajustes, y los copia', async () => {
    await mount();
    expect(buttonNamed(view, 'Usar los últimos').hidden).toBe(true);
    await move('Brillo', 10);
    expect(buttonNamed(view, 'Usar los últimos').hidden).toBe(true);

    await videos.set('otro', { image: image({ shadows: 40 }) });
    controller.abort();
    document.body.replaceChildren();
    controller = new AbortController();
    await mount();
    await click('Usar los últimos');
    expect(savedImage()).toEqual(image({ shadows: 40 }));
    await move('Sombras', 5);
    expect(videos.get('otro').image).toEqual(image({ shadows: 40 }));
  });

  it('genera con los ajustes', async () => {
    await mount();
    await move('Saturación', 25);
    await click('Generar vídeo');
    expect(prepareVideo.mock.calls[0]![2].image).toEqual(image({ saturation: 25 }));
    expect(enqueueVideo).toHaveBeenCalledWith('1');
  });

  it('sin ajustes genera como antes', async () => {
    await mount();
    await click('Generar vídeo');
    expect(prepareVideo.mock.calls[0]![2].image).toBeNull();
  });
});

const player = () => panel().querySelector('video')!;
const shown = (name: string) => !buttonNamed(panel(), name).hidden;
const statusText = () => panel().querySelector('[role="status"]')!.textContent;
const alerts = () => [...panel().querySelectorAll('[role="alert"]')].map((node) => node.textContent).join('');

describe('«Automático»', () => {
  it('pone los valores propuestos, que se pueden retocar', async () => {
    await mount();
    await click('Automático');
    expect(suggestAdjustments).toHaveBeenCalledWith('C:\\set1.mp4');
    expect(savedImage()).toEqual(image({ brightness: 30 }));
    expect(slider('Brillo').value).toBe('30');
    expect(statusText()).toBe('');
    await move('Contraste', -10);
    expect(savedImage()).toEqual(image({ brightness: 30, contrast: -10 }));
  });

  it('indica que está calculando y no se pide dos veces', async () => {
    suggestAdjustments.mockReturnValue(new Promise(() => {}));
    await mount();
    await click('Automático');
    await click('Automático');
    expect(statusText()).toBe('Analizando…');
    expect(buttonNamed(view, 'Automático').getAttribute('aria-disabled')).toBe('true');
    expect(suggestAdjustments).toHaveBeenCalledOnce();
  });

  it('dice que la imagen ya está bien y deja todo a 0', async () => {
    suggestAdjustments.mockResolvedValue({ errors: [], adjustments: NO_ADJUSTMENTS });
    await mount();
    await move('Brillo', 20);
    await click('Automático');
    expect(savedImage()).toEqual(NO_ADJUSTMENTS);
    expect(statusText()).toBe('La imagen ya está bien.');
    await move('Brillo', 5);
    expect(statusText()).toBe('');
  });

  it('avisa si no se puede analizar y conserva los valores', async () => {
    suggestAdjustments.mockRejectedValue(new Error('roto'));
    await mount();
    await move('Brillo', 20);
    await click('Automático');
    expect(alerts()).toBe('No se ha podido analizar la grabación.');
    expect(savedImage()).toEqual(image({ brightness: 20 }));
  });

  it('no aplica el resultado si entretanto se cambia de vídeo', async () => {
    let answer!: (value: Awaited<ReturnType<Desktop['suggestAdjustments']>>) => void;
    suggestAdjustments.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await mount();
    await click('Automático');
    view.querySelector<HTMLButtonElement>('[data-testid="choose-video"]')!.click();
    await settle();
    answer({ errors: [], adjustments: image({ brightness: 30 }) });
    await settle();
    expect(savedImage()).toEqual(NO_ADJUSTMENTS);
    expect(statusText()).toBe('');
  });
});

describe('«Previsualizar 30 segundos»', () => {
  const preview = async () => {
    await open();
    await click('Previsualizar 30 segundos');
  };

  it('pide el fragmento desde el momento elegido y lo muestra en el sitio de la imagen', async () => {
    await mount();
    await move('Brillo', 30);
    await preview();
    expect(startPreview.mock.calls[0]![1]).toEqual({
      video: 'C:\\set1.mp4',
      ms: 75_000,
      quality: 'balanced',
      maxBytes: null,
      mode: 'fast',
      shortSide: null,
      image: image({ brightness: 30 }),
    });
    expect(player().hidden).toBe(false);
    expect(player().getAttribute('src')).toBe(PREVIEW.url);
    expect(panel().querySelector('canvas')!.classList).toContain('image-panel__replaced');
    expect(enqueueVideo).not.toHaveBeenCalled();

    await click('Volver a la imagen');
    expect(player().hidden).toBe(true);
    expect(player().hasAttribute('src')).toBe(false);
    expect(panel().querySelector('canvas')!.classList).not.toContain('image-panel__replaced');
    expect(cancelPreview).toHaveBeenCalledWith('p1');
  });

  it('muestra el avance y se puede cancelar', async () => {
    previewStatus.mockResolvedValue({
      ...PREVIEW,
      state: 'running',
      url: null,
      phase: 'Generando el vídeo',
      fraction: 0.4,
      remainingSeconds: 30,
    });
    await mount();
    await preview();
    expect(panel().textContent).toContain('Generando el vídeo: 40 % · queda menos de 1 min');
    expect(shown('Previsualizar 30 segundos')).toBe(false);
    await click('Cancelar');
    expect(cancelPreview).toHaveBeenCalledWith('p1');
    expect(shown('Previsualizar 30 segundos')).toBe(true);
    previewStatus.mockClear();
    await settle();
    expect(previewStatus).not.toHaveBeenCalled();
  });

  it('si se cancela mientras se pide, se detiene al saber cuál es', async () => {
    let answer!: (id: string) => void;
    startPreview.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await mount();
    await preview();
    await click('Cancelar');
    answer('p1');
    await settle();
    expect(cancelPreview).toHaveBeenCalledWith('p1');
    expect(previewStatus).not.toHaveBeenCalled();
  });

  it('vuelve a la imagen al cambiar un ajuste, y suelta el archivo antes de pedir otra', async () => {
    await mount();
    await preview();
    await move('Contraste', 10);
    expect(player().hidden).toBe(true);
    expect(player().hasAttribute('src')).toBe(false);
    expect(cancelPreview).toHaveBeenCalledWith('p1');

    await click('Previsualizar 30 segundos');
    startPreview.mockImplementation(async () => {
      expect(player().hasAttribute('src')).toBe(false);
      return 'p2';
    });
    await click('Previsualizar 30 segundos');
    expect(startPreview).toHaveBeenCalledTimes(3);
    expect(player().hidden).toBe(false);
  });

  it('al generar se detiene la que está a medias, y una lista se sigue viendo', async () => {
    previewStatus.mockResolvedValue({ ...PREVIEW, state: 'running', url: null });
    await mount();
    await preview();
    await click('Generar vídeo');
    expect(cancelPreview).toHaveBeenCalledWith('p1');
    expect(shown('Previsualizar 30 segundos')).toBe(true);

    cancelPreview.mockClear();
    previewStatus.mockResolvedValue(PREVIEW);
    await click('Previsualizar 30 segundos');
    await click('Generar vídeo');
    expect(player().hidden).toBe(false);
    expect(cancelPreview).not.toHaveBeenCalled();
  });

  it('avisa si falla y vuelve a la imagen', async () => {
    previewStatus.mockResolvedValue({ ...PREVIEW, state: 'failed', url: null, error: 'Sin espacio.' });
    await mount();
    await preview();
    expect(alerts()).toBe('No se ha podido generar la previsualización. Sin espacio.');
    expect(shown('Previsualizar 30 segundos')).toBe(true);
    expect(player().hidden).toBe(true);
  });

  it('no está disponible si falta algo para generar, pero «Automático» sí', async () => {
    check = { ...CHECK, errors: ['No vale.'] };
    await mount();
    expect(buttonNamed(view, 'Previsualizar 30 segundos').disabled).toBe(true);
    await click('Automático');
    expect(savedImage()).toEqual(image({ brightness: 30 }));
  });

  it('se borra al salir de «Vídeo»', async () => {
    await mount();
    await preview();
    controller.abort();
    expect(cancelPreview).toHaveBeenCalledWith('p1');
    expect(player().hasAttribute('src')).toBe(false);
  });
});
