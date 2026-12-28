import { element } from '../util/element';
import { createLiveThemeToggle } from '../components/live-theme-toggle';
import { matchEnd } from '../components/match-end';
import { setBoxes } from '../components/set-boxes';
import { setResults } from '../components/set-results';
import { paintTeam } from '../components/team-paint';
import { timeoutMarks } from '../components/timeout-marks';
import { normalizeReadCode } from '../domain/live-cloud';
import { formatAge } from '../domain/live-age';
import type { LiveSummary } from '../domain/live-summary';
import { isDraw } from '../domain/match-end';
import { winnerLine } from '../domain/winner-line';
import { matchShare, type MatchShare } from '../domain/match-share';
import type { TeamId } from '../domain/project';
import { LiveCloudClient } from '../services/live-cloud-client';
import { LiveFollower, type FollowState } from '../services/live-follower';
import { preloadShareAssets } from '../services/share-files';
import type { LiveThemeStorage } from '../storage/live-theme';
import { followStatsHash, HOME_HASH } from '../routes/routes';
import { openShareMenu } from './share-menu';

/** Cada cuánto se actualiza «actualizado hace…» entre consulta y consulta. */
const AGE_REFRESH_MS = 1_000;

/**
 * Seguir un partido por su código (L5). Consulta cada pocos segundos mientras la pantalla está
 * abierta; `signal` se cancela al salir.
 */
export function createFollowView(
  theme: LiveThemeStorage,
  rawCode: string,
  signal: AbortSignal,
  cloud: LiveCloudClient = new LiveCloudClient(),
): HTMLElement {
  const code = normalizeReadCode(rawCode);
  const root = element('div', { className: 'follow' });
  // En claro salvo que se haya elegido oscuro, como al anotar (D5).
  const themeToggle = createLiveThemeToggle(theme, signal);
  if (!code) {
    root.append(
      message('Código no válido', 'El código no es válido. Tiene 6 letras y números, por ejemplo K7M4QX.'),
    );
    return root;
  }

  const follower = new LiveFollower(cloud, code);

  /**
   * El registro completo, para la imagen y el PDF: se lee una vez al ver el partido terminado (D4).
   * Si falla, se reintenta al volver a pedirlo.
   */
  let log: Promise<MatchShare> | null = null;
  const finishedLog = (): Promise<MatchShare> => {
    log ??= cloud.readLog(code).then((result) => {
      if (result.kind === 'record') return matchShare(result.record.match);
      log = null;
      throw new Error(`No se ha podido leer el registro: ${result.kind}`);
    });
    return log;
  };
  const share = (summary: LiveSummary) => () =>
    openShareMenu({ teams: summary.teams, source: finishedLog, code, signal, draw: summaryDraw(summary) });

  const render = () => {
    const state = follower.state;
    switch (state.kind) {
      case 'missing':
        root.replaceChildren(
          message(
            'Partido no encontrado',
            `No encontramos el partido ${code}. Revisa el código: puede que ya no esté disponible, porque los partidos se borran 30 días después de la última vez que se anotan o cuando quien los anota los elimina.`,
          ),
        );
        return;
      case 'loading':
        root.replaceChildren(
          element('h1', { className: 'follow-title' }, 'Seguir un partido'),
          element('p', { className: 'follow-note', role: 'status' }, 'Cargando el partido…'),
        );
        return;
      case 'waiting':
        root.replaceChildren(
          message(
            'Partido sin cargar',
            state.connection === 'offline'
              ? 'No tienes conexión. El partido se cargará en cuanto vuelva la red.'
              : 'No se puede cargar el partido ahora. Se reintentará solo.',
          ),
        );
        return;
      case 'live':
        root.replaceChildren(...board(state));
    }
  };

  /** «Actualizado hace…» y los avisos de conexión: lo único que cambia sin que lleguen datos. */
  const refreshStatus = () => {
    const state = follower.state;
    if (state.kind !== 'live') return;
    const status = root.querySelector<HTMLElement>('.follow-status');
    const connection = root.querySelector<HTMLElement>('.follow-connection');
    if (status) status.textContent = `Actualizado ${formatAge(Date.now() - Date.parse(state.summary.updatedAt))}`;
    if (connection) connection.textContent = connectionNotice(state);
  };

  const board = (state: Extract<FollowState, { kind: 'live' }>): HTMLElement[] => {
    const { summary } = state;
    // Terminado, el título y el resultado los lleva la ventana de fin de partido.
    const finished = summary.phase === 'finished';
    if (finished) {
      void preloadShareAssets();
      finishedLog().catch(() => undefined);
    }
    document.title = `${summary.teams.A.name} – ${summary.teams.B.name}`;
    return [
      element(
        'div',
        { className: 'follow-top' },
        element('a', { className: 'button button--plain', href: HOME_HASH }, '‹ Inicio'),
        ...(finished
          ? []
          : [
              element('h1', { className: 'follow-set' }, headline(summary), ...winnerNote(summary)),
              element('span', { className: 'follow-sets' }, 'Sets', setBoxes(summary.teams, summary.setsWon)),
            ]),
        themeToggle,
        element('span', { className: 'follow-status', role: 'status' }),
      ),
      element('p', { className: 'follow-connection', role: 'alert' }),
      // Terminado, el enlace sirve de historial: la ventana de fin de partido, no el marcador.
      ...(finished
        ? [
            matchEnd(
              summary.teams,
              summary.sets,
              summary.setsWon,
              followStatsHash(code),
              share(summary),
              summaryDraw(summary),
              summary.firstSet,
            ),
          ]
        : [element('div', { className: 'follow-zones' }, zone(summary, 'A'), zone(summary, 'B')), ...closedSets(summary)]),
    ];
  };

  const unlisten = follower.onChange(() => {
    render();
    refreshStatus();
  });
  const ticker = setInterval(refreshStatus, AGE_REFRESH_MS);
  signal.addEventListener('abort', () => {
    unlisten();
    clearInterval(ticker);
  });

  render();
  follower.start(signal);
  return root;
}

function connectionNotice(state: Extract<FollowState, { kind: 'live' }>): string {
  if (state.connection === 'offline') {
    return 'No tienes conexión: lo que ves puede no ser lo último. Se reintentará al volver la red.';
  }
  if (state.connection === 'unavailable') return 'No se puede actualizar ahora. Se reintentará solo.';
  return '';
}

/** El partido terminado sin ganador. */
function summaryDraw({ phase, winner }: LiveSummary): boolean {
  return isDraw(phase === 'finished', winner);
}

/** «Ganador: … · queda 1 set»: con todos los sets, mientras queda alguno por jugar (T4). */
function winnerNote({ teams, setsWon, bestOf, playAllSets, phase }: LiveSummary): HTMLElement[] {
  if (phase === 'finished' || phase === 'set_won') return [];
  const text = winnerLine(setsWon, { bestOf, ...(playAllSets && { playAllSets }) }, (team) => teams[team].name);
  return text ? [element('span', { className: 'follow-winner' }, text)] : [];
}

function headline({ phase, setNumber }: LiveSummary): string {
  return phase === 'between_sets' ? `Set ${setNumber} terminado` : `Set ${setNumber}`;
}

function zone(summary: LiveSummary, team: TeamId): HTMLElement {
  const { name, color } = summary.teams[team];
  const serving = summary.serving === team;
  const taken = summary.timeouts[team];
  const max = summary.maxTimeouts ?? 2;
  const box = element(
    'section',
    { className: 'follow-team', ariaLabel: `${name}: ${summary.score[team]} puntos` },
    element('span', { className: 'follow-name' }, name),
    element('span', { className: 'follow-points numeric' }, String(summary.score[team])),
    element(
      'span',
      { className: 'follow-timeouts', role: 'img', ariaLabel: `${taken} de ${max} tiempos muertos pedidos` },
      ...timeoutMarks(taken, max),
    ),
  );
  if (serving) box.append(element('span', { className: 'follow-serve' }, 'Saque'));
  box.classList.toggle('serving', serving);
  paintTeam(box, color);
  return box;
}

/** Los sets ya cerrados, mientras se juega. */
function closedSets(summary: LiveSummary): HTMLElement[] {
  const firstSet = summary.firstSet ?? 1;
  if (summary.sets.length === 0 && firstSet === 1) return [];
  return [
    element(
      'section',
      { className: 'follow-results', ariaLabel: 'Sets terminados' },
      element('h3', {}, 'Sets terminados'),
      setResults(summary.sets, summary.teams, firstSet),
    ),
  ];
}

function message(title: string, text: string): HTMLElement {
  return element(
    'div',
    { className: 'live-message' },
    element('h1', { className: 'follow-title' }, title),
    element('p', { role: 'alert' }, text),
    element('a', { className: 'button button--filled', href: HOME_HASH }, 'Volver al inicio'),
  );
}
