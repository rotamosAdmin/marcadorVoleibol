import { confirmDialog } from '../components/confirm-dialog';
import { element } from '../util/element';
import { downloadIcon, playIcon, shareIcon, trashIcon } from '../components/icons';
import { setBoxes } from '../components/set-boxes';
import { projectFromSavedMatch } from '../domain/live-import';
import { viewLiveMatch, type LiveMatch } from '../domain/live-match';
import { isDraw } from '../domain/match-end';
import { matchTitle } from '../domain/match-share';
import { winnerLine } from '../domain/winner-line';
import type { Score } from '../domain/project';
import { exportFileName } from '../format/export-project';
import { LiveCloudClient } from '../services/live-cloud-client';
import { availableMatches, splitMatches } from '../services/live-match-pruner';
import { removeLiveMatch } from '../services/live-match-remover';
import { createPackage, saveCopy } from '../services/save-copy';
import { canShareFile } from '../services/share-files';
import { loadTextMeasurer } from '../services/text-measurer';
import { deviceId } from '../storage/device-id';
import type { LiveMatchRepository } from '../storage/repositories';
import { followHash, liveHash } from '../routes/routes';
import { shareHistoryLink } from './share-menu';

const ZIP_TYPE = 'application/zip';

/**
 * Los partidos que se anotan en este dispositivo, plegados, para continuarlos, guardarlos o
 * eliminarlos (L1). Sin ninguno no ocupa nada. Solo existe en el navegador. Los terminados muestran
 * su resultado, que abre el historial, y comparten su enlace (D8). Los que ya no están en la nube van
 * aparte, en «Histórico» (`historico-en-el-movil`, D2): con su fecha y su resultado, que abre su final
 * con la copia del dispositivo; se descargan y se eliminan, pero no se continúan ni comparten su enlace.
 */
export function createLiveMatchList(
  live: LiveMatchRepository,
  signal: AbortSignal,
  cloud = new LiveCloudClient(),
): HTMLElement {
  const items = element('ul', { className: 'project-list ios-list' });
  // Se crea una sola vez: al eliminar un partido, la lista sigue desplegada.
  const previous = element(
    'details',
    { hidden: true },
    element('summary', { className: 'button button--tinted' }, 'Partidos anteriores'),
    items,
  );
  const historyItems = element('ul', { className: 'project-list ios-list' });
  const history = element(
    'details',
    { hidden: true },
    element('summary', { className: 'button button--tinted' }, 'Histórico'),
    historyItems,
  );
  const status = element('p', { className: 'error', role: 'alert' });
  const note = element('p', { className: 'muted', role: 'status' });

  const shares = canShareFiles();

  const refresh = async (checkCloud = false) => {
    try {
      const { active, history: gone } = checkCloud ? await availableMatches(live, cloud) : splitMatches(await live.list());
      if (signal.aborted) return;
      // Sin las tipografías no se puede crear el archivo: así luego funciona sin conexión.
      if (active.length + gone.length > 0) loadTextMeasurer().catch(() => undefined);
      items.replaceChildren(...active.map(matchItem));
      previous.hidden = active.length === 0;
      historyItems.replaceChildren(...gone.map(historyItem));
      history.hidden = gone.length === 0;
    } catch (error) {
      console.error('No se han podido leer los partidos en directo', error);
      status.textContent = 'No se han podido leer los partidos que anotas en este dispositivo.';
    }
  };

  const download = async (match: LiveMatch, title: string) => {
    status.textContent = '';
    note.textContent = '';
    try {
      await saveCopy(projectFromSavedMatch(match), null);
    } catch (error) {
      console.error('No se ha podido descargar el partido', error);
      status.textContent = `No se ha podido descargar «${title}».`;
    }
  };

  const downloadButton = (match: LiveMatch, title: string): HTMLElement => {
    const button = iconButton('Descargar', downloadIcon());
    button.addEventListener('click', async () => {
      button.disabled = true;
      await download(match, title);
      button.disabled = false;
    });
    return button;
  };

  const shareButton = (match: LiveMatch, title: string): HTMLElement => {
    const button = iconButton('Compartir', shareIcon());
    // Se prepara ya: iOS solo deja compartir justo después del toque.
    const file = zipFile(match);
    file.catch(() => undefined);
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await navigator.share({ files: [await file] });
      } catch (error) {
        // Cancelar el menú no es un fallo. Si el navegador rechaza el ZIP, al menos se descarga.
        if ((error as Error).name !== 'AbortError') await download(match, title);
      }
      button.disabled = false;
    });
    return button;
  };

  /** Terminado, compartir pasa el enlace del historial, no el archivo (D8). */
  const shareLinkButton = (match: LiveMatch, code: string | null): HTMLElement => {
    const button = iconButton('Compartir', shareIcon());
    // Sin código no hay enlace que pasar.
    button.disabled = code === null;
    button.addEventListener('click', async () => {
      if (code === null) return;
      status.textContent = '';
      const { phase, state } = viewLiveMatch(match);
      const result = await shareHistoryLink(match.teams, code, isDraw(phase === 'finished', state.matchWinner));
      if (result === 'copied') note.textContent = `Enlace de «${matchTitle(match.teams)}» copiado.`;
      if (result === 'failed') status.textContent = `No se ha podido copiar el enlace de «${matchTitle(match.teams)}».`;
    });
    return button;
  };

  const removeButton = (match: LiveMatch): HTMLElement => {
    const button = element('button', { type: 'button', className: 'button button--destructive' }, trashIcon(), 'Eliminar');
    button.addEventListener('click', async () => {
      status.textContent = '';
      note.textContent = '';
      button.disabled = true;
      const outcome = await removeLiveMatch(match, {
        live,
        cloud,
        deviceId: deviceId(),
        confirm: (message) => confirmDialog(message, 'Eliminar'),
      });
      button.disabled = false;
      if (outcome.kind === 'failed') status.textContent = outcome.message;
      if (outcome.kind === 'removed') await refresh();
    });
    return button;
  };

  const matchItem = (match: LiveMatch): HTMLElement => {
    const { phase, state } = viewLiveMatch(match);
    const finished = phase === 'finished';
    const { code, lost } = match.cloud;
    const cloudNotes = [code ? `código ${code}` : 'sin código todavía', ...(lost ? ['ya no lo anotas aquí'] : [])];
    const progress = isDraw(finished, state.matchWinner)
      ? [`Empate ${state.setsWon.A}–${state.setsWon.B}`]
      : finished
        ? ['terminado']
        : [
            `Sets ${state.setsWon.A}–${state.setsWon.B}`,
            `set ${state.set?.setNumber ?? 1}`,
            ...winnerNote(match, state.setsWon),
          ];
    const title = matchTitle(match.teams);
    const open = finished
      ? // El resultado abre el historial: al seguirlo por su código o, sin él, al anotar, que también muestra el final.
        element(
          'a',
          { className: 'button button--tinted live-matches__result', href: code ? followHash(code) : liveHash(match.id) },
          setBoxes(match.teams, state.setsWon),
        )
      : element('a', { className: 'button button--filled', href: liveHash(match.id) }, playIcon(), lost ? 'Abrir' : 'Continuar');
    return element(
      'li',
      { className: 'project-item' },
      element(
        'div',
        { className: 'live-matches__header' },
        element('h3', {}, title),
        ...(finished ? [shareLinkButton(match, code)] : shares ? [shareButton(match, title)] : []),
        downloadButton(match, title),
      ),
      element('p', { className: 'muted' }, [...progress, ...cloudNotes].join(' · ')),
      element('div', { className: 'actions live-matches__actions' }, open, removeButton(match)),
    );
  };

  /** Uno del «Histórico»: la fecha en que se creó y cómo quedó; el resultado abre su final (D3). */
  const historyItem = (match: LiveMatch): HTMLElement => {
    const { phase, state } = viewLiveMatch(match);
    const finished = phase === 'finished';
    const title = matchTitle(match.teams);
    const progress = isDraw(finished, state.matchWinner)
      ? [`Empate ${state.setsWon.A}–${state.setsWon.B}`]
      : finished
        ? ['terminado']
        : [`sin terminar, set ${state.set?.setNumber ?? 1}`];
    const open = element(
      'a',
      { className: 'button button--tinted live-matches__result', href: liveHash(match.id) },
      setBoxes(match.teams, state.setsWon),
    );
    return element(
      'li',
      { className: 'project-item' },
      element('div', { className: 'live-matches__header' }, element('h3', {}, title), downloadButton(match, title)),
      element('p', { className: 'muted' }, [shortDate(match.createdAt), ...progress].join(' · ')),
      element('div', { className: 'actions live-matches__actions' }, open, removeButton(match)),
    );
  };

  void refresh(true);

  return element('div', { className: 'live-matches' }, status, note, previous, history);
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

/** «12 dic 2026». */
export function shortDate(timestamp: string): string {
  return DATE_FORMAT.format(new Date(timestamp));
}

/** Botón solo con icono; su nombre lo anuncia el lector de pantalla. */
function iconButton(label: string, icon: SVGSVGElement): HTMLButtonElement {
  const className = 'button button--tinted live-matches__icon';
  return element('button', { type: 'button', className, ariaLabel: label }, icon);
}

async function zipFile(match: LiveMatch): Promise<File> {
  const project = projectFromSavedMatch(match);
  return new File([await createPackage(project)], exportFileName(project), { type: ZIP_TYPE });
}

function canShareFiles(): boolean {
  return canShareFile(new File([''], 'partido.zip', { type: ZIP_TYPE }));
}

/** «Ganador: … · queda 1 set», con todos los sets y un equipo que ya tiene los necesarios (T4). */
function winnerNote(match: LiveMatch, setsWon: Score): string[] {
  const line = winnerLine(setsWon, match.rules, (team) => match.teams[team].name);
  return line ? [line] : [];
}
