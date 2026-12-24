import { describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage, type StorageManagerLike } from './persistent-storage';

function storage(persisted: boolean, persist = vi.fn(async () => true)): StorageManagerLike & { persist: typeof persist } {
  return { persisted: vi.fn(async () => persisted), persist };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('requestPersistentStorage', () => {
  it('lo pide una vez si aún no se conservan los datos', async () => {
    const manager = storage(false);
    requestPersistentStorage(manager);
    await settle();
    expect(manager.persist).toHaveBeenCalledTimes(1);
  });

  it('no lo pide si ya se conservan', async () => {
    const manager = storage(true);
    requestPersistentStorage(manager);
    await settle();
    expect(manager.persist).not.toHaveBeenCalled();
  });

  it('no falla si el navegador lo rechaza', async () => {
    const manager = storage(false, vi.fn(async () => false));
    expect(() => requestPersistentStorage(manager)).not.toThrow();
    await settle();
  });

  it('no falla si la petición da un error', async () => {
    const manager = storage(false, vi.fn(async () => Promise.reject(new Error('no'))));
    expect(() => requestPersistentStorage(manager)).not.toThrow();
    await settle();
  });

  it('no hace nada si el navegador no tiene la API', () => {
    expect(() => requestPersistentStorage(undefined)).not.toThrow();
    expect(() => requestPersistentStorage({} as StorageManagerLike)).not.toThrow();
  });
});
