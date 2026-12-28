import {
  hasAdjustments,
  NO_ADJUSTMENTS,
  readAdjustments,
  type ImageAdjustments,
} from '../domain/image-adjustments';
import { SIZE_UNITS, type SizeUnit } from '../domain/size-limit';
import { LIMIT_MODES, QUALITIES, type LimitMode, type Quality } from '../domain/video-quality';
import type { DesktopSettings } from './desktop-settings';

/** Lo elegido en este equipo para el vídeo de un proyecto. */
export interface VideoChoice {
  /** Ruta del vídeo original. */
  readonly video: string | null;
  /** Carpeta de destino; `null`: la del vídeo. */
  readonly folder: string | null;
  readonly quality: Quality;
  /** Del resultado, sin extensión; `null`: el del partido. */
  readonly name: string | null;
  /** Peso máximo en bytes; `null`: sin máximo. Con él, la calidad se conserva pero no se usa (D8). */
  readonly maxBytes: number | null;
  /** La unidad en la que se escribe el peso máximo. */
  readonly unit: SizeUnit;
  readonly mode: LimitMode;
  /** Luz y color de la grabación; un proyecto nuevo, sin ajustes. */
  readonly image: ImageAdjustments;
}

const KEY = 'videos';
/** Los ajustes de los dos últimos proyectos en que se cambiaron, el último primero (D7 de `ajustes-de-imagen`). */
const LAST_IMAGES_KEY = 'lastImages';
const NOTHING: VideoChoice = {
  video: null,
  folder: null,
  quality: 'balanced',
  name: null,
  maxBytes: null,
  unit: 'GB',
  mode: 'fast',
  image: NO_ADJUSTMENTS,
};

/** Por proyecto, en el equipo y no en el ZIP (G4). */
export class VideoSettings {
  readonly #settings: DesktopSettings;

  constructor(settings: DesktopSettings) {
    this.#settings = settings;
  }

  get(projectId: string): VideoChoice {
    const saved = this.#all[projectId];
    if (typeof saved !== 'object' || saved === null) return NOTHING;
    const { video, folder, quality, name, maxBytes, unit, mode, image } = saved as Record<string, unknown>;
    return {
      video: typeof video === 'string' ? video : null,
      folder: typeof folder === 'string' ? folder : null,
      quality: QUALITIES.find((known) => known === quality) ?? NOTHING.quality,
      name: typeof name === 'string' ? name : null,
      maxBytes:
        typeof maxBytes === 'number' && Number.isSafeInteger(maxBytes) && maxBytes > 0 ? maxBytes : null,
      unit: SIZE_UNITS.find((known) => known === unit) ?? NOTHING.unit,
      mode: LIMIT_MODES.find((known) => known === mode) ?? NOTHING.mode,
      image: readAdjustments(image),
    };
  }

  /** Falla si no se puede guardar, aunque vale mientras dure la sesión. */
  async set(projectId: string, change: Partial<VideoChoice>): Promise<void> {
    const choice = { ...this.get(projectId), ...change };
    const saved = this.#settings.set(KEY, { ...this.#all, [projectId]: choice });
    // Los que quedan a 0 no sustituyen a los últimos.
    if (!change.image || !hasAdjustments(change.image)) return saved;
    const others = this.#lastImages.filter((last) => last.projectId !== projectId);
    const last = [{ projectId, image: change.image }, ...others].slice(0, 2);
    await Promise.all([saved, this.#settings.set(LAST_IMAGES_KEY, last)]);
  }

  /** Los del último proyecto, distinto de este, en que se cambiaron; `null` si no hay. */
  lastImage(projectId: string): ImageAdjustments | null {
    return this.#lastImages.find((last) => last.projectId !== projectId)?.image ?? null;
  }

  get #lastImages(): { projectId: string; image: ImageAdjustments }[] {
    const saved = this.#settings.get(LAST_IMAGES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((entry: unknown) => {
      const { projectId, image } = (entry ?? {}) as Record<string, unknown>;
      const adjustments = readAdjustments(image);
      return typeof projectId === 'string' && hasAdjustments(adjustments)
        ? [{ projectId, image: adjustments }]
        : [];
    });
  }

  async delete(projectId: string): Promise<void> {
    const all = { ...this.#all };
    if (!Object.hasOwn(all, projectId)) return;
    delete all[projectId];
    await this.#settings.set(KEY, all);
  }

  get #all(): Record<string, unknown> {
    const saved = this.#settings.get(KEY);
    return typeof saved === 'object' && saved !== null ? { ...saved } : {};
  }
}

/** El nombre que hay que guardar: si es el del partido, ninguno, para que siga sus cambios (N2). */
export function chosenName(text: string, matchName: string): string | null {
  const name = text.trim().replace(/\.mp4$/i, '').trim();
  return name === '' || name === matchName.trim() ? null : name;
}
