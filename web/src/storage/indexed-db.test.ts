import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inTransaction, openDatabase } from './indexed-db';

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const createStore = (database: IDBDatabase) => {
  database.createObjectStore('items', { keyPath: 'id' });
};

/** Una petición de apertura que falla sin error, como hacen algunos navegadores. */
function failingOpen() {
  const request = {} as { onerror?: () => void; error: null };
  request.error = null;
  queueMicrotask(() => request.onerror?.());
  return request;
}

describe('apertura', () => {
  it('reutiliza la base de datos abierta', async () => {
    const open = openDatabase('una', 1, createStore);
    expect(await open()).toBe(await open());
  });

  it('un fallo con el error nulo rechaza con un Error, y la siguiente vez lo vuelve a intentar', async () => {
    const real = indexedDB;
    const opening = vi.spyOn(real, 'open').mockImplementationOnce(failingOpen as never);
    const open = openDatabase('falla', 1, createStore);

    const failure = await open().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('falla');

    opening.mockRestore();
    await expect(open()).resolves.toBeDefined();
  });

  it('si otra pestaña necesita actualizarla, la cierra y la vuelve a abrir', async () => {
    const open = openDatabase('compartida', 1, createStore);
    const first = await open();
    await new Promise<void>((resolve) => {
      const upgrade = indexedDB.open('compartida', 2);
      upgrade.onsuccess = () => {
        upgrade.result.close();
        resolve();
      };
    });
    const second = openDatabase('compartida', 2, () => {});
    expect(await second()).not.toBe(first);
    expect(await open().catch((error: unknown) => error)).toBeInstanceOf(Error);
  });
});

describe('transacciones', () => {
  it('devuelve el resultado de una petición o de varias', async () => {
    const database = openDatabase('datos', 1, createStore)();
    await inTransaction(database, 'items', 'readwrite', (store) => [
      store.put({ id: 'a' }),
      store.put({ id: 'b' }),
    ]);
    expect(await inTransaction(database, 'items', 'readonly', (store) => store.count())).toBe(2);
  });

  it('una transacción cancelada sin error rechaza con un Error', async () => {
    const database = openDatabase('cancelada', 1, createStore)();
    const result = inTransaction(database, 'items', 'readwrite', (store) => {
      const request = store.put({ id: 'a' });
      store.transaction.abort();
      return request;
    });
    await expect(result).rejects.toThrow(Error);
    await expect(result).rejects.toThrow('cancelado');
  });
});
