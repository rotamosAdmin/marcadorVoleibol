import { choiceDialog } from '../components/choice-dialog';
import { confirmDialog } from '../components/confirm-dialog';
import { element } from '../util/element';
import {
  backIcon,
  clockIcon,
  faultIcon,
  expandIcon,
  gearIcon,
  redoIcon,
  rotationIcon,
  shareIcon,
  shrinkIcon,
  swapIcon,
  undoIcon,
  volleyballIcon,
} from '../components/icons';
import { COURT_ORDER, courtCell } from '../components/court';
import { lineupDialog } from '../components/lineup-dialog';
import { renameDialog, settingsDialog } from '../components/live-settings';
import { createLiveThemeToggle } from '../components/live-theme-toggle';
import { matchEnd } from '../components/match-end';
import { rotationDialog } from '../components/rotation-dialog';
import { setBoxes } from '../components/set-boxes';
import { paintTeam } from '../components/team-paint';
import { timeoutMarks } from '../components/timeout-marks';
import { playersOnCourt } from '../domain/court-rotation';
import {
  addTimeout,
  applySettings,
  closeSet,
  correctServe,
  endMatch,
  formatCountdown,
  hasScoring,
  isGone,
  redoLast,
  renameTeam,
  scorePoint,
  serviceFault,
  servingTeam,
  setBreakCountdown,
  startNextSet,
  timeoutCountdown,
  timeoutNeedsConfirmation,
  toggleSwap,
  undoLast,
  viewLiveMatch,
  type LiveMatch,
  type LiveView,
} from '../domain/live-match';
import {
  benchNumbers,
  correctRotation,
  currentLineup,
  makeSubstitution,
  proposedLineup,
  putLineup,
  rotationTeam,
  setRotationTeam,
} from '../domain/live-rotation';
import { isDraw, matchEndTitle } from '../domain/match-end';
import { matchShare } from '../domain/match-share';
import type { PerTeam, TeamId } from '../domain/project';
import { isFriendly } from '../domain/volleyball-rules';
import { setWonText, winnerLine } from '../domain/winner-line';
import { isInstalledApp } from '../services/install-prompt';
import { LiveCloudClient } from '../services/live-cloud-client';
import { LiveMatchKeeper } from '../services/live-match-keeper';
import { LiveSync } from '../services/live-sync';
import { preloadShareAssets } from '../services/share-files';
import { deviceId } from '../storage/device-id';
import type { LiveOptionsStorage } from '../storage/live-options';
import type { LiveThemeStorage } from '../storage/live-theme';
import type { LiveMatchRepository } from '../storage/repositories';
import { createShareDialog, syncLabel } from './live-share';
import { openShareMenu } from './share-menu';
import { createPreparedStart } from './live-prepared-start';
import { createTakeControl, INVALID_LINK } from './live-take-control';
import { followHash, HOME_HASH, liveHash, liveStatsHash } from '../routes/routes';

const TEAMS = ['A', 'B'] as const;

/**
 * Pantalla de anotar (L1). Con `editKey` (el enlace de edición), si este dispositivo no anota el
 * partido, ofrece tomar el control (L4) o, si nadie lo ha empezado, el formulario con los datos que puso
 * el club (D3 y D4 de `integrar-con-rotamos`). `signal` se cancela al salir de la pantalla. Un partido del
 * «Histórico» se abre con la copia del dispositivo, sin enviar ni pedir nada a la nube y sin anotar
 * (D3 de `historico-en-el-movil`).
 */
export function createLiveView(
  live: LiveMatchRepository,
  theme: LiveThemeStorage,
  options: LiveOptionsStorage,
  matchId: string,
  editKey: string | null,
  signal: AbortSignal,
  cloud: LiveCloudClient = new LiveCloudClient(),
): HTMLElement {
  const root = element('div', { className: 'live' });
  // En claro salvo que se haya elegido oscuro (D5), también en los avisos y al tomar el control.
  const themeToggle = createLiveThemeToggle(theme, signal);
  // El logotipo de la imagen y del PDF, ahora que hay conexión: al terminar puede no haberla.
  void preloadShareAssets();
  root.append(loading());
  const device = deviceId();

  const score = (match: LiveMatch, notice = '') => {
    const keeper = new LiveMatchKeeper(live, match);
    // Del «Histórico»: la nube ya no lo tiene, no hay nada que enviar.
    const sync = isGone(match) ? null : new LiveSync(keeper, cloud, device);
    root.replaceChildren(...mount(keeper, sync, options, themeToggle, signal, notice));
    sync?.start(signal);
  };

  const takeControl = (key: string, local: LiveMatch | null, reason?: string) =>
    root.replaceChildren(
      createTakeControl({ matchId, editKey: key, local, ...(reason && { reason }), cloud, deviceId: device, live, signal, onTaken: score }),
    );

  /** El enlace de edición de un partido que no está en este dispositivo. */
  const openLink = async (key: string) => {
    root.replaceChildren(loading());
    const check = await cloud.checkMatch(matchId, key);
    if (signal.aborted) return;
    if (check.kind === 'gone') {
      root.replaceChildren(message(INVALID_LINK));
    } else if (check.kind === 'unknown') {
      root.replaceChildren(offline(() => void openLink(key)));
    } else if (check.prepared === null) {
      takeControl(key, null);
    } else {
      // El formulario se desplaza, al contrario que la pantalla de anotar.
      root.classList.add('live--form');
      const leaveForm = () => root.classList.remove('live--form');
      root.replaceChildren(
        createPreparedStart({
          matchId,
          editKey: key,
          prepared: check.prepared,
          cloud,
          deviceId: device,
          live,
          options,
          themeToggle,
          signal,
          onStarted: (match) => {
            leaveForm();
            score(match);
          },
          onAlreadyStarted: () => {
            leaveForm();
            takeControl(key, null, 'Otra persona ha empezado a anotar este partido.');
          },
        }),
      );
    }
  };

  live.get(matchId).then(
    (match) => {
      if (signal.aborted) return;
      const scoringHere = match && !match.cloud.lost && match.cloud.editKey === editKey;
      if (match && (editKey === null || scoringHere || isGone(match))) {
        score(match);
      } else if (editKey !== null) {
        // Si está en el dispositivo, alguien lo ha empezado: no hay nada que preguntar.
        if (match) takeControl(editKey, match);
        else void openLink(editKey);
      } else {
        root.replaceChildren(notFound());
      }
    },
    (error) => {
      console.error('No se ha podido abrir el partido', error);
      if (signal.aborted) return;
      root.replaceChildren(
        message('No se ha podido leer el partido guardado en este dispositivo.'),
      );
    },
  );
  return root;
}

function loading(): HTMLElement {
  return element('p', { className: 'live-message' }, 'Cargando el partido…');
}

function offline(retry: () => void): HTMLElement {
  const again = element('button', { type: 'button', className: 'button button--filled' }, 'Reintentar');
  again.addEventListener('click', retry);
  return element(
    'div',
    { className: 'live-message', role: 'alert' },
    element(
      'p',
      {},
      'No se ha podido conectar. Hace falta conexión a internet para abrir este partido por primera vez en este dispositivo.',
    ),
    again,
    element('a', { className: 'button button--tinted', href: HOME_HASH }, 'Volver al inicio'),
  );
}

function message(text: string): HTMLElement {
  return element(
    'div',
    { className: 'live-message', role: 'alert' },
    element('p', {}, text),
    element('a', { className: 'button button--filled', href: HOME_HASH }, 'Volver al inicio'),
  );
}

/** Un set en el que aún no se ha anotado nada. */
function untouched(score: PerTeam<number> | undefined): boolean {
  return score !== undefined && score.A === 0 && score.B === 0;
}

function notFound(): HTMLElement {
  return message('Este partido no está guardado en este dispositivo.');
}

function mount(
  keeper: LiveMatchKeeper,
  /** `null` en un partido del «Histórico»: no se envía nada. */
  sync: LiveSync | null,
  optionsStorage: LiveOptionsStorage,
  themeToggle: HTMLButtonElement,
  signal: AbortSignal,
  handOver: string,
): HTMLElement[] {
  /** Nombres y colores pueden cambiar mientras se anota. */
  const teams = () => keeper.match.teams;
  /** Lo elegido en el dispositivo; se guarda al cambiarlo en los ajustes. */
  let options = optionsStorage.load();
  /** Del «Histórico»: se ve, pero no se anota ni se comparte su enlace. */
  const gone = sync === null;
  /** Desde aquí no se anota: lo anota otro dispositivo o es del «Histórico». */
  const frozen = () => gone || keeper.match.cloud.lost !== null;

  // Cabecera (D7): volver, el resultado en sets y compartir; debajo, el tema, el set en curso y los
  // ajustes. En horizontal es una franja de una línea con solo iconos: el texto queda para los
  // lectores de pantalla.
  const back = element(
    'a',
    { className: 'button button--plain live-top-button live-back', href: HOME_HASH },
    backIcon(),
    element('span', { className: 'live-label' }, 'Volver'),
  );
  const setsScore = element('strong', { className: 'live-result-score' });
  // Terminado, en horizontal el título de la ventana de fin de partido va aquí, en lugar del resultado.
  const finalTitle = element('h1', { className: 'live-result-final' }, 'Partido terminado');
  const result = element(
    'div',
    { className: 'live-result' },
    element('span', { className: 'live-result-label' }, 'Resultado partido'),
    setsScore,
    finalTitle,
  );
  const share = element(
    'button',
    { type: 'button', className: 'button button--plain live-top-button live-share' },
    shareIcon(),
    element('span', { className: 'live-label' }, 'Compartir'),
  );
  share.hidden = gone;
  share.addEventListener('click', () => {
    if (sync) createShareDialog(keeper, sync);
  });
  const settings = element(
    'button',
    { type: 'button', className: 'button button--plain live-top-button live-settings-button', ariaLabel: 'Ajustes del partido' },
    gearIcon(),
  );
  settings.addEventListener('click', async () => {
    const saved = await settingsDialog(keeper.match, options, signal);
    if (!saved) return;
    options = saved.options;
    optionsStorage.save(options);
    const before = rotationTeam(keeper.match);
    change((match) => setRotationTeam(applySettings(match, saved.settings, saved.overshoot), saved.rotation));
    // Al activarla o cambiar de equipo se piden sus dorsales, si no los tiene ya en este set.
    if (saved.rotation && saved.rotation !== before && canRotate() && !currentLineup(keeper.match, saved.rotation)) {
      void askLineup(saved.rotation);
    }
  });
  themeToggle.classList.add('live-top-button');
  // Pantalla completa, solo en la franja del móvil en horizontal (CSS) y donde el navegador la permite:
  // en Chrome de Android oculta la barra de direcciones; Safari en iPhone no la ofrece y no sale. Va
  // en la franja porque es el único sitio que no depende de la altura: con la barra de direcciones
  // visible no queda hueco en la columna central. Instalada como aplicación no hay barra que ocultar.
  const fullscreen = element('button', {
    type: 'button',
    className: 'button button--plain live-top-button live-fullscreen',
  });
  fullscreen.hidden = !document.fullscreenEnabled || isInstalledApp();
  const showFullscreen = () => {
    const on = document.fullscreenElement !== null;
    fullscreen.replaceChildren(
      on ? shrinkIcon() : expandIcon(),
      element('span', { className: 'live-label' }, on ? 'Minimizar' : 'Maximizar'),
    );
  };
  fullscreen.addEventListener('click', () => {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    change.catch(() => undefined);
  });
  document.addEventListener('fullscreenchange', showFullscreen);
  signal.addEventListener('abort', () => {
    document.removeEventListener('fullscreenchange', showFullscreen);
    // Al salir de anotar no se arrastra la pantalla completa al resto de la web.
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  });
  showFullscreen();
  const top = element('div', { className: 'live-top' }, back, themeToggle, result, settings, share, fullscreen);

  const setLabel = element('h1', { className: 'live-set' });
  const status = element('p', { className: 'live-status', role: 'status' });
  const warning = element('p', { className: 'live-warning', role: 'alert' });
  const notice = element('p', { className: 'live-notice', role: 'status' }, handOver);
  const messages = element('div', { className: 'live-messages' }, status, warning, notice);

  // Cada zona (D6): cabecera con el nombre y el indicador de saque, el área de punto y, debajo, el
  // tiempo muerto y el fallo de saque. Nada va dentro del área de punto, para que tocarlo no sume un punto.
  const zone = (team: TeamId) => {
    const name = element('button', { type: 'button', className: 'live-name' });
    name.addEventListener('click', async () => {
      const written = await renameDialog(teams()[team].name, team, signal);
      if (written !== null) change((match) => renameTeam(match, team, written));
    });
    const serve = element(
      'button',
      { type: 'button', className: 'live-serve' },
      element('span', { className: 'live-serve-pill' }, volleyballIcon(), 'Saque'),
    );
    serve.addEventListener('click', () => chooseServe(team));
    const points = element('span', { className: 'live-points numeric' });
    const marks = element('span', { className: 'live-marks' });
    const score = element('button', { type: 'button', className: 'live-score' }, points, marks);
    score.addEventListener('click', () => change((match) => scorePoint(match, team)));
    // Hermano del área de punto, no dentro: abrir la rotación no suma (D5).
    const rotation = element('button', { type: 'button', hidden: true });
    rotation.addEventListener('click', () => void openRotation(team));
    const card = element(
      'div',
      { className: 'live-card' },
      element('div', { className: 'live-team-head' }, name, serve),
      score,
      rotation,
    );
    // En marcha solo se ve el tiempo, para que quepa junto a «Fallo de saque» (D5).
    const timeoutLabel = element('span', {}, 'Tiempo muerto');
    const timeoutTime = element('span', {});
    const timeout = element(
      'button',
      { type: 'button', className: 'button button--tinted live-timeout numeric' },
      clockIcon(),
      timeoutLabel,
      timeoutTime,
    );
    timeout.addEventListener('click', () => void requestTimeout(team));

    const fault = element(
      'button',
      { type: 'button', className: 'button button--tinted live-fault' },
      faultIcon(),
      element('span', {}, 'Fallo de saque'),
    );
    fault.addEventListener('click', () => change((match) => serviceFault(match, team)));

    const extras = element('div', { className: 'live-team-actions' }, timeout, fault);
    const section = element('section', { className: 'live-team' }, card, extras);
    return { section, card, name, score, points, marks, serve, rotation, timeout, timeoutLabel, timeoutTime, fault };
  };
  const zones: PerTeam<ReturnType<typeof zone>> = { A: zone('A'), B: zone('B') };

  const swap = element(
    'button',
    { type: 'button', className: 'button button--tinted live-swap', ariaLabel: 'Intercambiar posiciones' },
    swapIcon(),
  );
  swap.addEventListener('click', () => {
    keeper.apply(toggleSwap);
    // Se intercambian las tarjetas y, con ellas, los recuadros de sets.
    render();
  });

  /** Las zonas van en el DOM en el orden en que se ven (D4), para que el foco siga ese orden. */
  const placeZones = () => {
    const [first, second] = keeper.match.swapped ? (['B', 'A'] as const) : (['A', 'B'] as const);
    zones[first].section.style.gridArea = 'first';
    zones[second].section.style.gridArea = 'second';
    swap.before(zones[first].section);
    swap.after(zones[second].section);
  };

  /** Con el partido terminado, la ventana del resultado ocupa el sitio de las zonas. */
  const summary = element('div', { className: 'live-summary' });

  const showSummary = ({ phase, state, results, firstSet }: LiveView) => {
    const finished = phase === 'finished';
    const draw = isDraw(finished, state.matchWinner);
    finalTitle.textContent = matchEndTitle(draw);
    for (const part of [zones.A.section, zones.B.section, swap]) part.hidden = finished;
    summary.hidden = !finished;
    // La ventana lleva el título y el resultado: sobran los de la cabecera. El recuadro del resultado
    // conserva su hueco para que los botones de alrededor no se muevan; en horizontal lleva el título.
    setLabel.hidden = finished;
    result.classList.toggle('live-result--gone', finished);
    if (!finished) return;
    const share = () =>
      openShareMenu({
        teams: teams(),
        // El registro del dispositivo: sin conexión también.
        source: async () => matchShare(keeper.match),
        code: gone ? null : keeper.match.cloud.code,
        signal,
        draw,
        history: !gone,
      });
    summary.replaceChildren(matchEnd(teams(), results, state.setsWon, liveStatsHash(keeper.match.id), share, draw, firstSet));
  };

  const bar = element('div', { className: 'live-bar' });

  const change = (apply: (match: LiveMatch) => LiveMatch) => {
    // Con el control en otro dispositivo, o del «Histórico», aquí ya no se anota.
    if (frozen()) return;
    keeper.apply(apply);
    notice.textContent = '';
    render();
    tick();
    // El guardado es asíncrono: si falla, se avisa cuando termina.
    void keeper.saved.then(showWarning);
    void sync?.flush();
  };

  /** El indicador apagado pasa el saque a ese equipo; entre sets, además empieza el set. */
  const chooseServe = (team: TeamId) => {
    if (servingTeam(keeper.match) === team) return;
    change((match) =>
      viewLiveMatch(match).phase === 'between_sets' ? startNextSet(match, team) : correctServe(match, team),
    );
  };

  /** Las ventanas de la rotación: se cierran al salir de la pantalla y al perder el control. */
  const rotationDialogs = new AbortController();
  signal.addEventListener('abort', () => rotationDialogs.abort());

  /** Se pueden poner o corregir los dorsales: en juego o entre sets. */
  const canRotate = () => {
    const { phase, nextSet } = viewLiveMatch(keeper.match);
    return !frozen() && (phase === 'playing' || (phase === 'between_sets' && nextSet !== null));
  };

  /** «Rotación»: el campo o, sin dorsales puestos, la ventana para ponerlos. */
  const openRotation = async (team: TeamId) => {
    if (!canRotate()) return;
    if (!currentLineup(keeper.match, team)) return askLineup(team);
    const answer = await rotationDialog({
      teamName: teams()[team].name,
      color: teams()[team].color,
      anchor: zones[team].card,
      read: () => {
        const lineup = currentLineup(keeper.match, team);
        return lineup && { lineup, serving: servingTeam(keeper.match) === team, bench: benchNumbers(keeper.match, team) };
      },
      rotate: (direction) => change((match) => correctRotation(match, team, direction)),
      substitute: (substitution) => change((match) => makeSubstitution(match, team, substitution)),
      signal: rotationDialogs.signal,
    });
    if (answer === 'edit') await askLineup(team);
  };

  /** Pide los dorsales; entre sets, guardarlos empieza además el siguiente (D6). */
  const askLineup = async (team: TeamId) => {
    const { phase, state, nextSet } = viewLiveMatch(keeper.match);
    const current = currentLineup(keeper.match, team);
    const starting = phase === 'between_sets' || (!current && untouched(state.set?.score));
    const serves = servingTeam(keeper.match) === team;
    const answer = await lineupDialog({
      title: `Dorsales · set ${phase === 'between_sets' ? nextSet : (state.set?.setNumber ?? 1)}`,
      teamName: teams()[team].name,
      initial: current ?? proposedLineup(keeper.match, team),
      // Con el set empezado se piden los del campo en ese momento, no los del principio del set.
      ...(!starting &&
        !current && {
          note: serves
            ? 'Como están ahora en el campo: en la 1, quien saca.'
            : 'Como están ahora en el campo, antes de rotar: saca el rival.',
        }),
      submitLabel: starting ? 'Empezar set' : 'Guardar',
      canDecline: !current,
      signal: rotationDialogs.signal,
    });
    if (answer === 'none') {
      // Se recuerda para el siguiente partido, como al elegir «No».
      options = { ...options, rotationTeam: null };
      optionsStorage.save(options);
      change((match) => setRotationTeam(match, null));
    } else if (answer) {
      change((match) => putLineup(match, team, answer));
    }
  };

  /** Sets en que ya se han pedido solos los dorsales: cerrada la ventana, no vuelve a salir. */
  const askedLineups = new Set<string>();

  /** Pide los dorsales antes de cada set: al abrir el partido, aunque ya esté comenzado, y al acabar el descanso (D5). */
  const askLineupOnce = () => {
    const team = rotationTeam(keeper.match);
    // Con otra ventana abierta se espera a que se cierre.
    if (!team || asking || !canRotate() || !top.isConnected || document.querySelector('dialog[open]')) return;
    const { phase, state, nextSet } = viewLiveMatch(keeper.match);
    const between = phase === 'between_sets';
    const started = hasScoring(keeper.match) && !untouched(state.set?.score);
    if (!between && (started || currentLineup(keeper.match, team))) return;
    const set = `${team}-${between ? nextSet : state.set?.setNumber}`;
    // Si se deshace el cierre del set y se vuelve a cerrar, se pregunta otra vez.
    const key = between ? `${set}-${keeper.match.events.at(-1)!.id}` : set;
    if (askedLineups.has(key)) return;
    askedLineups.add(key).add(set);
    void askLineup(team);
  };

  /** El campo en la tarjeta con «Siempre visible», o el botón «Rotación». */
  const showRotation = (team: TeamId) => {
    const { rotation, card } = zones[team];
    const shown = rotationTeam(keeper.match) === team && !gone;
    const court = shown && options.rotationView === 'always';
    rotation.hidden = !shown;
    rotation.disabled = !canRotate();
    rotation.className = court ? 'live-rotation live-rotation--court' : 'live-rotation';
    card.classList.toggle('live-card--court', court);
    if (!court) {
      rotation.replaceChildren(rotationIcon(), 'Rotación');
      return;
    }
    const lineup = currentLineup(keeper.match, team);
    const serving = servingTeam(keeper.match) === team;
    const players = lineup && playersOnCourt(lineup, serving);
    rotation.replaceChildren(
      element('span', { className: 'visually-hidden' }, 'Rotación. '),
      ...COURT_ORDER.map((position) => courtCell('span', position, players?.[position - 1] ?? null, serving)),
    );
  };

  const showWarning = () => {
    warning.textContent = keeper.saveFailed
      ? 'No se ha podido guardar en este dispositivo. Sigue anotando: se reintentará con el siguiente cambio.'
      : sync?.status === 'rejected'
        ? 'Enlace no válido, o partido caducado'
        : sync?.status === 'too-large'
          ? 'El partido es demasiado grande para enviarlo'
          : '';
  };

  const showSync = () => {
    // Al reintentar sin red se mantiene el aviso, para que no parpadee.
    if (!sync || sync.status === 'sending') return;
    status.textContent = syncLabel(sync.status);
  };
  const stopListening = sync?.onChange(() => {
    showSync();
    showWarning();
    // Al perder el control cambian los botones.
    if (keeper.match.cloud.lost) render();
  });
  if (stopListening) signal.addEventListener('abort', stopListening);

  const requestTimeout = async (team: TeamId) => {
    if (timeoutNeedsConfirmation(keeper.match, team)) {
      const { set } = viewLiveMatch(keeper.match).state;
      const confirmed = await confirmDialog(
        `${teams()[team].name} ya ha pedido los ${set?.rules.maxTimeouts} tiempos muertos de este set. ¿Registrar otro?`,
        'Registrar',
      );
      if (!confirmed) return;
    }
    change((match) => addTimeout(match, team));
  };

  const render = () => {
    const view = viewLiveMatch(keeper.match);
    const { state, phase } = view;
    const lost = frozen();
    // Entre sets ya se muestra el siguiente, a 0-0: lo empieza el primer punto o el indicador de saque.
    const set = phase === 'between_sets' ? null : state.set;
    const serving = servingTeam(keeper.match);
    const canServe = !lost && (phase === 'playing' || phase === 'between_sets');
    setLabel.replaceChildren(headline(view), ...winnerNote(view));
    // En el mismo orden que las tarjetas.
    setsScore.replaceChildren(setBoxes(teams(), state.setsWon, keeper.match.swapped ? ['B', 'A'] : ['A', 'B']));
    settings.disabled = lost;
    for (const team of TEAMS) {
      const { section, card, name, score, points, marks, serve } = zones[team];
      const { name: teamName, color } = teams()[team];
      name.textContent = teamName;
      name.ariaLabel = `Cambiar el nombre de ${teamName}`;
      name.disabled = lost;
      section.ariaLabel = teamName;
      paintTeam(card, color);
      points.textContent = String(set?.score[team] ?? 0);
      score.disabled = !canServe;

      const serves = serving === team;
      serve.setAttribute('aria-pressed', String(serves));
      serve.ariaLabel = serves ? `Saque de ${teamName}, activo` : `Saque de ${teamName}, pasar el saque`;
      serve.disabled = !canServe;

      const taken = set?.timeouts[team] ?? 0;
      const max = state.set?.rules.maxTimeouts ?? 2;
      marks.replaceChildren(...timeoutMarks(taken, max));
      score.ariaLabel = `Punto para ${teamName}. Van ${points.textContent}. ${taken} de ${max} tiempos muertos pedidos.`;
      showRotation(team);
    }
    if (lost) rotationDialogs.abort();
    placeZones();
    showSummary(view);
    bar.replaceChildren(...(gone ? goneControls(view) : lost ? lostControls() : controls(view)));
    showSync();
    askToClose(view);
  };

  /** Último evento del partido cuando se preguntó: con «No», no se vuelve a preguntar solo (D3). */
  let askedAt: string | null = null;

  const askToClose = ({ phase, state }: LiveView) => {
    if (phase !== 'set_won') {
      // Al salir de la fase se olvida: rehacer devuelve el mismo evento y hay que preguntar otra vez.
      askedAt = null;
      return;
    }
    const last = keeper.match.events.at(-1)!.id;
    if (frozen() || askedAt === last) return;
    askedAt = last;
    const winner = state.setWinner ?? 'A';
    const score = state.set!.score;
    void choiceDialog(
      setWonText(winner, score, state.setsWonBefore, keeper.match.rules, (team) => teams()[team].name),
      [{ value: 'yes', label: 'Sí', className: 'button--filled' }],
      { title: '¿Cerrar set?', cancelLabel: 'No', signal },
    ).then((answer) => {
      // `change` y `closeSet` no hacen nada si se ha perdido el control o el set ya no está ganado.
      if (answer === 'yes' && !signal.aborted) void closeAndAsk();
    });
  };

  /** Se está preguntando si el partido ha terminado: el descanso espera a la respuesta. */
  let asking = false;

  /** Cierra el set; en un amistoso, pregunta después si el partido ha terminado (D3). */
  const closeAndAsk = async () => {
    asking = isFriendly(keeper.match.rules.bestOf);
    change((match) => closeSet(match));
    const { phase, canEndMatch } = viewLiveMatch(keeper.match);
    if (phase !== 'between_sets' || !canEndMatch) {
      asking = false;
      tick();
      return;
    }
    const answer = await choiceDialog('¿Partido terminado?', [{ value: 'yes', label: 'Sí', className: 'button--filled' }], {
      cancelLabel: 'No',
      signal,
    });
    asking = false;
    if (answer === 'yes' && !signal.aborted) change((match) => endMatch(match));
    else tick();
  };

  /** Cierra el set en juego de un amistoso, aunque no esté ganado, tras confirmarlo (D2). */
  const confirmCloseSet = async () => {
    const score = viewLiveMatch(keeper.match).state.set?.score;
    if (!score) return;
    const tied = score.A === score.B;
    const confirmed = await choiceDialog(
      tied ? `Se cerrará el set ${score.A}-${score.B} en empate, sin ganador.` : `¿Cerrar el set ${score.A}-${score.B}?`,
      [{ value: 'yes', label: 'Cerrar set', className: 'button--filled' }],
      { title: '¿Cerrar set?', signal },
    );
    if (confirmed === 'yes' && !signal.aborted) void closeAndAsk();
  };

  /** Termina un amistoso desde el descanso, tras confirmarlo (D3). */
  const confirmEndMatch = async () => {
    const { setsWon } = viewLiveMatch(keeper.match).state;
    const confirmed = await confirmDialog(
      `El partido terminará con ${setsWon.A}-${setsWon.B} en sets. «Deshacer» lo recupera.`,
      'Terminar partido',
    );
    if (confirmed && !signal.aborted) change((match) => endMatch(match));
  };

  // Cuentas atrás, solo informativas: la del tiempo muerto en su botón y la del descanso delante.
  const breakTitle = element('h2', {});
  const breakTime = element('p', { className: 'live-countdown numeric', role: 'timer' });
  const breakDialog = element(
    'dialog',
    { className: 'live-break' },
    breakTitle,
    breakTime,
    element(
      'form',
      { method: 'dialog' },
      element('button', { autofocus: true, className: 'button button--tinted' }, 'Cerrar'),
    ),
  );
  /** Descanso que ya se ha enseñado: una vez cerrado no vuelve a salir. */
  let shownBreak: string | null = null;

  const tick = () => {
    const now = Date.now();
    const lost = frozen();
    const playing = !lost && viewLiveMatch(keeper.match).phase === 'playing';
    const timeout = timeoutCountdown(keeper.match);
    const serving = servingTeam(keeper.match);
    for (const team of TEAMS) {
      const { timeout: button, timeoutLabel, timeoutTime, fault } = zones[team];
      fault.hidden = !options.serviceError;
      // Con la cuenta atrás en marcha se puede pulsar: el juego puede reanudarse con un fallo.
      fault.disabled = !playing || serving !== team;
      const left = timeout?.team === team ? Math.min(timeout.endsAt - now, timeout.durationMs) : 0;
      const running = playing && left > 0;
      const time = running ? formatCountdown(left) : '';
      // Oculto a la vista, pero los lectores de pantalla siguen diciendo de qué es el tiempo.
      timeoutLabel.classList.toggle('visually-hidden', running);
      if (timeoutTime.textContent !== time) timeoutTime.textContent = time;
      button.classList.toggle('running', running);
      button.disabled = !playing || running;
    }

    const rest = setBreakCountdown(keeper.match);
    const left = rest && !lost ? Math.min(rest.endsAt - now, rest.durationMs) : 0;
    if (!rest || left <= 0) {
      if (breakDialog.open) breakDialog.close();
      askLineupOnce();
      return;
    }
    breakTime.textContent = formatCountdown(left);
    if (shownBreak !== rest.eventId && breakDialog.isConnected && !asking) {
      shownBreak = rest.eventId;
      const { setsWon, set } = viewLiveMatch(keeper.match).state;
      // El número del set cerrado: en un amistoso, los empatados no suman a ningún equipo.
      breakTitle.textContent = `Descanso · fin del set ${set?.setNumber ?? setsWon.A + setsWon.B}`;
      breakDialog.showModal();
    }
    askLineupOnce();
  };
  const timer = setInterval(tick, 250);
  signal.addEventListener('abort', () => clearInterval(timer));

  /** Otro dispositivo anota: se avisa y se ofrece seguirlo o volver a tomar el control. */
  const lostControls = (): HTMLElement[] => {
    const { id, cloud } = keeper.match;
    const discarded = cloud.lost?.discarded ?? 0;
    const text =
      'Otro dispositivo ha tomado el control: desde aquí ya no se anota.' +
      (discarded === 0
        ? ''
        : discarded === 1
          ? ' Se ha descartado 1 cambio que no se había enviado.'
          : ` Se han descartado ${discarded} cambios que no se habían enviado.`);
    return [
      element('p', { className: 'live-offer live-lost', role: 'alert' }, text),
      actions(
        ...(cloud.code
          ? [element('a', { className: 'button button--tinted', href: followHash(cloud.code) }, 'Seguir el partido')]
          : []),
        element(
          'a',
          { className: 'button button--tinted', href: liveHash(id, cloud.editKey) },
          'Volver a tomar el control',
        ),
      ),
    ];
  };

  /** Del «Histórico»: sin anotar; terminado, «Estadísticas» va en la ventana de fin de partido. */
  const goneControls = ({ phase }: LiveView): HTMLElement[] => {
    const back = element('a', { className: 'button button--filled live-close', href: HOME_HASH }, 'Volver');
    if (phase === 'finished') return [actions(back)];
    const stats = element('a', { className: 'button button--tinted', href: liveStatsHash(keeper.match.id) }, 'Estadísticas');
    return [actions(stats, back)];
  };

  const actions = (...buttons: HTMLElement[]) => element('div', { className: 'live-actions' }, ...buttons);

  /**
   * «Ganador: … · queda 1 set» bajo el set en curso, con todos los sets y ya cerrado el que da el
   * partido: deshacer ese cierre la quita (T4).
   */
  const winnerNote = ({ phase, state }: LiveView): HTMLElement[] => {
    const text = phase === 'set_won' ? null : winnerLine(state.setsWon, keeper.match.rules, (team) => teams()[team].name);
    return text ? [element('span', { className: 'live-winner' }, text)] : [];
  };

  /** El set en curso; terminado el partido no se ve. */
  const headline = ({ phase, state }: LiveView): string => {
    const number = state.set?.setNumber ?? 1;
    if (phase === 'set_won') return `Set ${number} terminado`;
    return `En curso: Set ${phase === 'between_sets' ? number + 1 : number}`;
  };

  const undo = () => {
    const button = element(
      'button',
      { type: 'button', className: 'button button--destructive live-undo' },
      undoIcon(),
      'Deshacer',
    );
    button.disabled = !viewLiveMatch(keeper.match).canUndo;
    button.addEventListener('click', () => change((match) => undoLast(match)));
    return button;
  };

  const redo = () => {
    const button = element('button', { type: 'button', className: 'button button--tinted live-redo' }, redoIcon(), 'Rehacer');
    button.disabled = !viewLiveMatch(keeper.match).canRedo;
    button.addEventListener('click', () => change((match) => redoLast(match)));
    return button;
  };

  const history = () => {
    const row = actions(undo(), redo());
    row.classList.add('live-history');
    return row;
  };

  /** «Cerrar set» bajo «Deshacer», solo en un amistoso con algún punto (D2). */
  const closeEarly = () => {
    const button = element('button', { type: 'button', className: 'button button--tinted live-close-early' }, 'Cerrar set');
    button.addEventListener('click', () => void confirmCloseSet());
    return button;
  };

  const controls = ({ phase, state, canCloseSet, canEndMatch }: LiveView): HTMLElement[] => {
    const set = state.set;
    switch (phase) {
      case 'playing':
        return [history(), ...(canCloseSet && isFriendly(keeper.match.rules.bestOf) ? [closeEarly()] : [])];
      case 'between_sets': {
        const end = element('button', { type: 'button', className: 'button button--tinted live-end-match' }, 'Terminar partido');
        end.addEventListener('click', () => void confirmEndMatch());
        return [history(), ...(canEndMatch ? [end] : [])];
      }
      case 'set_won': {
        const winner = state.setWinner ?? 'A';
        const close = element('button', { type: 'button', className: 'button button--filled live-close' }, 'Cerrar set');
        close.addEventListener('click', () => void closeAndAsk());
        return [
          element(
            'p',
            { className: 'live-offer' },
            `Set ganado por ${teams()[winner].name}, ${set?.score.A}-${set?.score.B}.`,
          ),
          history(),
          close,
        ];
      }
      // El resultado va en la ventana de fin de partido; ya no queda nada que rehacer.
      case 'finished':
        return [actions(undo(), element('a', { className: 'button button--filled live-close', href: HOME_HASH }, 'Volver'))];
    }
  };

  const first = keeper.match.swapped ? zones.B : zones.A;
  const second = keeper.match.swapped ? zones.A : zones.B;
  const children = [top, setLabel, messages, first.section, swap, second.section, summary, bar, breakDialog];
  render();
  tick();
  return children;
}
