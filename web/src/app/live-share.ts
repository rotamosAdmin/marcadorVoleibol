import { element } from '../util/element';
import type { LiveMatchKeeper } from '../services/live-match-keeper';
import type { LiveSync, SyncStatus } from '../services/live-sync';
import { followHash, liveHash } from '../routes/routes';

/**
 * Aviso de la pantalla de anotar: solo hay texto si no hay conexión. Que se envíe bien no se
 * anuncia, y perder el control o un enlace no válido tienen su propio mensaje.
 */
export function syncLabel(status: SyncStatus): string {
  return status === 'offline' ? 'Sin conexión' : '';
}

/** Dirección de la página con otro `#hash`. */
function pageLink(hash: string): string {
  return location.href.split('#')[0] + hash;
}

/**
 * Enlace y código del partido (`live-sharing`, «Partido sin cuentas»): el código para que lo
 * sigan las familias y el enlace de edición para el relevo. Si aún no hay código, se completa solo
 * en cuanto llega.
 */
export function createShareDialog(keeper: LiveMatchKeeper, sync: LiveSync): void {
  const content = element('div', { className: 'live-share-content' });
  const close = element('button', { value: 'close', autofocus: true, className: 'button button--tinted' }, 'Cerrar');
  const dialog = element(
    'dialog',
    { className: 'live-share-dialog' },
    element('form', { method: 'dialog' }, content, element('div', { className: 'actions' }, close)),
  );

  const render = () => {
    const { id, cloud } = keeper.match;
    const follow = cloud.code
      ? [
          element('p', { className: 'live-code' }, cloud.code),
          linkRow(pageLink(followHash(cloud.code)), 'Seguir el partido', () => followMessage(keeper)),
        ]
      : [element('p', { className: 'muted' }, 'El código aparecerá en cuanto haya conexión.')];
    content.replaceChildren(
      element('h2', {}, 'Compartir el partido'),
      element('h3', {}, 'Para seguirlo'),
      ...follow,
      element('h3', {}, 'Para tomar el relevo'),
      element('p', {}, 'Pásalo solo a quien vaya a relevarte: al abrirlo, anotará en lugar de este dispositivo.'),
      linkRow(pageLink(liveHash(id, cloud.editKey)), 'Anotar el partido'),
    );
  };

  const stop = sync.onChange(render);
  dialog.addEventListener('close', () => {
    stop();
    dialog.remove();
  });
  render();
  document.body.append(dialog);
  dialog.showModal();
}

/**
 * Texto con el que se comparte el enlace para seguir: dice de qué partido es y lleva el enlace una
 * sola vez, dentro del texto (con `url` aparte, WhatsApp lo repite).
 */
function followMessage(keeper: LiveMatchKeeper): string {
  const { teams, cloud } = keeper.match;
  return `Sigue el partido ${teams.A.name} – ${teams.B.name}: ${pageLink(followHash(cloud.code ?? ''))}`;
}

/** El enlace, para copiarlo o compartirlo con las aplicaciones del móvil. */
function linkRow(url: string, title: string, message?: () => string): HTMLElement {
  const input = element('input', { readOnly: true, value: url, ariaLabel: title });
  input.addEventListener('focus', () => input.select());
  const copy = element('button', { type: 'button', className: 'button button--tinted' }, 'Copiar');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = 'Copiado';
    } catch {
      // Sin permiso para el portapapeles: queda seleccionado para copiarlo a mano.
      input.focus();
      input.select();
    }
  });
  const buttons: HTMLElement[] = [copy];
  if (typeof navigator.share === 'function') {
    const share = element('button', { type: 'button', className: 'button button--tinted' }, 'Compartir');
    share.addEventListener('click', () => {
      navigator.share(message ? { text: message() } : { title, url }).catch(() => undefined);
    });
    buttons.push(share);
  }
  return element('div', { className: 'live-link' }, input, ...buttons);
}
