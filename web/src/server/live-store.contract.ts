// Contrato de `LiveStore` (D4 de `ordenar-api-en-directo`): lo que la API espera del almacén, igual en
// memoria que en Redis. `live-store.test.ts` lo ejecuta contra `MemoryStore` y contra `redisStore`.
import { beforeEach, describe, expect, it } from 'vitest';
import type { LiveStore } from './live-store';

export interface StoreSetup {
  readonly store: LiveStore;
  /** Deja pasar el tiempo: el reloj de las pruebas o una espera de verdad. */
  wait(ms: number): Promise<void>;
}

export function liveStoreContract(name: string, setup: () => StoreSetup, timeoutMs = 5_000): void {
  describe(`LiveStore: ${name}`, { timeout: timeoutMs }, () => {
    let store: LiveStore;
    let wait: StoreSetup['wait'];
    /** Claves distintas en cada prueba, para que no se mezclen en una base de datos compartida. */
    let key: (name: string) => string;

    beforeEach(() => {
      ({ store, wait } = setup());
      const run = crypto.randomUUID();
      key = (name) => `test:${run}:${name}`;
    });

    it('una clave que no existe da null', async () => {
      expect(await store.get(key('nada'))).toBeNull();
    });

    it('guarda los valores tal cual, sin convertirlos', async () => {
      const values = ['123', 'true', 'null', '{"a":1}', '"texto"', 'ñ y 🏐'];
      const writes = Object.fromEntries(values.map((value, i) => [key(`v${i}`), value]));
      expect(await store.commit({ conditions: [], writes, ttlSeconds: 60 })).toBe(true);
      for (const [i, value] of values.entries()) expect(await store.get(key(`v${i}`))).toBe(value);
    });

    describe('condiciones', () => {
      it('`expected: null` se cumple si la clave no existe', async () => {
        const ok = await store.commit({
          conditions: [{ key: key('a'), expected: null }],
          writes: { [key('a')]: 'uno' },
          ttlSeconds: 60,
        });
        expect(ok).toBe(true);
        expect(await store.get(key('a'))).toBe('uno');
      });

      it('`expected: null` no se cumple si la clave existe, y no cambia nada', async () => {
        await store.commit({ conditions: [], writes: { [key('a')]: 'uno' }, ttlSeconds: 60 });
        const ok = await store.commit({
          conditions: [{ key: key('a'), expected: null }],
          writes: { [key('a')]: 'dos' },
          ttlSeconds: 60,
        });
        expect(ok).toBe(false);
        expect(await store.get(key('a'))).toBe('uno');
      });

      it('se cumple con el valor esperado y no con otro', async () => {
        await store.commit({ conditions: [], writes: { [key('a')]: 'uno' }, ttlSeconds: 60 });
        const otro = await store.commit({
          conditions: [{ key: key('a'), expected: 'otro' }],
          writes: { [key('a')]: 'dos' },
          ttlSeconds: 60,
        });
        expect(otro).toBe(false);
        expect(await store.get(key('a'))).toBe('uno');
        const igual = await store.commit({
          conditions: [{ key: key('a'), expected: 'uno' }],
          writes: { [key('a')]: 'dos' },
          ttlSeconds: 60,
        });
        expect(igual).toBe(true);
        expect(await store.get(key('a'))).toBe('dos');
      });

      it('todo o nada: si falla una condición no se escribe, renueva ni borra nada', async () => {
        await store.commit({
          conditions: [],
          writes: { [key('a')]: 'uno', [key('b')]: 'dos', [key('c')]: 'tres' },
          ttlSeconds: 1,
        });
        const ok = await store.commit({
          conditions: [
            { key: key('a'), expected: 'uno' },
            { key: key('b'), expected: 'otro' },
          ],
          writes: { [key('a')]: 'cambiado', [key('nueva')]: 'x' },
          renew: [key('c')],
          deletes: [key('b')],
          ttlSeconds: 60,
        });
        expect(ok).toBe(false);
        expect(await store.get(key('a'))).toBe('uno');
        expect(await store.get(key('b'))).toBe('dos');
        expect(await store.get(key('nueva'))).toBeNull();
        await wait(1_500);
        // `c` no se ha renovado: caduca con su segundo.
        expect(await store.get(key('c'))).toBeNull();
      });
    });

    describe('escrituras y borrados', () => {
      it('escribe varias claves y borra otras de una vez', async () => {
        await store.commit({ conditions: [], writes: { [key('vieja')]: 'v' }, ttlSeconds: 60 });
        const ok = await store.commit({
          conditions: [{ key: key('vieja'), expected: 'v' }],
          writes: { [key('a')]: 'uno', [key('b')]: 'dos' },
          deletes: [key('vieja')],
          ttlSeconds: 60,
        });
        expect(ok).toBe(true);
        expect(await store.get(key('a'))).toBe('uno');
        expect(await store.get(key('b'))).toBe('dos');
        expect(await store.get(key('vieja'))).toBeNull();
      });

      it('borrar una clave que no existe no impide el resto', async () => {
        const ok = await store.commit({
          conditions: [],
          writes: { [key('a')]: 'uno' },
          deletes: [key('nada')],
          ttlSeconds: 60,
        });
        expect(ok).toBe(true);
        expect(await store.get(key('a'))).toBe('uno');
      });
    });

    describe('caducidad y renovación', () => {
      it('una clave caduca a los `ttlSeconds` y entonces cuenta como inexistente', async () => {
        await store.commit({ conditions: [], writes: { [key('a')]: 'uno' }, ttlSeconds: 1 });
        expect(await store.get(key('a'))).toBe('uno');
        await wait(1_500);
        expect(await store.get(key('a'))).toBeNull();
        const ok = await store.commit({
          conditions: [{ key: key('a'), expected: null }],
          writes: { [key('a')]: 'dos' },
          ttlSeconds: 60,
        });
        expect(ok).toBe(true);
      });

      it('reescribir una clave le da la caducidad nueva', async () => {
        await store.commit({ conditions: [], writes: { [key('a')]: 'uno' }, ttlSeconds: 1 });
        await store.commit({ conditions: [], writes: { [key('a')]: 'dos' }, ttlSeconds: 60 });
        await wait(1_500);
        expect(await store.get(key('a'))).toBe('dos');
      });

      it('renovar conserva el valor y alarga la caducidad', async () => {
        await store.commit({ conditions: [], writes: { [key('a')]: 'uno' }, ttlSeconds: 1 });
        expect(await store.commit({ conditions: [], writes: {}, renew: [key('a')], ttlSeconds: 60 })).toBe(true);
        await wait(1_500);
        expect(await store.get(key('a'))).toBe('uno');
      });

      it('renovar no crea una clave que no existe ni recupera una caducada', async () => {
        await store.commit({ conditions: [], writes: { [key('caducada')]: 'uno' }, ttlSeconds: 1 });
        await wait(1_500);
        await store.commit({
          conditions: [],
          writes: {},
          renew: [key('nada'), key('caducada')],
          ttlSeconds: 60,
        });
        expect(await store.get(key('nada'))).toBeNull();
        expect(await store.get(key('caducada'))).toBeNull();
      });
    });
  });
}
