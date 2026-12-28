// Puente con Python en la aplicación de Windows (G3): lo único que conoce `pywebview`. Al otro lado
// está `renderer/src/volleyscore_renderer/bridge.py`.
import type { ColorMatrix, ImageAdjustments } from '../domain/image-adjustments';
import type { LimitMode, Quality } from '../domain/video-quality';
import type { ProjectFiles, StoredProject } from '../storage/desktop-project-repository';
import type { SettingsFile } from '../storage/desktop-settings';
import { toBase64 } from '../util/base64';

export interface VideoCheck {
  /** Si el archivo está donde estaba. */
  readonly found: boolean;
  readonly name: string;
  readonly folder: string;
  /** `null`, como los dos siguientes, si no se puede leer. */
  readonly width: number | null;
  readonly height: number | null;
  readonly durationMs: number | null;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

interface PreparedVideo {
  /** Para empezar; `null` si hay errores. */
  readonly id: string | null;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  /** Solo con peso máximo; `null` si no se ha podido leer el vídeo. */
  readonly limit?: SizeLimitEstimate | null;
}

/** Cuánto se notará: `good`, sin pérdida apreciable; `some`, se nota algo; `poor`, se verá bastante peor. */
export type LossLevel = 'good' | 'some' | 'poor';

/** Una resolución del resultado con un peso máximo. */
export interface SizeLimitOption {
  readonly width: number;
  readonly height: number;
  /** `null` para la del vídeo. */
  readonly shortSide: number | null;
  readonly level: LossLevel;
  readonly estimatedBytes: number;
}

/** Lo que pasará con un peso máximo, calculado en Python. */
export interface SizeLimitEstimate extends SizeLimitOption {
  /** Cabe al menos el audio; si no, el mínimo es `minimumBytes`. */
  readonly fits: boolean;
  readonly minimumBytes: number;
  /** Es más de lo que necesita la calidad Alta: pesará menos. */
  readonly unneeded: boolean;
  /** No se sabe cuánto ocupa el audio: la estimación es aproximada. */
  readonly approximate: boolean;
  /** Resolución menor propuesta cuando se vería bastante peor. */
  readonly proposal: SizeLimitOption | null;
  /** Si se vería bastante peor y no hay propuesta: lo que haría falta para que solo se note algo. */
  readonly neededBytes: number | null;
}

export interface SizeLimitCheck {
  readonly errors: readonly string[];
  readonly limit: SizeLimitEstimate | null;
}

/** Una imagen de la grabación, sin ajustes. */
export interface VideoFrameCheck {
  readonly errors: readonly string[];
  readonly frame: {
    /** JPEG en base64, con el lado corto de 720 como mucho. */
    readonly image: string;
    /** La de la grabación: los ajustes se aplican a sus canales. */
    readonly matrix: ColorMatrix;
  } | null;
}

/** Los ajustes propuestos para la grabación; todos a 0 si no necesita ninguno. */
interface SuggestedAdjustments {
  readonly errors: readonly string[];
  readonly adjustments: ImageAdjustments | null;
}

/** Lo que se previsualiza; como en `prepareVideo`. */
export interface PreviewOptions {
  readonly video: string;
  /** Desde dónde, en milisegundos. */
  readonly ms: number;
  readonly quality: Quality;
  readonly maxBytes: number | null;
  readonly mode: LimitMode;
  readonly shortSide: number | null;
  readonly image: ImageAdjustments | null;
}

/** Una previsualización de 30 segundos. */
export interface VideoPreview {
  readonly state: 'running' | 'done' | 'failed' | 'cancelled';
  /** `null`, como los dos siguientes, si aún no se sabe. */
  readonly phase: string | null;
  /** De 0 a 1. */
  readonly fraction: number | null;
  readonly remainingSeconds: number | null;
  /** Dónde empieza: antes de lo pedido si quedaban menos de 30 segundos. `null` si aún no se sabe. */
  readonly startMs: number | null;
  /** Desde donde verla, cuando está lista. */
  readonly url: string | null;
  /** Solo si ha fallado. */
  readonly error: string | null;
}

type VideoJobState = 'waiting' | 'running' | 'done' | 'failed' | 'cancelled';

/** Un vídeo de la cola: esperando, en marcha o ya terminado. */
export interface VideoJob {
  readonly id: string;
  readonly state: VideoJobState;
  /** Desde 1, entre los que están en marcha o esperan; `null` en los terminados. */
  readonly position: number | null;
  readonly projectId: string;
  readonly projectName: string;
  /** Del archivo; al terminar, aquel con el que se ha guardado. */
  readonly name: string;
  /** El peso máximo pedido y su modo; `null` si se eligió una calidad. */
  readonly limit: { readonly maxBytes: number; readonly mode: LimitMode } | null;
  readonly cancelling: boolean;
  /** `null`, como los dos siguientes, si aún no se sabe. */
  readonly phase: string | null;
  /** De 0 a 1. */
  readonly fraction: number | null;
  readonly remainingSeconds: number | null;
  /** Solo si ha terminado bien. */
  readonly path: string | null;
  readonly notices: readonly string[];
  /** Solo si ha fallado. */
  readonly error: string | null;
}

/** Los que se generan o esperan, en orden, y después los terminados, el último primero. */
export interface VideoQueue {
  readonly paused: boolean;
  readonly jobs: readonly VideoJob[];
}

interface AppInfo {
  readonly version: string;
  /** `AAAA-MM-DD`, la del commit del que se empaquetó; `null` si no se ha empaquetado. */
  readonly date: string | null;
}

/** Cada operación falla si no se puede completar. */
export interface Desktop extends ProjectFiles, SettingsFile {
  appInfo(): Promise<AppInfo>;
  /**
   * Un ZIP, un PDF o una imagen: pregunta dónde guardarlo, con el tipo de su extensión. Devuelve la
   * ruta, o `null` si se cancela.
   */
  saveFile(name: string, content: Blob): Promise<string | null>;
  /** Pregunta por un vídeo, empezando junto al actual. Devuelve la ruta, o `null` si se cancela. */
  chooseVideo(current: string | null): Promise<string | null>;
  chooseFolder(current: string | null): Promise<string | null>;
  checkVideo(path: string): Promise<VideoCheck>;
  /** Dirección desde la que reproducirlo, o `null` si no está. Solo se sirve el último pedido. */
  playVideo(path: string): Promise<string | null>;
  /** `zip` es el proyecto exportado: lo que se edite después no cuenta (G5). */
  prepareVideo(
    projectId: string,
    zip: Blob,
    options: {
      readonly video: string;
      readonly folder: string;
      readonly quality: Quality;
      /** `null`: el del partido. */
      readonly name: string | null;
      /** Peso máximo en bytes; `null`: sin máximo, con la calidad elegida. */
      readonly maxBytes: number | null;
      readonly mode: LimitMode;
      /** Lado corto aceptado para bajar la resolución; `null`: la del vídeo. */
      readonly shortSide: number | null;
      /** Ajustes de imagen; `null`: ninguno. */
      readonly image: ImageAdjustments | null;
    },
  ): Promise<PreparedVideo>;
  /** La grabación en `ms`, sin ajustes. */
  videoFrame(video: string, ms: number): Promise<VideoFrameCheck>;
  /** Los ajustes que propone «Automático». */
  suggestAdjustments(video: string): Promise<SuggestedAdjustments>;
  /** Fuera de la cola; solo existe la última pedida. Devuelve su id. */
  startPreview(zip: Blob, options: PreviewOptions): Promise<string>;
  /** `null` si ya no está. */
  previewStatus(id: string): Promise<VideoPreview | null>;
  /** La detiene o, si está lista, la borra: antes hay que soltar el archivo. */
  cancelPreview(id: string): Promise<boolean>;
  /**
   * Cuánto se notará un peso máximo y qué pesará; `introMs`, lo que duran las pantallas de presentación, y
   * `closingMs`, la final.
   */
  estimateLimit(
    video: string,
    maxBytes: number,
    mode: LimitMode,
    introMs: number,
    closingMs: number,
  ): Promise<SizeLimitCheck>;
  /** Al final de la cola; `id` es el del último preparado. Devuelve su puesto: 1 si empieza ya. */
  enqueueVideo(id: string): Promise<number>;
  videoQueue(): Promise<VideoQueue>;
  /** Solo el que está en marcha. `false` si ya no lo está. */
  cancelVideo(jobId: string): Promise<boolean>;
  /** Un puesto arriba (-1) o abajo (+1) entre los que esperan. `false` si no se puede. */
  moveVideo(jobId: string, offset: -1 | 1): Promise<boolean>;
  /** Al puesto `place` entre los que esperan (0 es el primero), en un solo paso. `false` si ya no espera. */
  moveVideoTo(jobId: string, place: number): Promise<boolean>;
  /** Uno que espera o ya terminado. */
  removeVideo(jobId: string): Promise<boolean>;
  resumeVideos(): Promise<void>;
  /** La carpeta de un vídeo terminado. */
  openVideoFolder(jobId: string): Promise<void>;
  /** A partir de ahora, al cerrar la ventana se llama a `ask`, que decide si se cierra. */
  onClose(ask: () => void): Promise<void>;
  closeWindow(): Promise<void>;
}

/** Las funciones de Python. */
export interface PythonApi {
  app_info(): Promise<AppInfo>;
  list_projects(): Promise<StoredProject[]>;
  read_project(id: string): Promise<string | null>;
  save_project(id: string, content: string): Promise<void>;
  delete_project(id: string): Promise<void>;
  read_settings(): Promise<string | null>;
  save_settings(content: string): Promise<void>;
  save_file(name: string, base64: string): Promise<string | null>;
  choose_video(current: string | null): Promise<string | null>;
  choose_folder(current: string | null): Promise<string | null>;
  check_video(path: string): Promise<VideoCheck>;
  play_video(path: string): Promise<string | null>;
  estimate_limit(
    video: string,
    max_bytes: number,
    mode: LimitMode,
    intro_ms: number,
    closing_ms: number,
  ): Promise<SizeLimitCheck>;
  video_frame(video: string, ms: number): Promise<VideoFrameCheck>;
  suggest_adjustments(video: string): Promise<SuggestedAdjustments>;
  prepare_video(
    id: string,
    base64: string,
    video: string,
    folder: string,
    quality: string,
    name: string | null,
    max_bytes: number | null,
    mode: LimitMode,
    short_side: number | null,
    image: ImageAdjustments | null,
  ): Promise<PreparedVideo>;
  start_preview(
    base64: string,
    video: string,
    ms: number,
    quality: string,
    max_bytes: number | null,
    mode: LimitMode,
    short_side: number | null,
    image: ImageAdjustments | null,
  ): Promise<string>;
  preview_status(id: string): Promise<VideoPreview | null>;
  cancel_preview(id: string): Promise<boolean>;
  enqueue_video(id: string): Promise<number>;
  video_queue(): Promise<VideoQueue>;
  cancel_video(job_id: string): Promise<boolean>;
  move_video(job_id: string, offset: -1 | 1): Promise<boolean>;
  move_video_to(job_id: string, place: number): Promise<boolean>;
  remove_video(job_id: string): Promise<boolean>;
  resume_videos(): Promise<void>;
  open_video_folder(job_id: string): Promise<void>;
  page_ready(): Promise<void>;
  close_window(): Promise<void>;
}

declare global {
  interface Window {
    pywebview?: { readonly api?: Partial<PythonApi> };
  }
}

/** `null` en un navegador. */
export async function connectDesktop(): Promise<Desktop | null> {
  if (!new URLSearchParams(location.search).has('desktop')) return null;
  if (!window.pywebview?.api?.close_window) {
    await new Promise((resolve) => {
      window.addEventListener('pywebviewready', resolve, { once: true });
    });
  }
  return createDesktop(window.pywebview!.api as PythonApi);
}

export function createDesktop(api: PythonApi): Desktop {
  return {
    appInfo: () => api.app_info(),
    listProjects: () => api.list_projects(),
    readProject: (id) => api.read_project(id),
    saveProject: (id, content) => api.save_project(id, content),
    deleteProject: (id) => api.delete_project(id),
    readSettings: () => api.read_settings(),
    saveSettings: (content) => api.save_settings(content),
    saveFile: async (name, content) => api.save_file(name, await encode(content)),
    chooseVideo: (current) => api.choose_video(current),
    chooseFolder: (current) => api.choose_folder(current),
    checkVideo: (path) => api.check_video(path),
    playVideo: (path) => api.play_video(path),
    estimateLimit: (video, maxBytes, mode, introMs, closingMs) =>
      api.estimate_limit(video, maxBytes, mode, introMs, closingMs),
    prepareVideo: async (
      projectId,
      zip,
      { video, folder, quality, name, maxBytes, mode, shortSide, image },
    ) =>
      api.prepare_video(
        projectId,
        await encode(zip),
        video,
        folder,
        quality,
        name,
        maxBytes,
        mode,
        shortSide,
        image,
      ),
    videoFrame: (video, ms) => api.video_frame(video, ms),
    suggestAdjustments: (video) => api.suggest_adjustments(video),
    startPreview: async (zip, { video, ms, quality, maxBytes, mode, shortSide, image }) =>
      api.start_preview(await encode(zip), video, ms, quality, maxBytes, mode, shortSide, image),
    previewStatus: (id) => api.preview_status(id),
    cancelPreview: (id) => api.cancel_preview(id),
    enqueueVideo: (id) => api.enqueue_video(id),
    videoQueue: () => api.video_queue(),
    cancelVideo: (jobId) => api.cancel_video(jobId),
    moveVideo: (jobId, offset) => api.move_video(jobId, offset),
    moveVideoTo: (jobId, place) => api.move_video_to(jobId, place),
    removeVideo: (jobId) => api.remove_video(jobId),
    resumeVideos: () => api.resume_videos(),
    openVideoFolder: (jobId) => api.open_video_folder(jobId),
    onClose: (ask) => {
      window.addEventListener('volleyscore-close', ask);
      return api.page_ready();
    },
    closeWindow: () => api.close_window(),
  };
}

async function encode(blob: Blob): Promise<string> {
  return toBase64(new Uint8Array(await blob.arrayBuffer()));
}
