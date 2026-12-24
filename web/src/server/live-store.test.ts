// `live-store.contract.ts` contra la memoria siempre y contra Redis si están `TEST_KV_REST_API_URL` y
// `TEST_KV_REST_API_TOKEN` (en la CI, Redis con el emulador de Upstash; ver `docs/desarrollo.md`).
import { Redis } from '@upstash/redis';
import { describe } from 'vitest';
import { liveStoreContract } from './live-store.contract';
import { Clock, MemoryStore } from './memory-store';
import { redisStore } from './redis-store';

const url = process.env.TEST_KV_REST_API_URL;
const token = process.env.TEST_KV_REST_API_TOKEN;

liveStoreContract('memoria', () => {
  const clock = new Clock();
  return { store: new MemoryStore(clock), wait: async (ms) => clock.advance(ms) };
});

describe.skipIf(!url || !token)('con Redis', () => {
  liveStoreContract(
    'Redis',
    () => ({
      // Como en `vercel.ts`.
      store: redisStore(new Redis({ url: url!, token: token!, automaticDeserialization: false })),
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    }),
    15_000,
  );
});
