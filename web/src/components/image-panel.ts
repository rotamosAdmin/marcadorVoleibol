// El grupo «Imagen» de «Vídeo» (D8 de `ajustes-de-imagen`): los deslizadores y la imagen del partido,
// que se calcula aquí al moverlos (D4).
import {
  ADJUSTMENT_LIMIT,
  ADJUSTMENT_NAMES,
  adjustPixels,
  hasAdjustments,
  NO_ADJUSTMENTS,
  type ColorMatrix,
  type ImageAdjustments,
} from '../domain/image-adjustments';
import { formatTime, parseTime } from '../domain/video-time';
import type { Desktop } from '../services/desktop';
import { loadPicture, type Picture } from '../services/picture-loader';
import { element } from '../util/element';
import { row, segmented } from './field';
import { createImagePreview, type PreviewRequest } from './image-preview';

const LABELS: Record<keyof ImageAdjustments, string> = {
  brightness: 'Brillo',
  contrast: 'Contraste',
  shadows: 'Sombras',
  saturation: 'Saturación',
  temperature: 'Temperatura',
};

/** Para no pedir un fotograma por cada paso del control del momento. */
const FRAME_DELAY_MS = 250;
const UNREADABLE = 'No se puede leer la imagen de ese momento.';
const UNANALYZABLE = 'No se ha podido analizar la grabación.';

export interface ImagePanelOptions {
  readonly desktop: Desktop;
  readonly signal: AbortSignal;
  /** Los guardados del proyecto. */
  readonly initial: ImageAdjustments;
  /** Los del último proyecto distinto en que se cambiaron; `null` si no hay. */
  readonly lastImage: () => ImageAdjustments | null;
  /** Al soltar un control o pulsar un botón. */
  readonly onChange: (image: ImageAdjustments) => void;
  /** El momento de partida, en milisegundos; `null` si no hay ninguno mejor que un tercio del vídeo. */
  readonly startMs: () => number | null;
  /** Lo que se previsualizaría desde `ms`. */
  readonly previewRequest: (ms: number) => Promise<PreviewRequest>;
}

export interface ImagePanel {
  readonly node: HTMLElement;
  /** El vídeo del que se ve la imagen; `null` si no hay o no se puede leer, y el grupo no aparece. */
  show(video: { readonly path: string; readonly durationMs: number } | null): void;
  /** Vuelve a mirar si hay algo que copiar de otro proyecto y si el vídeo se puede generar. */
  refresh(canPreview: boolean): void;
  /** Al generar el vídeo: la previsualización a medias se detiene. */
  cancelPreview(): void;
}

export function createImagePanel({
  desktop,
  signal,
  initial,
  lastImage,
  onChange,
  startMs,
  previewRequest,
}: ImagePanelOptions): ImagePanel {
  let adjustments = initial;
  let video: { readonly path: string; readonly durationMs: number } | null = null;
  let momentMs = 0;
  /** El fotograma original que se ve, y de qué vídeo y momento es. */
  let frame: { readonly key: string; readonly picture: Picture; readonly matrix: ColorMatrix } | null = null;
  let requestedKey = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let drawing = 0;
  /** Cambia con cada vídeo: lo que proponga «Automático» para otro no se aplica. */
  let videoCount = 0;
  let analyzing = false;
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    cancelAnimationFrame(drawing);
  });

  const state = element('span', { className: 'image-panel__state' });
  const canvas = element('canvas', { role: 'img', ariaLabel: 'Imagen del partido', hidden: true });
  const error = element('p', { className: 'error', role: 'alert' });

  const momentText = element('input', {
    ariaLabel: 'Momento',
    autocomplete: 'off',
    spellcheck: false,
  });
  const momentRange = element('input', {
    type: 'range',
    ariaLabel: 'Momento en el vídeo',
    min: '0',
    step: '1000',
  });
  const compare = segmented(
    'Imagen mostrada',
    'image-compare',
    [
      ['original', 'Original'],
      ['adjusted', 'Ajustada'],
    ],
    'adjusted',
  );

  const sliders = ADJUSTMENT_NAMES.map((name) => {
    const input = element('input', {
      type: 'range',
      ariaLabel: LABELS[name],
      min: String(-ADJUSTMENT_LIMIT),
      max: String(ADJUSTMENT_LIMIT),
      step: '1',
    });
    const value = element('span', { className: 'image-slider__value', ariaHidden: 'true' });
    input.addEventListener('input', () => {
      adjustments = { ...adjustments, [name]: Number(input.value) };
      showAdjusted();
    });
    input.addEventListener('change', () => onChange(adjustments));
    const node = element(
      'div',
      { className: 'ios-row image-slider' },
      element('span', { className: 'ios-row__label', ariaHidden: 'true' }, LABELS[name]),
      value,
      input,
    );
    return { name, input, value, node };
  });

  const button = (label: string) =>
    element('button', { type: 'button', className: 'button button--tinted' }, label);
  const useLast = button('Usar los últimos');
  const reset = button('Restablecer');
  const auto = button('Automático');
  const autoStatus = element('p', { className: 'muted', role: 'status' });
  const autoError = element('p', { className: 'error', role: 'alert' });
  const showAnalyzing = (on: boolean) => {
    analyzing = on;
    // Sin desactivarlo, para que no pierda el foco del teclado.
    auto.ariaDisabled = on ? 'true' : null;
    autoStatus.textContent = on ? 'Analizando…' : '';
    autoError.textContent = '';
  };
  const apply = (next: ImageAdjustments) => {
    adjustments = next;
    showAdjusted();
    onChange(adjustments);
  };
  useLast.addEventListener('click', () => {
    const last = lastImage();
    if (last) apply(last);
  });
  reset.addEventListener('click', () => apply(NO_ADJUSTMENTS));
  auto.addEventListener('click', async () => {
    if (!video || analyzing) return;
    const asked = videoCount;
    showAnalyzing(true);
    let suggested: ImageAdjustments | null = null;
    let problem = UNANALYZABLE;
    try {
      const result = await desktop.suggestAdjustments(video.path);
      suggested = result.adjustments;
      if (result.errors.length > 0) problem = result.errors.join('\n');
    } catch (cause) {
      console.error(UNANALYZABLE, cause);
    }
    if (asked !== videoCount || signal.aborted) return;
    showAnalyzing(false);
    if (!suggested) {
      autoError.textContent = problem;
      return;
    }
    apply(suggested);
    if (!hasAdjustments(suggested)) autoStatus.textContent = 'La imagen ya está bien.';
  });

  const stage = element('div', { className: 'stage theme-dark' }, canvas);
  const momentRow = row('Momento', momentText, 'short');
  const preview = createImagePreview({
    desktop,
    signal,
    request: () => previewRequest(momentMs),
    // La previsualización ocupa el sitio de la imagen y de sus controles.
    onWatching: (watching) => {
      for (const node of [canvas, error, momentRow, momentRange, compare.node]) {
        node.classList.toggle('image-panel__replaced', watching);
      }
    },
  });
  stage.append(preview.player);

  const node = element(
    'details',
    { className: 'ios-group image-panel', hidden: true },
    element('summary', { className: 'ios-group__title' }, element('span', {}, 'Imagen'), state),
    element(
      'div',
      { className: 'ios-list' },
      element(
        'div',
        { className: 'image-panel__body' },
        element(
          'div',
          { className: 'image-panel__view' },
          stage,
          error,
          momentRow,
          momentRange,
          compare.node,
          preview.back,
        ),
        element(
          'div',
          { className: 'image-panel__controls' },
          ...sliders.map((slider) => slider.node),
          element('div', { className: 'ios-row actions' }, auto, useLast, reset),
          autoStatus,
          autoError,
          preview.node,
        ),
      ),
    ),
  );

  const draw = () => {
    cancelAnimationFrame(drawing);
    drawing = 0;
    canvas.hidden = !frame;
    if (!frame) return;
    const { picture, matrix } = frame;
    const context = canvas.getContext('2d');
    if (!context) return;
    if (canvas.width !== picture.width) canvas.width = picture.width;
    if (canvas.height !== picture.height) canvas.height = picture.height;
    const output = context.createImageData(picture.width, picture.height);
    adjustPixels(picture.data, output.data, compare.value === 'original' ? NO_ADJUSTMENTS : adjustments, matrix);
    context.putImageData(output, 0, 0);
  };

  /** Como mucho una vez por fotograma de la pantalla, aunque el control avise más. */
  const scheduleDraw = () => {
    drawing ||= requestAnimationFrame(draw);
  };

  const showValues = () => {
    for (const { name, input, value } of sliders) {
      const number = adjustments[name];
      input.value = String(number);
      value.textContent = number > 0 ? `+${number}` : String(number).replace('-', '−');
    }
    state.textContent = hasAdjustments(adjustments) ? 'Con ajustes' : 'Sin ajustes';
    reset.disabled = !hasAdjustments(adjustments);
    useLast.hidden = lastImage() === null;
  };

  /** Tras tocar un ajuste se ve cómo queda, aunque se estuviera mirando la original o la previsualización. */
  const showAdjusted = () => {
    preview.dismiss();
    if (!analyzing) autoStatus.textContent = autoError.textContent = '';
    compare.value = 'adjusted';
    showValues();
    scheduleDraw();
  };

  const clockText = (ms: number) => formatTime(ms).split('.')[0]!;

  const showMoment = () => {
    momentText.value = clockText(momentMs);
    momentRange.value = String(momentMs);
    momentRange.setAttribute('aria-valuetext', momentText.value);
  };

  /** Pide el fotograma del momento, si el grupo está abierto; vale solo la última petición. */
  const requestFrame = () => {
    if (!video || !node.open) return;
    const { path } = video;
    const ms = momentMs;
    const key = `${path}\n${ms}`;
    if (key === requestedKey) return;
    requestedKey = key;
    clearTimeout(timer);
    if (frame?.key === key) return;
    timer = setTimeout(async () => {
      let next: typeof frame = null;
      let problem = UNREADABLE;
      try {
        const result = await desktop.videoFrame(path, ms);
        if (result.frame) {
          next = { key, picture: await loadPicture(result.frame.image), matrix: result.frame.matrix };
        } else if (result.errors.length > 0) {
          problem = result.errors.join('\n');
        }
      } catch (cause) {
        console.error('No se ha podido leer la imagen', cause);
      }
      if (requestedKey !== key || signal.aborted) return;
      frame = next;
      error.textContent = next ? '' : problem;
      // Para que se pueda volver a intentar al volver a este momento.
      if (!next) requestedKey = '';
      draw();
    }, FRAME_DELAY_MS);
  };

  const moveTo = (ms: number) => {
    if (!video) return;
    momentMs = Math.min(Math.max(0, ms), Math.max(0, video.durationMs - 1));
    showMoment();
    requestFrame();
  };

  momentRange.addEventListener('input', () => moveTo(Number(momentRange.value)));
  momentText.addEventListener('change', () => {
    const parsed = parseTime(momentText.value);
    if (parsed.ok) moveTo(parsed.ms);
    else showMoment();
  });
  compare.node.addEventListener('change', scheduleDraw);
  node.addEventListener('toggle', () => {
    // Plegado no se ve: que no siga sonando.
    if (!node.open && !preview.player.hidden) preview.player.pause();
    requestFrame();
  });
  showValues();

  return {
    node,
    show(next) {
      node.hidden = !next;
      // Mientras se vuelve a comprobar el mismo vídeo, se conserva el momento.
      if (!next || (video?.path === next.path && video.durationMs === next.durationMs)) return;
      video = next;
      videoCount += 1;
      showAnalyzing(false);
      preview.dismiss();
      frame = null;
      requestedKey = '';
      error.textContent = '';
      draw();
      momentRange.max = String(next.durationMs);
      moveTo(startMs() ?? Math.round(next.durationMs / 3));
    },
    refresh(canPreview) {
      useLast.hidden = lastImage() === null;
      preview.setAvailable(canPreview);
    },
    cancelPreview() {
      preview.cancelRunning();
    },
  };
}
