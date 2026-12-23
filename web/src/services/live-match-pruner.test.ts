import { describe, expect, it } from 'vitest';
import { createLiveMatch, withReadCode, type LiveMatch } from '../domain/live-match';
import type { LiveMatchRepository } from '../storage/live-match-repository';
import type { CheckResult } from './live-cloud-client';
import { availableMatches, CHECKS_AT_ONCE } from './live-match-pruner';

let codes = 0;
const match = (coded = true): LiveMatch => {
  const created = createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
  });
  return coded ? withReadCode(created, `C${String(++codes).padStart(5, '0')}`) : created;
};

/** Repositorio en memoria. */
function repository(matches: LiveMatch[]): LiveMatchRepository & { readonly ids: () => string[] } {
  const stored = new Map(matches.map((item) => [item.id, item]));
  return {
    list: async () => [...stored.values()],
    get: async (id) => stored.get(id),
    save: async (item) => void stored.set(item.id, item),
    delete: async (id) => void stored.delete(id),
    ids: () => [...stored.keys()],
  };
}

/** La nube: responde por id, y cuenta cuántas comprobaciones hay a la vez. */
function cloud(answer: (id: string) => CheckResult['kind']) {
  const state = { calls: [] as { id: string; key: string }[], busy: 0, maxBusy: 0 };
  return {
    state,
    checkMatch: async (id: string, key: string) => {
      state.calls.push({ id, key });
      state.busy++;
      state.maxBusy = Math.max(state.maxBusy, state.busy);
      await new Promise((resolve) => setTimeout(resolve, 1));
      state.busy--;
      return { kind: answer(id) } as CheckResult;
    },
  };
}

describe('partidos anteriores', () => {
  it('quita del dispositivo los que la nube ya no tiene, comprobándolos con su enlace de edición', async () => {
    const kept = match();
    const gone = match();
    const live = repository([kept, gone]);
    const remote = cloud((id) => (id === gone.id ? 'gone' : 'exists'));
    const result = await availableMatches(live, remote);
    expect(result.map((item) => item.id)).toEqual([kept.id]);
    expect(live.ids()).toEqual([kept.id]);
    expect(remote.state.calls).toContainEqual({ id: kept.id, key: kept.cloud.editKey });
  });

  it('doce partidos caducados se quitan de 4 en 4', async () => {
    const live = repository(Array.from({ length: 12 }, () => match()));
    const remote = cloud(() => 'gone');
    expect(await availableMatches(live, remote)).toEqual([]);
    expect(live.ids()).toEqual([]);
    expect(remote.state.calls).toHaveLength(12);
    expect(remote.state.maxBusy).toBe(CHECKS_AT_ONCE);
    expect(CHECKS_AT_ONCE).toBe(4);
  });

  it('sin conexión o sin respuesta de la nube no quita ninguno', async () => {
    const live = repository(Array.from({ length: 6 }, () => match()));
    const result = await availableMatches(live, cloud(() => 'unknown'));
    expect(result).toHaveLength(6);
    expect(live.ids()).toHaveLength(6);
  });

  it('da los que aún no tienen código, sin preguntar a la nube', async () => {
    const pending = match(false);
    const remote = cloud(() => 'gone');
    const result = await availableMatches(repository([pending]), remote);
    expect(result.map((item) => item.id)).toEqual([pending.id]);
    expect(remote.state.calls).toEqual([]);
  });
});
