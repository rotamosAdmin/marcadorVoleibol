// La previsualización de 30 segundos del grupo «Imagen» (D6 y D8 de `ajustes-de-imagen`): pedirla, ver el
// avance, cancelarla y reproducirla en el sitio de la imagen.
import type { Desktop, PreviewOptions } from '../services/desktop';
import { describeProgress } from '../services/video-progress';
import { element } from '../util/element';

/** Cada cuánto se pregunta cómo va. */
const POLL_MS = 500;
const FAILED = 'No se ha podido generar la previsualización.';

export interface PreviewRequest {
  /** El proyecto exportado, como al generar. */
  readonly zip: Blob;
  readonly options: PreviewOptions;
}

export interface ImagePreviewOptions {
  readonly desktop: Desktop;
  readonly signal: AbortSignal;
  /** Lo que se va a previsualizar. */
  readonly request: () => Promise<PreviewRequest>;
  /** Al pasar a verse la previsualización o dejar de verse. */
  readonly onWatching: (watching: boolean) => void;
}

export interface ImagePreview {
  /** «Previsualizar 30 segundos» o, mientras se genera, su avance y «Cancelar». */
  readonly node: HTMLElement;
  readonly player: HTMLVideoElement;
  /** «Volver a la imagen», con la previsualización a la vista. */
  readonly back: HTMLButtonElement;
  /** Si el vídeo se puede generar. */
  setAvailable(available: boolean): void;
  /** Cancela la que se esté generando; una ya lista se puede seguir viendo. */
  cancelRunning(): void;
  /** Deja de generarla o de verla, y se borra. */
  dismiss(): void;
}

export function createImagePreview({
  desktop,
  signal,
  request,
  onWatching,
}: ImagePreviewOptions): ImagePreview {
  const button = (label: string) =>
    element('button', { type: 'button', className: 'button button--tinted' }, label);
  const start = button('Previsualizar 30 segundos');
  const cancel = button('Cancelar');
  const back = button('Volver a la imagen');
  const progressText = element('p');
  const progressBar = element('progress', { max: 1, ariaLabel: 'Progreso de la previsualización' });
  const running = element('div', { className: 'image-preview__progress', hidden: true }, progressText, progressBar, cancel);
  const error = element('p', { className: 'error', role: 'alert' });
  const node = element('div', { className: 'ios-row image-preview' }, start, running, error);
  const player = element('video', {
    ariaLabel: 'Previsualización',
    controls: true,
    autoplay: true,
    playsInline: true,
    hidden: true,
  });
  back.hidden = true;

  /** Cambia con cada petición y al dejarla: lo que llegue de una anterior no cuenta. */
  let current = 0;
  let id: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watching = false;

  const discard = (previewId: string) => {
    desktop.cancelPreview(previewId).catch((cause: unknown) => {
      console.error('No se ha podido cancelar la previsualización', cause);
    });
  };

  const showRunning = (on: boolean) => {
    running.hidden = !on;
    start.hidden = on;
  };

  const showWatching = (on: boolean) => {
    if (watching === on) return;
    watching = on;
    player.hidden = !on;
    back.hidden = !on;
    onWatching(on);
  };

  const dismiss = () => {
    current += 1;
    clearTimeout(timer);
    // Windows no deja borrar un archivo abierto: se suelta antes.
    if (player.hasAttribute('src')) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    if (id !== null) discard(id);
    id = null;
    // Para no perder el sitio con el teclado cuando desaparece el botón que se estaba usando.
    const focused = document.activeElement === cancel;
    showWatching(false);
    showRunning(false);
    if (focused) start.focus();
    error.textContent = '';
  };

  const fail = (message: string) => {
    dismiss();
    error.textContent = message;
  };

  const poll = async (asked: number, previewId: string) => {
    try {
      const status = await desktop.previewStatus(previewId);
      if (asked !== current) return;
      if (status === null || status.state === 'cancelled') return dismiss();
      if (status.state === 'failed') return fail(status.error ? `${FAILED} ${status.error}` : FAILED);
      if (status.state === 'done' && status.url !== null) {
        const focused = document.activeElement === cancel;
        showRunning(false);
        player.src = status.url;
        showWatching(true);
        if (focused) back.focus();
        return;
      }
      progressText.textContent = describeProgress({ ...status, cancelling: false });
      if (status.fraction === null) progressBar.removeAttribute('value');
      else progressBar.value = status.fraction;
      timer = setTimeout(() => void poll(asked, previewId), POLL_MS);
    } catch (cause) {
      console.error('No se ha podido consultar la previsualización', cause);
      if (asked === current) fail(FAILED);
    }
  };

  start.addEventListener('click', async () => {
    dismiss();
    const asked = current;
    progressText.textContent = 'Empezando…';
    progressBar.removeAttribute('value');
    const focused = document.activeElement === start;
    showRunning(true);
    if (focused) cancel.focus();
    try {
      const { zip, options } = await request();
      if (asked !== current) return;
      const started = await desktop.startPreview(zip, options);
      // Cancelada mientras se pedía.
      if (asked !== current) return discard(started);
      id = started;
      await poll(asked, started);
    } catch (cause) {
      console.error(FAILED, cause);
      if (asked === current) fail(FAILED);
    }
  });
  cancel.addEventListener('click', dismiss);
  back.addEventListener('click', () => {
    dismiss();
    start.focus();
  });
  signal.addEventListener('abort', dismiss);

  return {
    node,
    player,
    back,
    setAvailable(available) {
      start.disabled = !available;
    },
    cancelRunning() {
      if (!running.hidden) dismiss();
    },
    dismiss,
  };
}
