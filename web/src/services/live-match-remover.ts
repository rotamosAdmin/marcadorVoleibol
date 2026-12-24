// «Eliminar» en «Partidos anteriores» (D7): borra el partido de la nube y luego del dispositivo. Sin
// conexión no borra nada; si este dispositivo ya no lo anota, solo lo borra de aquí. Uno del
// «Histórico» ya no está en la nube: se borra solo de aquí, sin red (D4 de `historico-en-el-movil`).
import { isGone, type LiveMatch } from '../domain/live-match';
import { matchTitle } from '../domain/match-share';
import type { LiveMatchRepository } from '../storage/repositories';
import type { LiveCloudClient } from './live-cloud-client';

export type RemoveOutcome =
  | { readonly kind: 'removed' }
  | { readonly kind: 'cancelled' }
  /** No se ha borrado nada; el texto dice por qué. */
  | { readonly kind: 'failed'; readonly message: string };

export interface RemoveOptions {
  readonly live: Pick<LiveMatchRepository, 'delete'>;
  readonly cloud: Pick<LiveCloudClient, 'deleteMatch' | 'readSummary'>;
  readonly deviceId: string;
  /** Pregunta con el texto dado; `true` si se confirma. */
  readonly confirm: (message: string) => Promise<boolean>;
  readonly online?: () => boolean;
}

export async function removeLiveMatch(
  match: LiveMatch,
  { live, cloud, deviceId, confirm, online = () => navigator.onLine }: RemoveOptions,
): Promise<RemoveOutcome> {
  const title = matchTitle(match.teams);
  const offline = { kind: 'failed', message: `Hace falta conexión para eliminar «${title}».` } as const;
  const unavailable = { kind: 'failed', message: `No se ha podido eliminar «${title}». Inténtalo más tarde.` } as const;
  const onlyHere = `Lo anota otro dispositivo: «${title}» se borrará solo de este y seguirá viéndose con su enlace. ¿Eliminarlo?`;

  const removeHere = async (): Promise<RemoveOutcome> => {
    try {
      await live.delete(match.id);
      return { kind: 'removed' };
    } catch (error) {
      console.error('No se ha podido eliminar el partido', error);
      return { kind: 'failed', message: `No se ha podido eliminar «${title}».` };
    }
  };

  if (isGone(match)) {
    const question = `¿Eliminar «${title}» de este dispositivo? Ya no está en la nube.`;
    return (await confirm(question)) ? removeHere() : { kind: 'cancelled' };
  }
  if (match.cloud.lost) return (await confirm(onlyHere)) ? removeHere() : { kind: 'cancelled' };
  if (!online()) return offline;
  if (!(await confirm(`¿Eliminar «${title}»? Dejará de verse con su enlace y se borrará de este dispositivo.`))) {
    return { kind: 'cancelled' };
  }

  const result = await cloud.deleteMatch(match.id, match.cloud.editKey, deviceId);
  if (result.kind === 'offline') return offline;
  if (result.kind === 'unavailable') return unavailable;
  if (result.kind === 'deleted' || match.cloud.code === null) return removeHere();
  // Rechazado: o ya no está en la nube, o ha tomado el control otro dispositivo sin que se sepa aquí.
  const summary = await cloud.readSummary(match.cloud.code);
  if (summary.kind === 'missing') return removeHere();
  if (summary.kind === 'offline') return offline;
  if (summary.kind === 'unavailable') return unavailable;
  return (await confirm(onlyHere)) ? removeHere() : { kind: 'cancelled' };
}
