// Carga segura de escudos (D9): el archivo se decodifica en un `<img>`, donde un SVG no ejecuta
// código ni carga recursos externos, y solo se guarda el PNG redibujado.
import { PALETTE_SAMPLE_SIDE, type Pixels } from '../domain/logo-palette';
import type { CoverImage, TeamLogo } from '../domain/project';
import {
  COVER_IMAGE_MAX_SIDE,
  LOGO_MAX_SIDE,
  logoFileType,
  logoSize,
  MAX_LOGO_BYTES,
} from '../domain/team-logo';

export type LogoResult =
  /** `pixels`: la imagen reducida para sacar su paleta (`colores-desde-el-escudo`). */
  | { readonly ok: true; readonly logo: TeamLogo; readonly pixels: Pixels }
  | { readonly ok: false; readonly error: string };

export type CoverImageResult =
  | { readonly ok: true; readonly image: CoverImage }
  | { readonly ok: false; readonly error: string };

interface Rasterized {
  readonly logo: TeamLogo;
  /** La misma imagen reducida a `PALETTE_SAMPLE_SIDE` de lado largo. */
  readonly pixels: Pixels;
}

/** Convierte una imagen en un PNG de `maxSide` como mucho; falla si no se puede decodificar. */
export type Rasterize = (image: Blob, maxSide: number) => Promise<Rasterized>;

export async function loadLogo(
  file: Blob,
  rasterize: Rasterize = rasterizeInBrowser,
  maxSide = LOGO_MAX_SIDE,
): Promise<LogoResult> {
  const rejected = (error: string): LogoResult => ({ ok: false, error });
  if (file.size > MAX_LOGO_BYTES) return rejected('La imagen supera el máximo de 10 MB.');

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = logoFileType(bytes);
    if (!type) return rejected('El archivo no es una imagen PNG, JPEG, WebP o SVG.');
    // El tipo es el del contenido, no el que sugiera el nombre.
    return { ok: true, ...(await rasterize(new Blob([bytes], { type }), maxSide)) };
  } catch (error) {
    console.error('No se ha podido leer el escudo', error);
    return rejected('No se ha podido leer la imagen; puede que esté dañada.');
  }
}

/** Una imagen para la portada (P2): igual que un escudo, pero hasta `COVER_IMAGE_MAX_SIDE`. */
export async function loadCoverImage(
  file: Blob,
  rasterize: Rasterize = rasterizeInBrowser,
): Promise<CoverImageResult> {
  const result = await loadLogo(file, rasterize, COVER_IMAGE_MAX_SIDE);
  return result.ok ? { ok: true, image: result.logo } : result;
}

/** Los píxeles reducidos de un escudo ya guardado, para su paleta. */
export async function logoPixels(logo: TeamLogo): Promise<Pixels> {
  const source = await decodeImage(new Blob([logo.png], { type: 'image/png' }));
  return reducedPixels(source, logo.width, logo.height);
}

/**
 * Dibuja la imagen a `PALETTE_SAMPLE_SIDE` de lado largo, sin suavizar: el suavizado mezcla los
 * colores de los bordes y la paleta ofrecería tonos que el escudo no tiene.
 */
function reducedPixels(source: CanvasImageSource, width: number, height: number): Pixels {
  const scale = Math.min(1, PALETTE_SAMPLE_SIDE / Math.max(width, height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('El navegador no permite dibujar la imagen.');
  context.imageSmoothingEnabled = false;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function rasterizeInBrowser(image: Blob, maxSide: number): Promise<Rasterized> {
  const source = await decodeImage(image);
  const { width, height } = logoSize(
    source.naturalWidth,
    source.naturalHeight,
    image.type === 'image/svg+xml',
    maxSide,
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('El navegador no permite dibujar la imagen.');
  context.drawImage(source, 0, 0, width, height);

  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('El navegador no ha podido generar el PNG.');
  return {
    logo: { png: new Uint8Array(await png.arrayBuffer()), width, height },
    pixels: reducedPixels(canvas, width, height),
  };
}

/** Con una URL `data:` y no `blob:`, para que ningún SVG deje el lienzo sin poder leerse. */
export async function decodeImage(image: Blob): Promise<HTMLImageElement> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(image);
  });
  return new Promise((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('La imagen no se puede decodificar.'));
    element.src = url;
  });
}
