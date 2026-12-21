// Imagen y PDF del partido para compartir (`resumen-y-estadisticas`, D5). Se crean en el
// dispositivo; el logotipo y las tipografías se cargan al abrir la pantalla para que luego no haga
// falta conexión.
import { element } from '../components/element';
import { shareFileName, type MatchShare } from '../domain/match-share';
import { matchImage, type ImageTheme } from '../export/match-image';
import { matchPdf, type PdfLogo } from '../export/match-pdf';

// Relativa: en el programa la interfaz no se sirve desde la raíz.
const LOGO_URL = './apple-touch-icon.png';

interface ShareAssets {
  readonly logo: HTMLImageElement | null;
  readonly jpeg: PdfLogo | null;
}

let assets: Promise<ShareAssets> | null = null;

/** Carga una vez el logotipo y la tipografía. Sin ellos, la imagen y el PDF salen igual, sin logotipo. */
export function preloadShareAssets(): Promise<ShareAssets> {
  assets ??= (async () => {
    const fonts = Promise.all(['400', '700'].map((weight) => document.fonts.load(`${weight} 32px "Inter"`))).catch(
      () => undefined,
    );
    const logo = await loadImage(LOGO_URL).catch(() => null);
    await fonts;
    const result = { logo, jpeg: logo ? await logoJpeg(logo).catch(() => null) : null };
    // Si falló sin conexión, se reintenta la próxima vez.
    if (!logo) assets = null;
    return result;
  })();
  return assets;
}

/** El tema que se ve ahora en la ventana: claro salvo que `<html>` lleve el oscuro. */
export function currentImageTheme(): ImageTheme {
  return document.documentElement.classList.contains('theme-dark') ? 'dark' : 'light';
}

export async function shareImageFile(share: MatchShare, theme: ImageTheme): Promise<File> {
  const { logo } = await preloadShareAssets();
  return new File([await matchImage(share, logo, theme)], shareFileName(share, 'png'), { type: 'image/png' });
}

export async function sharePdfFile(share: MatchShare): Promise<File> {
  const { jpeg } = await preloadShareAssets();
  return new File([matchPdf(share, jpeg)], shareFileName(share, 'pdf'), { type: 'application/pdf' });
}

/** El menú del sistema, solo en móviles y tabletas: en un ordenador basta con descargar. */
export function canShareFile(file: File): boolean {
  return matchMedia('(pointer: coarse)').matches && (navigator.canShare?.({ files: [file] }) ?? false);
}

/** Lo comparte con el menú del sistema o, si no se puede, lo descarga. Cancelar no es un fallo. */
export async function shareOrDownload(file: File): Promise<void> {
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      // Si el navegador rechaza el archivo, al menos se descarga.
    }
  }
  downloadBlob(file, file.name);
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  element('a', { href: url, download: name }).click();
  // No de inmediato: algunos navegadores aún no han empezado a leerlo.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** El logotipo en JPEG sobre blanco, el papel del PDF: el JPEG no tiene transparencia. */
async function logoJpeg(logo: HTMLImageElement): Promise<PdfLogo> {
  const size = 180;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.drawImage(logo, 0, 0, size, size);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('No se ha podido convertir el logotipo.');
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: size, height: size };
}
