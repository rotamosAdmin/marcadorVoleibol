import type { LiveMatch } from '../domain/live-match';
import type { LiveMatchRepository } from '../storage/live-match-repository';
import type { LiveCloudClient } from './live-cloud-client';

/** Comprobaciones a la vez: pocas, para no gastar de golpe el límite de envíos de la red. */
export const CHECKS_AT_ONCE = 4;

/**
 * Los partidos guardados en el dispositivo que siguen existiendo en la nube. Se comprueban con su
 * enlace de edición, no con su código (D6): así no cuentan como intentos de probar códigos ni
 * bloquean las lecturas. Los que la nube ya no tiene (caducados o borrados) no se pueden seguir ni
 * anotar: se eliminan del dispositivo para que no aparezcan en la lista. Sin conexión, o si la nube
 * no responde, se dan todos; los que aún no tienen código se crean al abrirlos y también se dan.
 */
export async function availableMatches(
  live: LiveMatchRepository,
  cloud: Pick<LiveCloudClient, 'checkMatch'>,
): Promise<LiveMatch[]> {
  const matches = await live.list();
  const gone = new Set<string>();
  const pending = matches.filter(({ cloud: { code } }) => code !== null);
  for (let start = 0; start < pending.length; start += CHECKS_AT_ONCE) {
    await Promise.all(
      pending.slice(start, start + CHECKS_AT_ONCE).map(async ({ id, cloud: { editKey } }) => {
        if ((await cloud.checkMatch(id, editKey)).kind !== 'gone') return;
        gone.add(id);
        try {
          await live.delete(id);
        } catch (error) {
          console.error('No se ha podido eliminar un partido que ya no está en la nube', error);
        }
      }),
    );
  }
  return matches.filter(({ id }) => !gone.has(id));
}
