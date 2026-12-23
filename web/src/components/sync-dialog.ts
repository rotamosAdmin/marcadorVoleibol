// Diálogo de «Situar en el vídeo»: en qué momento ocurre un evento y cuáles se sitúan con él (L8).
import type { SyncScope } from '../domain/event-list';
import type { Milliseconds } from '../domain/project';
import { formatTime, parseTime } from '../domain/video-time';
import { element } from '../util/element';
import { errorMessage, field, segmented } from './field';

export interface SyncDialogOptions {
  /** Como «punto de Leonas». */
  readonly eventName: string;
  /** El momento en que está el vídeo abierto; `null` si no hay ninguno. */
  readonly videoTimeMs: Milliseconds | null;
  /** Si se cancela, se cierra el diálogo. */
  readonly signal: AbortSignal;
}

export interface SyncChoice {
  readonly videoTimeMs: Milliseconds;
  readonly scope: SyncScope;
}

/** Resuelve con lo elegido, o con `null` si se cancela. */
export function syncDialog({
  eventName,
  videoTimeMs,
  signal,
}: SyncDialogOptions): Promise<SyncChoice | null> {
  const time = element('input', {
    autocomplete: 'off',
    placeholder: '18:30',
    value: videoTimeMs === null ? '' : formatTime(videoTimeMs),
  });
  const timeError = errorMessage('sync-time-error', time);
  const scope = segmented<SyncScope>(
    'Eventos que se sitúan',
    'sync-scope',
    [
      ['all', 'Todos'],
      ['from', 'Este y los siguientes'],
    ],
    'all',
  );
  const cancel = element('button', { type: 'button', className: 'button button--tinted' }, 'Cancelar');
  const form = element(
    'form',
    { className: 'form', noValidate: true },
    element('h3', {}, 'Situar en el vídeo'),
    element(
      'p',
      {},
      `Indica en qué momento del vídeo ocurre el ${eventName}. Los demás eventos se colocan según el tiempo que pasó entre ellos al anotarlos.`,
    ),
    field('Momento del vídeo', time),
    timeError.node,
    element('span', { ariaHidden: 'true' }, 'Eventos que se sitúan'),
    scope.node,
    element(
      'div',
      { className: 'actions' },
      cancel,
      element('button', { className: 'button button--filled' }, 'Situar'),
    ),
  );
  const dialog = element('dialog', { className: 'event-dialog' }, form);
  document.body.append(dialog);

  return new Promise((resolve) => {
    let result: SyncChoice | null = null;
    const close = () => dialog.close();

    form.addEventListener('submit', (submit) => {
      submit.preventDefault();
      const parsed = parseTime(time.value);
      if (!parsed.ok) {
        timeError(parsed.error);
        time.focus();
        return;
      }
      result = { videoTimeMs: parsed.ms, scope: scope.value };
      close();
    });
    time.addEventListener('input', () => timeError(''));
    cancel.addEventListener('click', close);
    signal.addEventListener('abort', close);
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      dialog.remove();
      resolve(result);
    });
    dialog.showModal();
    time.focus();
  });
}
