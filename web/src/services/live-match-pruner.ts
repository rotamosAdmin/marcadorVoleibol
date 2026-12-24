import { isGone, markGone, type LiveMatch } from '../domain/live-match';
import type { LiveMatchRepository } from '../storage/repositories';
import type { LiveCloudClient } from './live-cloud-client';

/** Comprobaciones a la vez: pocas, para no gastar de golpe el límite de envíos de la red. */
export const CHECKS_AT_ONCE = 4;

/** Los partidos del dispositivo: los que siguen en la nube y los del «Histórico». */
export interface SavedMatches {
  readonly active: LiveMatch[];
  /** Los que la nube ya no tiene, del cambio más reciente al más antiguo (D2). */
  readonly history: LiveMatch[];
}

/**
 * Separa los partidos guardados en el dispositivo entre los que siguen en la nube y los que no. Se
 * comprueban con su enlace de edición, no con su código (D6 de `ordenar-api-en-directo`): así no
 * cuentan como intentos de probar códigos ni bloquean las lecturas. Los que la nube ya no tiene
 * (caducados o borrados) se marcan y se guardan, no se borran: pasan al «Histórico» y no se vuelve a
 * preguntar por ellos (D1 de `historico-en-el-movil`). Sin conexión, o si la nube no responde, no
 * cambia nada; los que aún no tienen código se crean al abrirlos y también son activos.
 */
export async function availableMatches(
  live: LiveMatchRepository,
  cloud: Pick<LiveCloudClient, 'checkMatch'>,
  now = () => new Date(),
): Promise<SavedMatches> {
  const matches = await live.list();
  const marked = new Map<string, LiveMatch>();
  const pending = matches.filter((match) => match.cloud.code !== null && !isGone(match));
  for (let start = 0; start < pending.length; start += CHECKS_AT_ONCE) {
    await Promise.all(
      pending.slice(start, start + CHECKS_AT_ONCE).map(async (match) => {
        if ((await cloud.checkMatch(match.id, match.cloud.editKey)).kind !== 'gone') return;
        const gone = markGone(match, now());
        marked.set(match.id, gone);
        try {
          await live.save(gone);
        } catch (error) {
          console.error('No se ha podido marcar un partido que ya no está en la nube', error);
        }
      }),
    );
  }
  return splitMatches(matches.map((match) => marked.get(match.id) ?? match));
}

/** Separa los activos de los del «Histórico», cada grupo del cambio más reciente al más antiguo. */
export function splitMatches(matches: readonly LiveMatch[]): SavedMatches {
  const sorted = [...matches].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { active: sorted.filter((match) => !isGone(match)), history: sorted.filter(isGone) };
}
