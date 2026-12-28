// Contrato de `RateLimits` (D4 de `ordenar-api-en-directo`): lo que la API espera de los límites, igual
// en memoria que en Upstash. `rate-limits.test.ts` lo ejecuta contra `MemoryLimits` y `upstashLimits`.
// Las ventanas son de un segundo para poder esperar de verdad contra Redis.
import { beforeEach, describe, expect, it } from 'vitest';
import { EVERYONE, LIMITS, type Limits, type RateLimits } from './rate-limits';

export const WINDOW_MS = 1_000;

/** `miss`, `read` y las de los clubes con ventanas cortas; las demás reglas no se prueban aquí. */
export const CONTRACT_LIMITS: Limits = {
  ...LIMITS,
  miss: { requests: 3, windowMs: WINDOW_MS },
  read: { requests: 5, windowMs: WINDOW_MS },
  partner: { requests: 3, windowMs: WINDOW_MS },
  createAll: { requests: 2, windowMs: WINDOW_MS },
  partnerCreateAll: { requests: 1, windowMs: WINDOW_MS },
};

export interface LimitsSetup {
  /** Límites nuevos, con `CONTRACT_LIMITS`. */
  readonly limits: RateLimits;
  /** La hora de los límites: el reloj de las pruebas o `Date.now()`. */
  now(): number;
  /** Deja pasar el tiempo: el reloj de las pruebas o una espera de verdad. */
  wait(ms: number): Promise<void>;
}

export function rateLimitsContract(name: string, setup: () => LimitsSetup, timeoutMs = 5_000): void {
  describe(`RateLimits: ${name}`, { timeout: timeoutMs }, () => {
    let limits: RateLimits;
    let now: LimitsSetup['now'];
    let wait: LimitsSetup['wait'];
    let origin: string;

    /** Al principio de una ventana: Upstash la divide en tramos fijos y así no se cruza uno sin querer. */
    const startOfWindow = () => wait(WINDOW_MS - (now() % WINDOW_MS) + 20);
    const hits = (count: number, rule: 'miss' | 'read' = 'miss', from = origin) =>
      Promise.all(Array.from({ length: count }, () => limits.hit(rule, from)));
    const sequentialHits = async (count: number) => {
      const results: boolean[] = [];
      for (let i = 0; i < count; i++) results.push(await limits.hit('miss', origin));
      return results;
    };

    beforeEach(() => {
      ({ limits, now, wait } = setup());
      origin = `test-${crypto.randomUUID()}`;
    });

    it('deja pasar hasta el límite y rechaza el siguiente', async () => {
      await startOfWindow();
      expect(await sequentialHits(3)).toEqual([true, true, true]);
      expect(await limits.hit('miss', origin)).toBe(false);
    });

    it('sin rechazos no hay bloqueo', async () => {
      await startOfWindow();
      await hits(2);
      expect(limits.blocked('miss', origin)).toBe(false);
    });

    it('tras un rechazo, `blocked` hasta que pasa la ventana, y luego vuelve a dejar pasar', async () => {
      await startOfWindow();
      await sequentialHits(3);
      expect(limits.blocked('miss', origin)).toBe(false);
      expect(await limits.hit('miss', origin)).toBe(false);
      expect(limits.blocked('miss', origin)).toBe(true);
      await wait(WINDOW_MS / 2);
      expect(limits.blocked('miss', origin)).toBe(true);
      expect(await limits.hit('miss', origin)).toBe(false);
      // Upstash pondera la ventana anterior: hasta pasadas dos no queda nada de lo usado.
      await wait(2 * WINDOW_MS);
      expect(limits.blocked('miss', origin)).toBe(false);
      expect(await limits.hit('miss', origin)).toBe(true);
    });

    it('la ventana se desliza: lo usado justo antes de cambiar de tramo sigue contando', async () => {
      await startOfWindow();
      await wait(0.8 * WINDOW_MS);
      await sequentialHits(3);
      await wait(0.3 * WINDOW_MS);
      // Una ventana fija dejaría pasar las tres.
      expect(await sequentialHits(3)).toContain(false);
    });

    it('cuenta las peticiones de cada club por separado', async () => {
      await startOfWindow();
      const [marea, norte] = [`cv-marea-${origin}`, `cv-norte-${origin}`];
      for (let i = 0; i < 3; i++) expect(await limits.hit('partner', marea)).toBe(true);
      expect(await limits.hit('partner', marea)).toBe(false);
      expect(await limits.hit('partner', norte)).toBe(true);
    });

    it('los topes diarios del público y de los clubes no se afectan', async () => {
      await startOfWindow();
      expect(await limits.hit('partnerCreateAll', EVERYONE)).toBe(true);
      expect(await limits.hit('partnerCreateAll', EVERYONE)).toBe(false);
      expect(await limits.hit('createAll', EVERYONE)).toBe(true);
      expect(await limits.hit('createAll', EVERYONE)).toBe(true);
      expect(await limits.hit('createAll', EVERYONE)).toBe(false);
    });

    it('cuenta cada origen y cada regla por separado', async () => {
      await startOfWindow();
      await sequentialHits(3);
      expect(await limits.hit('miss', origin)).toBe(false);
      expect(limits.blocked('miss', origin)).toBe(true);
      const other = `${origin}-otro`;
      expect(await limits.hit('miss', other)).toBe(true);
      expect(limits.blocked('miss', other)).toBe(false);
      expect(await hits(5, 'read')).toEqual([true, true, true, true, true]);
      expect(limits.blocked('read', origin)).toBe(false);
    });
  });
}
