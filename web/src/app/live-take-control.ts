import { element } from '../util/element';
import { fromCloudRecord, type LiveMatch } from '../domain/live-match';
import type { LiveCloudClient } from '../services/live-cloud-client';
import type { LiveMatchRepository } from '../storage/repositories';
import { HOME_HASH, liveHash } from '../routes/routes';

/** Un enlace de edición que la nube no reconoce. */
export const INVALID_LINK =
  'Este enlace no sirve: no es correcto o el partido ya no está disponible (se borran 30 días después del último cambio o al eliminarlos).';
/** El control es de este dispositivo, pero el partido no se ha podido guardar en él. */
export const TAKEN_NOT_SAVED =
  'Tienes el control, pero no se ha podido guardar el partido en este dispositivo. Revisa que el navegador permita guardar datos e inténtalo de nuevo.';
export const NOT_CONNECTED = 'No se ha podido conectar. Comprueba la conexión e inténtalo de nuevo.';

export interface TakeControlOptions {
  readonly matchId: string;
  readonly editKey: string;
  /** El partido si ya estaba en este dispositivo (por ejemplo, porque perdió el control). */
  readonly local: LiveMatch | null;
  /** Por qué se ofrece, si no se ha llegado aquí al abrir el enlace. */
  readonly reason?: string;
  readonly cloud: LiveCloudClient;
  readonly deviceId: string;
  readonly live: LiveMatchRepository;
  readonly signal: AbortSignal;
  /** Se llama con el partido de la nube y el aviso de la última modificación. */
  readonly onTaken: (match: LiveMatch, notice: string) => void;
}

/**
 * El relevo (L4): quien abre el enlace de edición confirma que pasa a anotar. Se sigue desde lo que
 * tiene la nube, y el dispositivo que anotaba pasa a solo lectura.
 */
export function createTakeControl({
  matchId,
  editKey,
  local,
  reason,
  cloud,
  deviceId,
  live,
  signal,
  onTaken,
}: TakeControlOptions): HTMLElement {
  const take = element('button', { type: 'button', className: 'button button--filled' }, 'Tomar el control');
  const problem = element('p', { className: 'error', role: 'alert' });
  const title = local ? `${local.teams.A.name} – ${local.teams.B.name}` : 'Partido en directo';

  take.addEventListener('click', async () => {
    take.disabled = true;
    problem.textContent = 'Conectando…';
    const result = await cloud.takeControl(matchId, editKey, deviceId);
    if (signal.aborted) return;
    switch (result.kind) {
      case 'taken': {
        const match = fromCloudRecord(matchId, editKey, result.record);
        try {
          await live.save(match);
        } catch (error) {
          console.error('No se ha podido guardar el partido en el dispositivo', error);
          problem.textContent = TAKEN_NOT_SAVED;
          take.disabled = false;
          return;
        }
        if (signal.aborted) return;
        // Sin el secreto en la barra de direcciones: ya está guardado en el dispositivo.
        history.replaceState(null, '', liveHash(matchId));
        onTaken(match, lastChange(match.updatedAt));
        return;
      }
      case 'rejected':
        problem.textContent = INVALID_LINK;
        return;
      case 'failed':
        problem.textContent = NOT_CONNECTED;
        take.disabled = false;
        return;
    }
  });

  return element(
    'div',
    { className: 'live-message live-take' },
    element('h2', {}, title),
    ...(reason ? [element('p', { role: 'alert' }, reason)] : []),
    element(
      'p',
      {},
      local?.cloud.lost
        ? 'Este dispositivo dejó de anotar este partido. Si tomas el control, seguirás desde lo que tiene la nube.'
        : 'Vas a anotar este partido desde aquí, a partir de lo que tiene la nube.',
    ),
    element(
      'p',
      {},
      'El dispositivo que lo anota ahora dejará de poder hacerlo, y lo que no haya llegado a enviar se descartará.',
    ),
    element(
      'div',
      { className: 'live-take__actions' },
      take,
      element('a', { className: 'button button--tinted', href: HOME_HASH }, 'Cancelar'),
    ),
    problem,
  );
}

/** Para que quien toma el relevo vea si falta algo por llegar. */
function lastChange(updatedAt: string, now = Date.now()): string {
  const time = new Date(updatedAt);
  const clock = time.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const minutes = Math.floor((now - time.getTime()) / 60_000);
  const ago = minutes < 1 ? 'hace menos de un minuto' : minutes === 1 ? 'hace 1 minuto' : `hace ${minutes} minutos`;
  return `Anotas desde aquí. Último cambio en la nube: ${clock} (${ago}). Comprueba que no falta nada.`;
}
