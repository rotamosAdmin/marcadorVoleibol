import { choiceDialog } from '../components/choice-dialog';
import { createImagePanel } from '../components/image-panel';
import { openQueuePanel } from '../components/queue-panel';
import { element } from '../util/element';
import { listGroup, row, segmented, segmentedRow } from '../components/field';
import { filmIcon, folderIcon } from '../components/icons';
import { checkEvents } from '../domain/event-issues';
import { hasAdjustments } from '../domain/image-adjustments';
import { coverOverProblem, presentationWarnings, shownScreens } from '../domain/presentation';
import { activeDesign } from '../domain/designs';
import type { TextMeasurer } from '../domain/scoreboard-svg';
import { closingMs, pieceSizeProblems, tickerLimitWarning } from '../domain/sponsor-pieces';
import { readSizeLimit, sizeToText, SIZE_UNITS, type SizeUnit } from '../domain/size-limit';
import { hasTimeProblem, timelineProblems } from '../domain/timeline';
import { formatTime } from '../domain/video-time';
import { LIMIT_MODES, QUALITIES, type Quality } from '../domain/video-quality';
import {
  type Desktop,
  type SizeLimitCheck,
  type VideoCheck,
  type VideoJob,
  type VideoQueue,
} from '../services/desktop';
import type { ProjectStore } from '../services/project-store';
import { createPackage } from '../services/save-copy';
import { loadTextMeasurer } from '../services/text-measurer';
import { describeProgress } from '../services/video-progress';
import {
  describeQueued,
  isActive,
  runningJob,
  visibleOutcome,
  type VideoQueueWatcher,
} from '../services/video-queue';
import { chosenName, type VideoChoice, type VideoSettings } from '../storage/video-settings';
import type { AppContext } from './app-context';
import { timeProblemsHash } from '../routes/routes';
import { confirmationMessage, describeLimit, describeProposal, MODE_LABELS } from '../components/size-limit-text';

/** Cuánto dura el aviso de que se ha puesto en cola. */
const QUEUED_NOTE_MS = 8000;
/** Para no pedir el cálculo a cada tecla. */
const ESTIMATE_DELAY_MS = 400;

const QUALITY_LABELS: Record<Quality, readonly [label: string, description: string]> = {
  fast: ['Rápida', 'Tarda menos, con algo menos de calidad.'],
  balanced: ['Equilibrada', 'Buena calidad en un tiempo razonable. Recomendada.'],
  high: ['Alta', 'La mejor calidad. Tarda bastante más y ocupa más.'],
};

/** Generar el vídeo del proyecto con el marcador (G6). */
export function createVideoView(
  store: ProjectStore,
  signal: AbortSignal,
  { desktop, videos, queue }: AppContext,
): HTMLElement {
  if (desktop && videos && queue) return createGenerator(store, signal, desktop, videos, queue);
  return element(
    'p',
    { className: 'card' },
    'El vídeo se genera con la aplicación de Windows. Exporta el proyecto desde la lista de proyectos e impórtalo en ella.',
  );
}

function createGenerator(
  store: ProjectStore,
  signal: AbortSignal,
  desktop: Desktop,
  videos: VideoSettings,
  queue: VideoQueueWatcher,
): HTMLElement {
  const project = store.state.project!;
  const problems = timelineProblems(project);
  const hasTimeProblems = checkEvents(project).some(hasTimeProblem);
  const presentationNotes = presentationWarnings(project);
  /** Del vídeo elegido; `null` si no hay o aún se está comprobando. */
  let check: VideoCheck | null = null;
  let checkFailed = false;
  let checks = 0;
  /** Lo último que se sabe de la cola, compartido con la barra de estado. */
  let jobs: VideoQueue = queue.queue;
  /** Entre pulsar generar y que empiece. */
  let preparing = false;
  /** Si hay algo generándose o esperando, lo nuevo se pone detrás. */
  const queuing = () => jobs.jobs.some(isActive);

  const button = (label: string, variant = 'button--tinted') =>
    element('button', { type: 'button', className: `button ${variant}` }, label);
  const alert = () => element('p', { className: 'error', role: 'alert' });

  const videoPath = element('p', { className: 'path-field' });
  const videoDetails = element('p', { className: 'ios-row muted' });
  const videoError = alert();
  const videoWarnings = element('ul', { className: 'warnings' });
  const chooseVideo = button('');
  // La autoprueba del .exe busca estos controles por `data-testid`, no por su texto.
  chooseVideo.dataset.testid = 'choose-video';

  const folderPath = element('p', { className: 'path-field' });
  const chooseFolder = button('');
  chooseFolder.dataset.testid = 'choose-folder';
  chooseFolder.append(folderIcon(), 'Cambiar carpeta…');
  // Puede cambiar desde la cabecera sin salir de aquí.
  const matchName = () => store.state.project!.match.name;
  const shownName = () => videos.get(project.id).name ?? matchName();
  const fileName = element('input', {
    ariaLabel: 'Nombre del vídeo',
    value: shownName(),
    autocomplete: 'off',
    spellcheck: false,
  });
  fileName.addEventListener('input', () =>
    remember({ name: chosenName(fileName.value, matchName()) }),
  );
  // Al salir del campo; antes estorbaría al escribir.
  fileName.addEventListener('change', () => {
    fileName.value = shownName();
  });
  const unsubscribe = store.subscribe(({ project: current }) => {
    if (current?.id === project.id && document.activeElement !== fileName) fileName.value = shownName();
  });
  signal.addEventListener('abort', unsubscribe);
  const quality = segmented(
    'Calidad',
    'quality',
    QUALITIES.map((value) => [value, QUALITY_LABELS[value][0]] as const),
    videos.get(project.id).quality,
  );
  const qualityNote = element('p', { className: 'ios-group__footer' });
  quality.node.addEventListener('change', () => remember({ quality: quality.value }));

  // Peso máximo (D7-D9): lo escrito vale mientras sea un número; lo guardado, lo último que lo fue.
  const saved = videos.get(project.id);
  const maxText = element('input', {
    ariaLabel: 'Peso máximo',
    value: saved.maxBytes === null ? '' : sizeToText(saved.maxBytes, saved.unit),
    placeholder: 'Sin máximo',
    inputMode: 'decimal',
    autocomplete: 'off',
    spellcheck: false,
  });
  const unit = element(
    'select',
    { ariaLabel: 'Unidad del peso' },
    ...SIZE_UNITS.map((value) => element('option', { value }, value)),
  );
  unit.value = saved.unit;
  const currentUnit = (): SizeUnit => SIZE_UNITS.find((known) => known === unit.value) ?? 'GB';
  const typedLimit = () => readSizeLimit(maxText.value, currentUnit());
  const mode = segmented(
    'Modo',
    'limit-mode',
    LIMIT_MODES.map((value) => [value, MODE_LABELS[value]] as const),
    saved.mode,
  );
  const modeRow = segmentedRow('Modo', mode);
  const limitError = alert();
  limitError.className = 'error limit-error';
  const limitInfo = element('div', { className: 'limit-info' });
  const tickerNote = element('p', { className: 'ios-group__footer', role: 'status' });
  const proposalText = element('p');
  const useProposal = button('Usar esa resolución');
  const keepSize = button('Dejar como está');
  const proposalButtons = element('div', { className: 'actions' }, useProposal, keepSize);
  const changeSize = button('');
  const limitDetails = element('div', { className: 'limit-details' }, limitInfo, proposalText, proposalButtons, changeSize);
  /** Qué se ha decidido con la propuesta de resolución; se decide cada vez, no se guarda (D8). */
  let resolution: 'ask' | 'lower' | 'keep' = 'ask';
  let resolutionKey = '';
  /** Lo último calculado y para qué; `null` en `check` si ha fallado. */
  let estimated: { readonly key: string; readonly check: SizeLimitCheck | null } | null = null;
  let requestedKey = '';
  let estimateTimer: ReturnType<typeof setTimeout> | undefined;
  signal.addEventListener('abort', () => clearTimeout(estimateTimer));
  const changeLimit = () => {
    const typed = typedLimit();
    if (typed.kind === 'valid') remember({ maxBytes: typed.bytes, unit: currentUnit() });
    else if (typed.kind === 'empty') remember({ maxBytes: null, unit: currentUnit() });
    else render();
  };
  maxText.addEventListener('input', changeLimit);
  unit.addEventListener('change', changeLimit);
  mode.node.addEventListener('change', () => remember({ mode: mode.value }));
  useProposal.addEventListener('click', () => {
    resolution = 'lower';
    render();
  });
  keepSize.addEventListener('click', () => {
    resolution = 'keep';
    render();
  });
  changeSize.addEventListener('click', () => {
    resolution = resolution === 'lower' ? 'keep' : 'ask';
    render();
  });

  const imagePanel = createImagePanel({
    desktop,
    signal,
    initial: saved.image,
    lastImage: () => videos.lastImage(project.id),
    onChange: (image) => remember({ image }),
    startMs: () =>
      (store.state.project ?? project).events.find((event) => event.videoTimeMs !== null)?.videoTimeMs ?? null,
    previewRequest: async (ms) => {
      const video = videos.get(project.id).video!;
      const choices = resultChoices();
      return { zip: await projectPackage(), options: { video, ms, ...choices } };
    },
  });

  const missing = element('ul', { className: 'warnings' });
  const showProblemEvents = element(
    'a',
    { className: 'button button--tinted', href: timeProblemsHash(project.id) },
    'Ver esos eventos en la cronología',
  );
  showProblemEvents.hidden = !hasTimeProblems;
  const presentationList = element('ul', { className: 'warnings' });
  const error = alert();
  const progressText = element('p');
  const progressBar = element('progress', { max: 1, ariaLabel: 'Progreso del vídeo' });
  const outcome = element('p', { role: 'status' });
  const queued = element('p', { role: 'status' });
  let queuedTimer: ReturnType<typeof setTimeout> | undefined;
  signal.addEventListener('abort', () => clearTimeout(queuedTimer));
  const notices = element('ul', { className: 'warnings' });
  /** El progreso mientras dura y, al acabar, cómo ha ido. */
  const result = element('div', { className: 'card video-result' });
  const generate = button('Generar vídeo', 'button--filled');
  generate.dataset.testid = 'generate-video';
  const cancel = button('Cancelar', 'button--destructive');
  const openFolder = button('Abrir carpeta');
  const viewQueue = button('Ver la cola');
  viewQueue.hidden = true;
  viewQueue.setAttribute('aria-haspopup', 'dialog');
  viewQueue.addEventListener('click', () => openQueuePanel(desktop, queue));
  /** El trabajo cuya carpeta abre «Abrir carpeta». */
  let finishedJob: VideoJob | null = null;
  result.append(progressText, progressBar, outcome, notices);

  const attempt = async (message: string, action: () => Promise<void>) => {
    try {
      await action();
    } catch (cause) {
      console.error(message, cause);
      error.textContent = message;
    }
  };

  const remember = (change: Partial<VideoChoice>) => {
    error.textContent = '';
    void attempt('No se ha podido guardar lo elegido; se olvidará al cerrar.', () =>
      videos.set(project.id, change),
    );
    render();
  };

  /** Para qué se puede pedir el cálculo: vídeo, peso y modo; `null` si falta algo o no vale. */
  const limitKey = (): string | null => {
    const typed = typedLimit();
    const { video } = videos.get(project.id);
    if (typed.kind !== 'valid' || !video || !check?.found || check.errors.length > 0) return null;
    return `${video}\n${typed.bytes}\n${mode.value}`;
  };

  /** Lo calculado para lo que hay ahora en pantalla. */
  const currentEstimate = (): SizeLimitCheck | null => {
    const key = limitKey();
    return key !== null && estimated?.key === key ? estimated.check : null;
  };

  /** Pide el cálculo con una pequeña espera; si cambia algo mientras, vale solo el último. */
  const requestEstimate = () => {
    const key = limitKey();
    if (key === null || requestedKey === key || estimated?.key === key) return;
    requestedKey = key;
    clearTimeout(estimateTimer);
    estimateTimer = setTimeout(async () => {
      const { video } = videos.get(project.id);
      const typed = typedLimit();
      if (!video || typed.kind !== 'valid') return;
      let result: SizeLimitCheck | null = null;
      try {
        const finalMs = closingMs(store.state.project ?? project);
        result = await desktop.estimateLimit(video, typed.bytes, mode.value, introMs(), finalMs);
      } catch (cause) {
        console.error('No se ha podido calcular el peso estimado', cause);
      }
      if (requestedKey !== key || signal.aborted) return;
      estimated = { key, check: result };
      render();
    }, ESTIMATE_DELAY_MS);
  };

  /** Lo que duran las pantallas de presentación, como se va a generar. */
  const introMs = () =>
    shownScreens(store.state.project ?? project).reduce((total, { durationMs }) => total + durationMs, 0);

  /** Por qué no vale el peso máximo; vacío si vale o no se ha puesto. */
  const limitProblem = (): string => {
    const typed = typedLimit();
    if (typed.kind === 'invalid') return typed.message;
    return currentEstimate()?.errors.join('\n') ?? '';
  };

  const targetFolder = () => videos.get(project.id).folder ?? check?.folder ?? null;

  /** Para medir las barras de patrocinio; `null` hasta que se cargan las tipografías. */
  let measure: TextMeasurer | null = null;

  /** Las piezas de patrocinio demasiado grandes para dibujarlas (D3 de `coherencia-del-contrato`). */
  const pieceProblems = (): string[] => {
    const current = store.state.project ?? project;
    return measure
      ? pieceSizeProblems(current, activeDesign(current), measure).map(
          ({ message }) => `${message}. Corrígelo en «Patrocinadores».`,
        )
      : [];
  };

  /** Lo que impide generar el vídeo. */
  const whatIsMissing = (): string[] => {
    const all = [...problems, ...pieceProblems()];
    if (!videos.get(project.id).video) return [...all, 'Falta elegir el vídeo del partido.'];
    if (check && !check.found) return [...all, 'Falta volver a elegir el vídeo del partido.'];
    if (check?.errors.length) return [...all, 'El vídeo elegido no se puede usar.'];
    const cover = check?.durationMs == null ? null : coverOverProblem(store.state.project ?? project, check.durationMs);
    if (cover) return [...all, cover];
    if (limitProblem()) return [...all, 'Falta corregir el peso máximo.'];
    return all;
  };

  const describeCheck = (): string => {
    if (check) return describeVideo(check);
    return videos.get(project.id).video && !checkFailed ? 'Comprobando el vídeo…' : '';
  };

  const describeCheckError = (): string => {
    if (checkFailed) return 'No se ha podido comprobar el vídeo. Elígelo de nuevo.';
    if (!check) return '';
    return check.found
      ? check.errors.join('\n')
      : 'El vídeo ya no está ahí. Si lo has movido o le has cambiado el nombre, elígelo de nuevo.';
  };

  const renderChoices = () => {
    const { video } = videos.get(project.id);
    videoPath.textContent = video ?? 'Sin elegir.';
    videoDetails.textContent = describeCheck();
    show(videoError, describeCheckError());
    showItems(videoWarnings, check?.warnings ?? []);
    const label = video ? 'Elegir otro vídeo…' : 'Elegir vídeo…';
    // Solo si cambia, para no quitarle un clic mientras se consulta el progreso.
    if (chooseVideo.textContent !== label) chooseVideo.replaceChildren(filmIcon(), label);
    folderPath.textContent = targetFolder() ?? 'La del vídeo.';
    chooseFolder.disabled = !video;
    // Con que se pueda leer: no hace falta que se pueda generar.
    imagePanel.show(
      video && check?.found && check.durationMs !== null ? { path: video, durationMs: check.durationMs } : null,
    );
  };

  const renderLimit = () => {
    const typed = typedLimit();
    const limited = typed.kind === 'valid';
    // El campo no se toca mientras se escribe en él.
    quality.node.disabled = limited;
    // Con peso máximo la calidad no se usa: no se describe.
    show(qualityNote, limited ? '' : QUALITY_LABELS[quality.value][1]);
    modeRow.hidden = !limited;
    show(tickerNote, limited ? (tickerLimitWarning(store.state.project ?? project) ?? '') : '');
    tickerNote.hidden = tickerNote.textContent === '';
    show(limitError, limitProblem());
    maxText.ariaInvalid = typed.kind === 'invalid' || limitProblem() ? 'true' : null;

    const estimate = currentEstimate();
    // Si no cabe, el motivo ya está en el aviso de error y el peso estimado no aportaría nada.
    const limit = estimate?.limit?.fits ? estimate.limit : null;
    const key = `${videos.get(project.id).video}\n${typed.kind === 'valid' ? typed.bytes : ''}`;
    if (key !== resolutionKey) {
      resolutionKey = key;
      resolution = 'ask';
    }
    const waiting = limited && limitKey() !== null && estimate === null && estimated?.key !== limitKey();
    const failed = limited && limitKey() !== null && estimated?.key === limitKey() && estimate === null;
    const lowered = resolution === 'lower' && limit?.proposal != null;
    const proposing = limit?.proposal != null && limit.level === 'poor';
    limitInfo.replaceChildren(
      ...(limit
        ? describeLimit(limit, lowered).map((line) => element('p', {}, line))
        : [element('p', {}, waiting ? 'Calculando…' : failed ? 'No se ha podido calcular el peso estimado.' : '')]),
    );
    proposalText.hidden = !(proposing && resolution === 'ask');
    proposalText.textContent = proposing && limit?.proposal ? describeProposal(limit.proposal) : '';
    proposalButtons.hidden = proposalText.hidden;
    changeSize.hidden = !proposing || resolution === 'ask';
    changeSize.textContent = resolution === 'lower' ? 'Usar la resolución del vídeo' : 'Ver la propuesta';
    limitInfo.classList.toggle('limit-info--poor', limit?.level === 'poor' && !lowered);
    limitDetails.hidden = !limited;
    requestEstimate();
  };

  const renderProcess = () => {
    const running = runningJob(jobs) ?? null;
    const lacking = whatIsMissing();
    showItems(missing, lacking);
    showItems(presentationList, presentationNotes);
    generate.disabled = preparing || lacking.length > 0 || !check;
    // Con las mismas condiciones que para generar.
    imagePanel.refresh(!generate.disabled);
    // Solo si cambia, para no quitarle un clic mientras se consulta el progreso.
    const label = queuing() ? 'Poner en cola' : 'Generar vídeo';
    if (generate.textContent !== label) generate.textContent = label;
    cancel.hidden = !running;
    cancel.disabled = running?.cancelling ?? false;

    progressBar.hidden = !running && !preparing;
    if (running && running.fraction !== null && !running.cancelling) {
      progressBar.value = running.fraction;
    } else {
      // Sin valor se ve en marcha, sin decir cuánto falta.
      progressBar.removeAttribute('value');
    }
    const other = running && running.projectId !== project.id ? `«${running.name}». ` : '';
    const preparation = preparing ? 'Preparando el vídeo…' : '';
    progressText.textContent = running ? other + describeProgress(running) : preparation;
  };

  /** Se ve en el proyecto al que pertenece. */
  const renderOutcome = () => {
    const running = runningJob(jobs) !== undefined;
    const ended = visibleOutcome(jobs, project.id, preparing);
    finishedJob = ended;
    show(outcome, ended ? describeOutcome(ended) : '');
    outcome.className = ended?.state === 'failed' ? 'error' : '';
    result.hidden = !running && !preparing && !ended;
    showItems(notices, ended?.state === 'done' ? ended.notices : []);
    openFolder.hidden = ended?.state !== 'done';
    // Mientras haya algún trabajo, de cualquier proyecto.
    viewQueue.hidden = jobs.jobs.length === 0;
  };

  const render = () => {
    renderChoices();
    renderLimit();
    renderProcess();
    renderOutcome();
  };

  const checkVideo = async () => {
    const { video } = videos.get(project.id);
    const checking = ++checks;
    check = null;
    checkFailed = false;
    render();
    if (!video) return;
    let result: VideoCheck | null = null;
    try {
      result = await desktop.checkVideo(video);
    } catch (cause) {
      console.error('No se ha podido comprobar el vídeo', cause);
    }
    // Mientras tanto se ha podido elegir otro.
    if (checking !== checks) return;
    check = result;
    checkFailed = result === null;
    render();
  };

  /** Con qué se va a generar el resultado, según lo que hay en pantalla. */
  const resultChoices = () => {
    const { quality, image } = videos.get(project.id);
    const typed = typedLimit();
    const maxBytes = typed.kind === 'valid' ? typed.bytes : null;
    const proposal = currentEstimate()?.limit?.proposal;
    const shortSide = maxBytes !== null && resolution === 'lower' ? (proposal?.shortSide ?? null) : null;
    return { quality, maxBytes, mode: mode.value, shortSide, image: hasAdjustments(image) ? image : null };
  };

  // La última versión: el nombre ha podido cambiar.
  const projectPackage = async () => createPackage((await store.get(project.id)) ?? project);

  /** Su puesto en la cola: 1 si empieza ya. `null` si no se puede o el usuario no quiere seguir. */
  const prepareAndEnqueue = async (): Promise<number | null> => {
    const { video, name } = videos.get(project.id);
    const folder = targetFolder();
    if (!video || !folder) return null;
    const choices = resultChoices();
    const zip = await projectPackage();
    const prepared = await desktop.prepareVideo(project.id, zip, { video, folder, name, ...choices });
    if (prepared.id === null) {
      error.textContent = prepared.errors.join('\n');
      return null;
    }
    // Lo que se va a generar de verdad, no lo que se vio al escribir.
    if (prepared.limit?.level === 'poor' && !(await askToContinue(confirmationMessage(prepared.limit)))) {
      return null;
    }
    if (prepared.warnings.length > 0) {
      const message = `Antes de ${queuing() ? 'poner en cola' : 'empezar'}:\n\n${prepared.warnings.join('\n\n')}`;
      if (!(await askToContinue(message))) return null;
    }
    const position = await desktop.enqueueVideo(prepared.id);
    // Tras volver a abrir, la cola espera: el nuevo va al final y se pregunta si seguir (C6).
    if ((await desktop.videoQueue()).paused && (await askToResume())) await desktop.resumeVideos();
    return position;
  };

  generate.addEventListener('click', async () => {
    let position: number | null = null;
    preparing = true;
    imagePanel.cancelPreview();
    error.textContent = '';
    clearTimeout(queuedTimer);
    show(queued, '');
    render();
    const message = queuing()
      ? 'No se ha podido poner el vídeo en cola.'
      : 'No se ha podido empezar a generar el vídeo.';
    await attempt(message, async () => {
      position = await prepareAndEnqueue();
    });
    preparing = false;
    // Un puesto 1 es que empieza ya: no hay nada que avisar.
    if (position !== null && position > 1) {
      show(queued, describeQueued(position));
      queuedTimer = setTimeout(() => show(queued, ''), QUEUED_NOTE_MS);
    }
    if (position !== null) await queue.refresh();
    render();
  });

  chooseVideo.addEventListener('click', () =>
    attempt('No se ha podido elegir el vídeo.', async () => {
      const chosen = await desktop.chooseVideo(videos.get(project.id).video);
      if (chosen === null) return;
      remember({ video: chosen });
      await checkVideo();
    }),
  );
  chooseFolder.addEventListener('click', () =>
    attempt('No se ha podido elegir la carpeta.', async () => {
      const chosen = await desktop.chooseFolder(targetFolder());
      if (chosen !== null) remember({ folder: chosen });
    }),
  );
  cancel.addEventListener('click', () =>
    attempt('No se ha podido cancelar.', async () => {
      const running = runningJob(jobs);
      if (running) await desktop.cancelVideo(running.id);
      await queue.refresh();
    }),
  );
  openFolder.addEventListener('click', () =>
    attempt('No se ha podido abrir la carpeta.', async () => {
      if (finishedJob) await desktop.openVideoFolder(finishedJob.id);
    }),
  );
  loadTextMeasurer().then(
    (loadedMeasure) => {
      measure = loadedMeasure;
      if (!signal.aborted) render();
    },
    (reason: unknown) => console.error('No se ha podido cargar el medidor de textos', reason),
  );
  void checkVideo();
  signal.addEventListener(
    'abort',
    queue.subscribe((next) => {
      jobs = next;
      render();
    }),
  );

  return element(
    'div',
    { className: 'video-view' },
    listGroup(
      'Vídeo del partido',
      element('div', { className: 'ios-row video-file' }, videoPath, chooseVideo),
      videoDetails,
      videoError,
      videoWarnings,
    ),
    imagePanel.node,
    element(
      'div',
      {},
      listGroup(
        'Vídeo con marcador',
        element(
          'div',
          { className: 'ios-row ios-row--field video-file' },
          element('span', { className: 'ios-row__label' }, 'Carpeta de destino'),
          folderPath,
          chooseFolder,
        ),
        row('Nombre del vídeo', element('span', { className: 'video-name' }, fileName, element('span', {}, '.mp4'))),
        segmentedRow('Calidad', quality),
        row(
          'Peso máximo',
          element('span', { className: 'video-limit' }, maxText, unit),
        ),
        modeRow,
      ),
      qualityNote,
      limitError,
      limitDetails,
      tickerNote,
    ),
    element(
      'div',
      { className: 'generate' },
      missing,
      showProblemEvents,
      presentationList,
      result,
      error,
      queued,
      element('div', { className: 'actions' }, generate, cancel, openFolder, viewQueue),
    ),
  );
}

/** Sin repetir el mismo, que los lectores de pantalla volverían a anunciar. */
function show(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function showItems(list: HTMLElement, texts: readonly string[]): void {
  list.replaceChildren(...texts.map((text) => element('li', {}, text)));
}

function describeVideo({ width, height, durationMs }: VideoCheck): string {
  if (width === null || height === null || durationMs === null) return '';
  return `${width}×${height} · ${formatTime(durationMs).split('.')[0]}`;
}

function describeOutcome(status: VideoJob): string {
  switch (status.state) {
    case 'running':
    case 'waiting':
      return '';
    case 'done':
      return `Vídeo terminado: ${status.path}`;
    case 'cancelled':
      return 'Cancelado. No se ha guardado ningún archivo.';
    case 'failed':
      return `No se ha podido generar el vídeo. ${status.error ?? ''}`;
  }
}

async function askToResume(): Promise<boolean> {
  const choices = [{ value: 'resume', label: 'Reanudar', className: 'button--filled' }] as const;
  const message = 'Hay vídeos en pausa. ¿Reanudar la cola?';
  return (await choiceDialog(message, choices, { cancelLabel: 'Dejar en pausa' })) === 'resume';
}

async function askToContinue(message: string): Promise<boolean> {
  const choices = [{ value: 'yes', label: 'Continuar', className: 'button--filled' }] as const;
  return (await choiceDialog(message, choices)) === 'yes';
}
