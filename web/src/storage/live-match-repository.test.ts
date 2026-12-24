import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiveMatch, isGone, markGone, scorePoint, viewLiveMatch, withReadCode, type LiveMatch } from '../domain/live-match';
import { IndexedDbLiveMatchRepository } from './live-match-repository';

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const match = (): LiveMatch =>
  scorePoint(
    createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    }),
    'B',
  );

/** Guarda el registro tal cual, como lo dejó una versión anterior. */
async function putRaw(name: string, value: object): Promise<void> {
  const repository = new IndexedDbLiveMatchRepository(name);
  await repository.list(); // crea la base de datos
  const request = indexedDB.open(name, 1);
  const database = await new Promise<IDBDatabase>((resolve) => {
    request.onsuccess = () => resolve(request.result);
  });
  await new Promise<void>((resolve) => {
    const transaction = database.transaction('matches', 'readwrite');
    transaction.objectStore('matches').put(value);
    transaction.oncomplete = () => resolve();
  });
  database.close();
}

describe('partidos guardados', () => {
  it('guarda y recupera reglas, lo que se puede rehacer y el intercambio', async () => {
    const repository = new IndexedDbLiveMatchRepository('nuevo');
    const saved = { ...match(), swapped: true };
    await repository.save(saved);
    expect(await repository.get(saved.id)).toEqual(saved);
  });

  it('un partido guardado sin reglas, rehacer ni intercambio se abre igual que antes', async () => {
    const current = match();
    const older: Record<string, unknown> = { ...current };
    delete older.rules;
    delete older.redo;
    delete older.swapped;
    await putRaw('antiguo', older);
    const opened = (await new IndexedDbLiveMatchRepository('antiguo').get(current.id))!;
    expect(opened).toEqual(current);
    expect(opened.rules).toEqual({
      bestOf: 3,
      sets: [
        { targetPoints: 25, minLead: 2, maxTimeouts: 2 },
        { targetPoints: 25, minLead: 2, maxTimeouts: 2 },
        { targetPoints: 15, minLead: 2, maxTimeouts: 2 },
      ],
    });
    expect(viewLiveMatch(opened).state.set!.score).toEqual({ A: 0, B: 1 });
    expect(viewLiveMatch(opened).canRedo).toBe(false);
  });

  it('lista los partidos del más reciente al más antiguo y los borra', async () => {
    const repository = new IndexedDbLiveMatchRepository('lista');
    const old: LiveMatch = { ...match(), updatedAt: '2026-12-01T10:00:00.000Z' };
    const recent: LiveMatch = { ...match(), updatedAt: '2026-12-09T10:00:00.000Z' };
    await repository.save(old);
    await repository.save(recent);
    expect((await repository.list()).map((match) => match.id)).toEqual([recent.id, old.id]);
    await repository.delete(old.id);
    expect(await repository.list()).toEqual([recent]);
  });
});

describe('partidos guardados antes del envío a la nube', () => {
  it('reciben un secreto de edición al leerlos', async () => {
    const old: { -readonly [K in keyof LiveMatch]?: LiveMatch[K] } = { ...match() };
    delete old.cloud;
    const repository = new IndexedDbLiveMatchRepository('sin-nube');
    await repository.save(old as LiveMatch);
    const opened = (await repository.get(old.id!))!;
    expect(opened.cloud).toMatchObject({ code: null, lost: null });
    expect(opened.cloud.editKey).toMatch(/^[\w-]{22}$/);
    expect((await repository.list())[0]!.cloud.code).toBeNull();
  });
});

describe('partidos del histórico', () => {
  it('un partido guardado sin la marca de caducado se lee igual, y la marca se conserva', async () => {
    const repository = new IndexedDbLiveMatchRepository('historico');
    const saved = withReadCode(match(), 'K7M4QX');
    await repository.save(saved);
    const opened = (await repository.get(saved.id))!;
    expect(opened).toEqual(saved);
    expect(isGone(opened)).toBe(false);
    const gone = markGone(opened, new Date('2026-12-24T10:00:00.000Z'));
    await repository.save(gone);
    expect((await repository.get(saved.id))!.cloud).toEqual({ ...saved.cloud, gone: '2026-12-24T10:00:00.000Z' });
    expect((await repository.get(saved.id))!.updatedAt).toBe(saved.updatedAt);
  });
});
