import { describe, expect, it } from 'vitest';
import { createLiveMatch, markGone, withReadCode, type LiveMatch } from '../domain/live-match';
import type { LiveMatchRepository } from '../storage/repositories';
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
  it('pasa al histórico, sin borrarlos, los que la nube ya no tiene, comprobándolos con su enlace de edición', async () => {
    const kept = match();
    const gone = match();
    const live = repository([kept, gone]);
    const remote = cloud((id) => (id === gone.id ? 'gone' : 'exists'));
    const result = await availableMatches(live, remote, () => new Date('2026-12-24T10:00:00.000Z'));
    expect(result.active.map((item) => item.id)).toEqual([kept.id]);
    expect(result.history.map((item) => item.id)).toEqual([gone.id]);
    expect(live.ids()).toEqual([kept.id, gone.id]);
    expect((await live.get(gone.id))!.cloud.gone).toBe('2026-12-24T10:00:00.000Z');
    expect((await live.get(kept.id))!.cloud.gone).toBeUndefined();
    expect(remote.state.calls).toContainEqual({ id: kept.id, key: kept.cloud.editKey });
  });

  it('doce partidos caducados pasan al histórico de 4 en 4', async () => {
    const live = repository(Array.from({ length: 12 }, () => match()));
    const remote = cloud(() => 'gone');
    const result = await availableMatches(live, remote);
    expect(result.active).toEqual([]);
    expect(result.history).toHaveLength(12);
    expect(live.ids()).toHaveLength(12);
    expect(remote.state.calls).toHaveLength(12);
    expect(remote.state.maxBusy).toBe(CHECKS_AT_ONCE);
    expect(CHECKS_AT_ONCE).toBe(4);
  });

  it('sin conexión, con un 429 o sin respuesta de la nube no cambia ninguno', async () => {
    const stored = Array.from({ length: 6 }, () => match());
    const live = repository(stored);
    const result = await availableMatches(live, cloud(() => 'unknown'));
    expect(result.active).toHaveLength(6);
    expect(result.history).toEqual([]);
    expect(await live.list()).toEqual(stored);
  });

  it('no vuelve a preguntar por los que ya están en el histórico', async () => {
    const old = markGone(match(), new Date('2026-12-01T10:00:00.000Z'));
    const live = repository([old]);
    const remote = cloud(() => 'exists');
    const result = await availableMatches(live, remote);
    expect(result.history).toEqual([old]);
    expect(remote.state.calls).toEqual([]);
  });

  it('ordena el histórico del cambio más reciente al más antiguo', async () => {
    const older = { ...match(), updatedAt: '2026-11-01T10:00:00.000Z' };
    const newer = { ...match(), updatedAt: '2026-11-20T10:00:00.000Z' };
    const result = await availableMatches(repository([older, newer]), cloud(() => 'gone'));
    expect(result.history.map((item) => item.id)).toEqual([newer.id, older.id]);
  });

  it('da los que aún no tienen código, sin preguntar a la nube', async () => {
    const pending = match(false);
    const remote = cloud(() => 'gone');
    const result = await availableMatches(repository([pending]), remote);
    expect(result.active.map((item) => item.id)).toEqual([pending.id]);
    expect(remote.state.calls).toEqual([]);
  });
});
