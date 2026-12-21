import { element } from '../components/element';
import { cameraIcon, documentIcon, linkIcon } from '../components/icons';
import type { LiveTeam } from '../domain/live-match';
import { historyLink, historyText, matchTitle, type MatchShare } from '../domain/match-share';
import type { PerTeam } from '../domain/project';
import { currentImageTheme, shareImageFile, shareOrDownload, sharePdfFile } from '../services/share-files';

export interface ShareMenuOptions {
  readonly teams: PerTeam<LiveTeam>;
  /** Los datos de la imagen y del PDF; al seguir, el registro llega de la nube. */
  readonly source: () => Promise<MatchShare>;
  /** El código para seguir el partido; sin él, «Compartir historial» queda apagado. */
  readonly code: string | null;
  /** Cierra el menú al salir de la pantalla. */
  readonly signal?: AbortSignal;
  /** El partido acabó en empate: el texto del historial lo dice. */
  readonly draw?: boolean;
  /** Sin historial que compartir, como en el estudio (`estadisticas-en-el-estudio`, D9): no se ofrece. */
  readonly history?: boolean;
  /**
   * Cómo se guarda la imagen o el PDF donde no se pueden compartir ni descargar, como en el
   * programa de Windows: pregunta dónde. Sin ella, se comparte o se descarga.
   */
  readonly save?: (file: File) => Promise<unknown>;
}

/**
 * Menú «Compartir» (D6), en la ventana de fin de partido y en «Estadísticas»: imagen, PDF y el
 * enlace del historial. La imagen y el PDF se preparan al abrirlo, no al elegir: iOS solo deja
 * compartir justo después del toque.
 */
export function openShareMenu({
  teams,
  source,
  code,
  signal,
  draw = false,
  history: withHistory = true,
  save = shareOrDownload,
}: ShareMenuOptions): void {
  const data = source();
  // El tema se toma ahora: la hoja es modal, así que no cambia mientras se prepara la imagen.
  const theme = currentImageTheme();
  const files = {
    image: data.then((share) => shareImageFile(share, theme)),
    pdf: data.then(sharePdfFile),
  };

  const image = action(cameraIcon(), 'Compartir imagen');
  const pdf = action(documentIcon(), 'Compartir PDF');
  const history = action(linkIcon(), 'Compartir historial');
  const cancel = element('button', { type: 'button', className: 'share-sheet__cancel', autofocus: true }, 'Cancelar');
  const dialog = element(
    'dialog',
    { className: 'share-sheet', ariaLabel: 'Compartir' },
    element(
      'div',
      { className: 'share-sheet__group', role: 'group' },
      image.button,
      pdf.button,
      ...(withHistory ? [history.button] : []),
    ),
    cancel,
  );
  const close = () => dialog.close();
  cancel.addEventListener('click', close);
  signal?.addEventListener('abort', close);
  dialog.addEventListener('close', () => {
    signal?.removeEventListener('abort', close);
    dialog.remove();
  });
  // Un toque fuera de la hoja, en el fondo, la cierra como en iOS.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });

  const prepare = ({ button, note }: Action, file: Promise<File>, failure: string) => {
    button.disabled = true;
    note.textContent = 'Preparando…';
    file.then(
      (ready) => {
        button.disabled = false;
        note.textContent = '';
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            await save(ready);
            close();
          } catch (error) {
            console.error(failure, error);
            button.disabled = false;
            note.textContent = 'No se ha podido guardar';
          }
        });
      },
      (error) => {
        console.error(failure, error);
        note.textContent = navigator.onLine ? 'No se ha podido crear' : 'Sin conexión';
      },
    );
  };
  prepare(image, files.image, 'No se ha podido crear la imagen');
  prepare(pdf, files.pdf, 'No se ha podido crear el PDF');

  if (withHistory && code) {
    history.button.addEventListener('click', async () => {
      const result = await shareHistoryLink(teams, code, draw);
      if (result === 'shared') close();
      else history.note.textContent = result === 'copied' ? 'Enlace copiado' : historyLink(location.origin, code);
    });
  } else if (withHistory) {
    // Aún no ha llegado a la nube: no hay enlace que pasar.
    history.button.disabled = true;
    history.note.textContent = 'Sin conexión';
  }

  document.body.append(dialog);
  dialog.showModal();
}

/**
 * Comparte el enlace del historial: en el móvil, con el menú del sistema; en el ordenador, lo copia.
 * `failed` si no se ha podido copiar.
 */
export async function shareHistoryLink(
  teams: PerTeam<LiveTeam>,
  code: string,
  draw = false,
): Promise<'shared' | 'copied' | 'failed'> {
  const link = historyLink(location.origin, code);
  if (matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: matchTitle(teams), text: historyText(teams, link, draw) });
    } catch {
      // Cancelar el menú del sistema no es un fallo.
    }
    return 'shared';
  }
  try {
    await navigator.clipboard.writeText(link);
    return 'copied';
  } catch {
    return 'failed';
  }
}

interface Action {
  readonly button: HTMLButtonElement;
  readonly note: HTMLElement;
}

function action(icon: SVGSVGElement, label: string): Action {
  const note = element('span', { className: 'share-sheet__note' });
  const button = element(
    'button',
    { type: 'button', className: 'share-sheet__action' },
    icon,
    element('span', { className: 'share-sheet__label' }, label),
    note,
  );
  return { button, note };
}
