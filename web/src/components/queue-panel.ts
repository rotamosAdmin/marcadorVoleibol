import {
  canMoveDown,
  canMoveUp,
  describeChanges,
  describeFinished,
  describeJobLimit,
  panelSections,
  structureKey,
  waitingPlace,
} from './queue-panel-text';
import type { Desktop, VideoJob, VideoQueue } from '../services/desktop';
import { describeProgress } from '../services/video-progress';
import type { VideoQueueWatcher } from '../services/video-queue';
import { choiceDialog } from './choice-dialog';
import { element } from '../util/element';
import { arrowDownIcon, arrowUpIcon, folderIcon, gripIcon, playIcon, trashIcon } from './icons';
import { bindGrip, QueueDrag, type DragFeedback, type DragHost, type DragRow } from './queue-drag';

/** El que está abierto: no se abren dos a la vez. */
let opened: HTMLDialogElement | null = null;

/**
 * Panel «Trabajos pendientes» (C8): lo que se genera, lo que espera y lo ya terminado, con lo que se puede
 * hacer con cada cosa. Sigue la misma consulta de la cola que «Vídeo» y la barra de estado, sin otra.
 */
export function openQueuePanel(desktop: Desktop, queue: VideoQueueWatcher): void {
  if (opened) return;
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const title = element('h2', { id: 'queue-panel-title', tabIndex: -1 }, 'Trabajos pendientes');
  const close = element('button', { type: 'button', className: 'button button--plain' }, 'Cerrar');
  // Solo cambios de estado: el porcentaje cambia cada segundo y no se anuncia.
  const live = element('p', { className: 'visually-hidden', role: 'status' });
  const error = element('p', { className: 'error', role: 'alert' });
  const body = element('div', { className: 'queue-panel__body' });
  const scroll = element('div', { className: 'queue-panel__scroll' }, live, error, body);
  const dialog = element(
    'dialog',
    { className: 'queue-panel' },
    element('header', { className: 'queue-panel__header' }, title, close),
    scroll,
  );
  dialog.setAttribute('aria-labelledby', title.id);

  /** Lo que se actualiza en su sitio cada segundo, sin dibujar de nuevo. */
  let progress: { id: string; text: HTMLElement; bar: HTMLProgressElement } | null = null;
  let shownKey = '';
  let current: VideoQueue = queue.queue;
  let busy = false;
  /** La última cola recibida mientras se arrastra: el panel no se dibuja de nuevo hasta soltar. */
  let pending: VideoQueue | null = null;

  const announce = (text: string) => {
    live.textContent = text;
  };

  /** Hace lo pedido, refresca la cola y avisa si falla; no deja pulsar dos veces seguidas. */
  const act = async (failure: string, action: () => Promise<string | void>): Promise<void> => {
    if (busy) return;
    busy = true;
    error.textContent = '';
    try {
      const note = await action();
      await queue.refresh();
      if (note) announce(note);
    } catch (cause) {
      console.error(failure, cause);
      error.textContent = failure;
    } finally {
      busy = false;
    }
  };

  const button = (label: string, key: string, job: VideoJob, variant = 'button--tinted', icon?: SVGSVGElement) => {
    const node = element('button', { type: 'button', className: `button ${variant}` });
    node.dataset['key'] = key;
    // Con varios trabajos, «Subir» solo no dice cuál: el nombre va en la etiqueta accesible.
    node.setAttribute('aria-label', `${label}: ${job.name}`);
    if (icon) node.append(icon);
    node.append(label);
    return node;
  };

  /** Cambia el orden con lo que pida `request` y anuncia el nuevo puesto, o que ya no se puede mover. */
  const reorder = (job: VideoJob, request: () => Promise<boolean>) =>
    act('No se ha podido cambiar el orden.', async () => {
      if (!(await request())) return `«${job.name}» ya no se puede mover.`;
      await queue.refresh();
      const place = waitingPlace(queue.queue, job.id);
      return place === null ? undefined : `«${job.name}» pasa al puesto ${place}.`;
    });

  /** La copia que sigue al puntero y la línea de destino, dentro de la zona que se desplaza. */
  let layer: { source: HTMLElement; clone: HTMLElement; line: HTMLElement; height: number } | null = null;

  const waitingRows = () => [...body.querySelectorAll<HTMLElement>('[data-waiting]')];

  const dragHost: DragHost = {
    rows: () =>
      waitingRows().map((row): DragRow => {
        const { top, bottom } = row.getBoundingClientRect();
        return { id: row.dataset['job'] ?? '', top, bottom };
      }),
    view: () => scroll.getBoundingClientRect(),
    area: () => dialog.getBoundingClientRect(),
    scrollBy: (dy) => {
      scroll.scrollTop += dy;
    },
    show: ({ id, y, line }: DragFeedback) => {
      const area = scroll.getBoundingClientRect();
      if (!layer) {
        const source = waitingRows().find((row) => row.dataset['job'] === id);
        if (!source) return;
        const rect = source.getBoundingClientRect();
        const left = `${rect.left - area.left + scroll.scrollLeft}px`;
        const clone = source.cloneNode(true) as HTMLElement;
        for (const name of ['data-job', 'data-waiting', 'tabindex']) clone.removeAttribute(name);
        for (const node of clone.querySelectorAll('[data-key]')) node.removeAttribute('data-key');
        clone.classList.add('queue-job--floating');
        clone.setAttribute('aria-hidden', 'true');
        clone.inert = true;
        Object.assign(clone.style, { left, width: `${rect.width}px` });
        const mark = element('div', { className: 'queue-drop-line' });
        Object.assign(mark.style, { left, width: `${rect.width}px` });
        source.classList.add('queue-job--dragging');
        scroll.append(clone, mark);
        layer = { source, clone, line: mark, height: clone.offsetHeight };
      }
      const inContent = (screenY: number) => screenY - area.top + scroll.scrollTop;
      // Un poco por encima del puntero (o del dedo), para que no tape la línea de destino.
      layer.clone.style.top = `${inContent(y) - layer.height - 8}px`;
      layer.line.style.top = `${inContent(line)}px`;
    },
    clear: () => {
      if (layer) {
        layer.source.classList.remove('queue-job--dragging');
        layer.clone.remove();
        layer.line.remove();
        layer = null;
      }
      // Lo que llegó durante el arrastre se dibuja ahora.
      const next = pending;
      pending = null;
      if (next) receive(next);
    },
    requestFrame: (callback) => requestAnimationFrame(callback),
    cancelFrame: (handle) => cancelAnimationFrame(handle),
  };

  const drag = new QueueDrag(dragHost, (id, place) => {
    const job = current.jobs.find((candidate) => candidate.id === id);
    if (job) void reorder(job, () => desktop.moveVideoTo(id, place));
  });

  const moveButton = (job: VideoJob, offset: -1 | 1) => {
    const up = offset === -1;
    const node = button(up ? 'Subir' : 'Bajar', `${job.id}:${up ? 'up' : 'down'}`, job, 'button--tinted', up ? arrowUpIcon() : arrowDownIcon());
    node.addEventListener('click', () => reorder(job, () => desktop.moveVideo(job.id, offset)));
    return node;
  };

  const cancelButton = (job: VideoJob) => {
    const node = button('Cancelar', `${job.id}:cancel`, job, 'button--destructive');
    node.disabled = job.cancelling;
    node.addEventListener('click', async () => {
      const choice = await choiceDialog(
        `¿Cancelar el vídeo «${job.name}»? Se perderá lo que lleva generado.`,
        [{ value: 'cancel-video', label: 'Cancelar el vídeo', className: 'button--destructive' }],
        { cancelLabel: 'Seguir generando', signal: abortWith(dialog) },
      );
      if (choice !== 'cancel-video') return;
      await act('No se ha podido cancelar.', async () => {
        await desktop.cancelVideo(job.id);
      });
    });
    return node;
  };

  const removeButton = (job: VideoJob, label: string) => {
    const node = button(label, `${job.id}:remove`, job, 'button--tinted', trashIcon());
    node.addEventListener('click', () =>
      act('No se ha podido quitar.', async () => {
        await desktop.removeVideo(job.id);
      }),
    );
    return node;
  };

  const folderButton = (job: VideoJob) => {
    const node = button('Abrir carpeta', `${job.id}:folder`, job, 'button--tinted', folderIcon());
    node.addEventListener('click', () =>
      act('No se ha podido abrir la carpeta.', async () => {
        await desktop.openVideoFolder(job.id);
      }),
    );
    return node;
  };

  /** Tras volver a abrir, la cola espera a que se pida seguir (C6). */
  const pausedNote = () => {
    const resume = element('button', { type: 'button', className: 'button button--filled' }, playIcon(), 'Reanudar');
    resume.dataset['key'] = 'resume';
    resume.addEventListener('click', () =>
      act('No se ha podido reanudar.', async () => {
        await desktop.resumeVideos();
        return 'Cola reanudada.';
      }),
    );
    return element('div', { className: 'queue-paused' }, element('p', {}, 'En pausa'), resume);
  };

  /** Nombre del vídeo y del proyecto, y el peso máximo con su modo si lo tiene. */
  const heading = (job: VideoJob): HTMLElement[] => [
    element('strong', { className: 'queue-job__name' }, job.name),
    element('span', { className: 'muted' }, job.projectName),
    ...(describeJobLimit(job) ? [element('span', { className: 'muted' }, describeJobLimit(job))] : []),
  ];

  const item = (job: VideoJob, ...rest: (Node | string)[]) => {
    const node = element('li', { className: 'queue-job', tabIndex: -1 }, ...heading(job), ...rest);
    node.dataset['job'] = job.id;
    return node;
  };

  /** Los que esperan llevan un asa para arrastrarlos; con teclado se usan «Subir» y «Bajar». */
  const waitingItem = (job: VideoJob, ...rest: (Node | string)[]) => {
    const grip = element('span', { className: 'queue-job__grip', title: 'Arrastrar' }, gripIcon());
    grip.setAttribute('aria-hidden', 'true');
    bindGrip(grip, job.id, drag);
    const node = item(job, grip, ...rest);
    node.classList.add('queue-job--sortable');
    node.dataset['waiting'] = '';
    return node;
  };

  const section = (label: string, ...content: Node[]) =>
    element('section', { className: 'queue-section', ariaLabel: label }, element('h3', {}, label), ...content);

  const build = (queueNow: VideoQueue): Node[] => {
    const { running, waiting, finished } = panelSections(queueNow);
    progress = null;
    const sections: Node[] = [];

    if (running) {
      const text = element('span', { className: 'numeric' }, describeProgress(running));
      const bar = element('progress', { max: 1, value: running.fraction ?? 0, ariaLabel: `Progreso de «${running.name}»` });
      if (running.fraction === null) bar.removeAttribute('value');
      progress = { id: running.id, text, bar };
      sections.push(
        section(
          'En marcha',
          element('ul', { className: 'queue-list' }, item(running, text, bar, element('div', { className: 'actions' }, cancelButton(running)))),
        ),
      );
    }

    if (waiting.length > 0) {
      sections.push(
        section(
          'En cola',
          ...(queueNow.paused && !running ? [pausedNote()] : []),
          element(
            'ol',
            { className: 'queue-list' },
            ...waiting.map((job) =>
              waitingItem(
                job,
                element(
                  'div',
                  { className: 'actions' },
                  ...(canMoveUp(queueNow, job) ? [moveButton(job, -1)] : []),
                  ...(canMoveDown(queueNow, job) ? [moveButton(job, 1)] : []),
                  removeButton(job, 'Quitar de la cola'),
                ),
              ),
            ),
          ),
        ),
      );
    }

    if (finished.length > 0) {
      const clear = element('button', { type: 'button', className: 'button button--plain' }, 'Quitar los terminados');
      clear.dataset['key'] = 'clear';
      clear.addEventListener('click', () =>
        act('No se han podido quitar.', async () => {
          for (const job of finished) await desktop.removeVideo(job.id);
        }),
      );
      sections.push(
        section(
          'Terminados',
          element(
            'ul',
            { className: 'queue-list' },
            ...finished.map((job) =>
              item(
                job,
                element('span', { className: job.state === 'failed' ? 'error' : 'queue-job__result' }, describeFinished(job)),
                element(
                  'div',
                  { className: 'actions' },
                  ...(job.state === 'done' ? [folderButton(job)] : []),
                  removeButton(job, 'Quitar'),
                ),
              ),
            ),
          ),
          clear,
        ),
      );
    }

    if (sections.length === 0) sections.push(element('p', { className: 'empty' }, 'No hay vídeos en la cola.'));
    return sections;
  };

  /** Dónde queda el foco tras dibujar de nuevo: el mismo botón, otro del mismo trabajo, o el trabajo. */
  const focusAfter = (key: string | undefined, jobId: string | undefined) => {
    const find = (selector: string) => body.querySelector<HTMLElement>(selector);
    const target =
      (key && find(`[data-key="${CSS.escape(key)}"]`)) ||
      (jobId && (find(`[data-job="${CSS.escape(jobId)}"] button`) ?? find(`[data-job="${CSS.escape(jobId)}"]`))) ||
      title;
    target.focus();
  };

  const render = (next: VideoQueue) => {
    const key = structureKey(next);
    if (key !== shownKey) {
      shownKey = key;
      const active = document.activeElement;
      const focused = active instanceof HTMLElement && body.contains(active) ? active : null;
      const focusKey = focused?.dataset['key'];
      const focusJob = focused?.closest<HTMLElement>('[data-job]')?.dataset['job'];
      body.replaceChildren(...build(next));
      if (focused) focusAfter(focusKey, focusJob);
    } else if (progress) {
      const running = next.jobs.find(({ id }) => id === progress?.id);
      if (running) {
        progress.text.textContent = describeProgress(running);
        if (running.fraction !== null) progress.bar.value = running.fraction;
      }
    }
  };

  const receive = (next: VideoQueue) => {
    const notes = describeChanges(current, next);
    current = next;
    render(next);
    if (notes.length > 0) announce(notes.join('. '));
  };

  const unsubscribe = queue.subscribe((next) => {
    if (!drag.active) return receive(next);
    // Con un arrastre en curso no se dibuja de nuevo: se espera a soltar, salvo que ya no se pueda mover.
    const id = drag.jobId;
    if (id === null || waitingPlace(next, id) !== null) {
      pending = next;
      return;
    }
    const name = current.jobs.find((job) => job.id === id)?.name ?? '';
    const notes = describeChanges(current, next);
    drag.cancel();
    receive(next);
    announce([...notes, `«${name}» ya no se puede mover`].join('. '));
  });

  const closePanel = () => dialog.close();
  close.addEventListener('click', closePanel);
  window.addEventListener('hashchange', closePanel);
  /** `Esc` durante un arrastre solo lo cancela: el panel no se cierra. */
  let swallowCancel = false;
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !drag.active) return;
    event.preventDefault();
    event.stopPropagation();
    swallowCancel = true;
    setTimeout(() => (swallowCancel = false), 0);
    drag.cancel();
  };
  document.addEventListener('keydown', onKeydown, true);
  dialog.addEventListener('cancel', (event) => {
    if (swallowCancel || drag.active) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    drag.cancel();
    unsubscribe();
    document.removeEventListener('keydown', onKeydown, true);
    window.removeEventListener('hashchange', closePanel);
    dialog.remove();
    opened = null;
    if (opener?.isConnected) opener.focus();
  });

  document.body.append(dialog);
  opened = dialog;
  dialog.showModal();
  title.focus();
  void queue.refresh();
}

/** Una señal que se activa al cerrarse el panel, para cerrar con él lo que se abra encima. */
function abortWith(dialog: HTMLDialogElement): AbortSignal {
  const controller = new AbortController();
  dialog.addEventListener('close', () => controller.abort(), { once: true });
  return controller.signal;
}
