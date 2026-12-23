import { APP_VERSION, versionLabel } from '../domain/app-info';
import type { Desktop } from '../services/desktop';
import type { ProjectStore } from '../services/project-store';
import { describeQueue, isActive, runningJob, type VideoQueueWatcher } from '../services/video-queue';
import { openQueuePanel } from './queue-panel';
import { element } from '../util/element';

/**
 * Barra discreta al pie de las pantallas de un proyecto (D7): si está guardado y, en el programa, el
 * vídeo que se esté generando, desde cualquier sección, y la versión. Solo usa lo que ya se sabe:
 * el estado del guardado y la cola de vídeos, que comparte con «Vídeo».
 */
export function createStatusBar(
  store: ProjectStore,
  desktop: Desktop | null,
  queue: VideoQueueWatcher | null,
) {
  const saveText = element('span');
  const retry = element('button', { type: 'button', className: 'button button--plain' }, 'Reintentar');
  retry.addEventListener('click', () => void store.flush());
  // Se rellena al fallar, para que los lectores de pantalla lo anuncien al aparecer.
  const failure = element('span', { role: 'alert', className: 'status-bar__alert' });
  const save = element(
    'span',
    { className: 'status-bar__item', role: 'status' },
    saveText,
    failure,
  );
  // Sin región viva: el porcentaje cambia cada segundo y ya lo anuncia «Vídeo». Abre el panel de la cola.
  const video = element('button', {
    type: 'button',
    className: 'status-bar__item status-bar__video numeric',
    title: 'Ver la cola',
    hidden: true,
  });
  video.setAttribute('aria-haspopup', 'dialog');
  const version = element('span', { className: 'status-bar__item' }, versionLabel(APP_VERSION, undefined));
  const bar = element(
    'footer',
    { className: 'status-bar', ariaLabel: 'Estado', hidden: true },
    save,
    retry,
    video,
    version,
  );

  const renderSave = () => {
    const { project, unsaved, saveFailed } = store.state;
    bar.classList.toggle('status-bar--warning', saveFailed);
    save.classList.toggle('status-bar__item--warning', saveFailed);
    retry.hidden = !saveFailed;
    saveText.textContent = saveFailed
      ? ''
      : !project
        ? ''
        : store.isNew
          ? 'Sin cambios'
          : unsaved
            ? 'Guardando…'
            : 'Guardado';
    const message = 'No se han podido guardar los últimos cambios. Exporta el proyecto para no perderlos.';
    if (saveFailed !== failure.hasChildNodes()) failure.replaceChildren(...(saveFailed ? [message] : []));
  };
  store.subscribe(renderSave);
  renderSave();

  if (desktop) {
    void desktop.appInfo().then(
      ({ version: number, date }) => {
        version.textContent = versionLabel(number, date);
      },
      (error) => console.error('No se ha podido leer la versión', error),
    );
  }
  if (queue && desktop) {
    video.addEventListener('click', () => openQueuePanel(desktop, queue));
    followVideo(queue, (text) => {
      video.hidden = text === '';
      video.textContent = text;
    });
  }

  return {
    element: bar,
    /** Solo en las pantallas de un proyecto. */
    show(visible: boolean): void {
      bar.hidden = !visible;
    },
  };
}

/**
 * Sigue la cola: lo que se genera o espera, también en pausa al volver a abrir; tras un vídeo que se haya visto
 * en marcha, cómo ha acabado el último.
 */
function followVideo(queue: VideoQueueWatcher, show: (text: string) => void): void {
  let seenRunning = false;
  queue.subscribe((current) => {
    if (runningJob(current)) seenRunning = true;
    show(seenRunning || current.jobs.some(isActive) ? describeQueue(current) : '');
  });
}
