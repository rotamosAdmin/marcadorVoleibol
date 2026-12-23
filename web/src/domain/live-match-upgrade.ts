import { defaultLiveRules, newCloudLink, type LiveMatch } from './live-match';

/**
 * Un partido en directo tal como pudo guardarlo una versión anterior: los guardados antes del envío
 * a la nube no tienen credenciales, y los anteriores a los ajustes del partido no tienen reglas, ni
 * lo que se puede rehacer, ni el intercambio.
 */
export type StoredLiveMatch = Omit<LiveMatch, 'cloud' | 'rules' | 'redo' | 'swapped'> &
  Partial<Pick<LiveMatch, 'cloud' | 'rules' | 'redo' | 'swapped'>>;

/** Completa lo que falte con los valores de antes; lo demás queda igual (D2). */
export function upgradeStoredMatch({ cloud, rules, redo, swapped, ...match }: StoredLiveMatch): LiveMatch {
  return {
    ...match,
    cloud: cloud ?? newCloudLink(),
    rules: rules ?? defaultLiveRules(match.bestOf),
    redo: redo ?? [],
    swapped: swapped ?? false,
  };
}
