// Límites de `rate-limits.ts` con `@upstash/ratelimit`, en la misma base de datos que los partidos.
// Cada `hit` es un comando de Upstash. Cuando rechaza, la biblioteca recuerda el bloqueo en este
// servidor hasta que acaba la ventana (`ephemeralCache`), y los rechazos siguientes no van a Redis.
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import { LIMITS, type LimitRule, type RateLimits } from './rate-limits';

export function upstashLimits(redis: Redis): RateLimits {
  const limiters = new Map(
    Object.entries(LIMITS).map(([rule, { requests, windowMs }]) => {
      // Origen → fin del bloqueo, en ms. La biblioteca la rellena al rechazar y la consulta antes de
      // ir a Redis.
      const blockedUntil = new Map<string, number>();
      const limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(requests, `${windowMs} ms`),
        prefix: `live:ratelimit:${rule}`,
        ephemeralCache: blockedUntil,
      });
      return [rule, { limiter, blockedUntil }];
    }),
  );
  const get = (rule: LimitRule) => limiters.get(rule)!;
  return {
    hit: async (rule, origin) => (await get(rule).limiter.limit(origin)).success,
    blocked: (rule, origin) => (get(rule).blockedUntil.get(origin) ?? 0) >= Date.now(),
  };
}
