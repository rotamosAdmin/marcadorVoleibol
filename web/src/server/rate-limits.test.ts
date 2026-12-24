// `rate-limits.contract.ts` contra la memoria siempre y contra Upstash si están `TEST_KV_REST_API_URL`
// y `TEST_KV_REST_API_TOKEN` (en la CI, Redis con el emulador de Upstash; ver `docs/desarrollo.md`).
import { Redis } from '@upstash/redis';
import { describe } from 'vitest';
import { Clock, MemoryLimits } from './memory-store';
import { CONTRACT_LIMITS, rateLimitsContract } from './rate-limits.contract';
import { upstashLimits } from './upstash-limits';

const url = process.env.TEST_KV_REST_API_URL;
const token = process.env.TEST_KV_REST_API_TOKEN;

rateLimitsContract('memoria', () => {
  const clock = new Clock();
  return {
    limits: new MemoryLimits(clock, CONTRACT_LIMITS),
    now: () => clock.ms,
    wait: async (ms) => clock.advance(ms),
  };
});

describe.skipIf(!url || !token)('con Upstash', () => {
  rateLimitsContract(
    'Upstash',
    () => ({
      // Como en `vercel.ts`, con otro prefijo para no tocar los límites de verdad.
      limits: upstashLimits(new Redis({ url: url!, token: token! }), CONTRACT_LIMITS, `test:${crypto.randomUUID()}`),
      now: () => Date.now(),
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    }),
    15_000,
  );
});
