import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addTimeout,
  createLiveMatch,
  markSent,
  scorePoint,
  undoLast,
  unsentChanges,
  viewLiveMatch,
} from '../domain/live-match';
import { LiveMatchKeeper } from './live-match-keeper';
import { MemoryLiveMatchRepository } from './memory-repositories.testing';

/** El almacenamiento del móvil: el mismo en toda la prueba, como al recargar la página. */
let repository: MemoryLiveMatchRepository;

beforeEach(() => {
  repository = new MemoryLiveMatchRepository();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const create = () =>
  createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'B',
  });

async function started() {
  const match = create();
  await repository.save(match);
  return new LiveMatchKeeper(repository, match);
}

describe('guardar en el móvil', () => {
  it('tras recargar se conservan los eventos, la revisión y lo pendiente de enviar', async () => {
    const keeper = await started();
    keeper.apply((match) => markSent(match, match));
    for (const team of ['A', 'A', 'B'] as const) keeper.apply((match) => scorePoint(match, team));
    keeper.apply((match) => addTimeout(match, 'B'));
    await keeper.saved;

    // Una copia nueva, como al recargar la página.
    const reloaded = await repository.get(keeper.match.id);
    expect(reloaded).toEqual(keeper.match);
    expect(reloaded!.revision).toBe(5);
    expect(unsentChanges(reloaded!)).toBe(4);
    expect(viewLiveMatch(reloaded!).state.set!.score).toEqual({ A: 2, B: 1 });
  });

  it('cada evento vale al instante, sin esperar al guardado', async () => {
    const keeper = await started();
    const match = keeper.apply((current) => scorePoint(current, 'A'));
    expect(keeper.match).toBe(match);
    expect(viewLiveMatch(match).state.set!.score).toEqual({ A: 1, B: 0 });
    await keeper.saved;
  });

  it('guarda la última versión aunque se registre rápido', async () => {
    const keeper = await started();
    const save = vi.spyOn(repository, 'save');
    for (let i = 0; i < 10; i++) keeper.apply((match) => scorePoint(match, 'A'));
    keeper.apply(undoLast);
    await keeper.saved;
    expect(save).toHaveBeenCalled();
    expect((await repository.get(keeper.match.id))?.revision).toBe(keeper.match.revision);
  });

  it('un cambio sin efecto no guarda', async () => {
    const keeper = await started();
    const save = vi.spyOn(repository, 'save');
    keeper.apply(undoLast);
    await keeper.saved;
    expect(save).not.toHaveBeenCalled();
  });

  it('si falla un guardado lo indica y lo recupera con el siguiente cambio', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const keeper = await started();
    vi.spyOn(repository, 'save').mockRejectedValueOnce(new Error('Sin espacio'));
    keeper.apply((match) => scorePoint(match, 'A'));
    await keeper.saved;
    expect(keeper.saveFailed).toBe(true);

    keeper.apply((match) => scorePoint(match, 'B'));
    await keeper.saved;
    expect(keeper.saveFailed).toBe(false);
    expect(await repository.get(keeper.match.id)).toEqual(keeper.match);
  });
});
