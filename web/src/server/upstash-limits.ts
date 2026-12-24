// Límites de `rate-limits.ts` con `@upstash/ratelimit`, en la misma base de datos que los partidos.
// Cada `hit` es un comando de Upstash. Cuando rechaza, la biblioteca recuerda el bloqueo en este
// servidor hasta que acaba la ventana (`ephemeralCache`), y los rechazos siguientes no van a Redis.
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import { LIMITS, type LimitRule, type Limits, type RateLimits } from './rate-limits';

/** `prefix` separa las claves de las pruebas de contrato de las de producción. */
export function upstashLimits(redis: Redis, limits: Limits = LIMITS, prefix = 'live:ratelimit'): RateLimits {
  const limiters = new Map(
    Object.entries(limits).map(([rule, { requests, windowMs }]) => {
      // `<prefijo>:<origen>` → fin del bloqueo, en ms. La biblioteca la rellena al rechazar y la
      // consulta antes de ir a Redis; la clave lleva el prefijo, como en Redis.
      const rulePrefix = `${prefix}:${rule}`;
      const blockedUntil = new Map<string, number>();
      const limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(requests, `${windowMs} ms`),
        prefix: rulePrefix,
        ephemeralCache: blockedUntil,
      });
      return [rule, { limiter, blockedUntil, rulePrefix }];
    }),
  );
  const get = (rule: LimitRule) => limiters.get(rule)!;
  return {
    hit: async (rule, origin) => (await get(rule).limiter.limit(origin)).success,
    blocked: (rule, origin) => {
      const { blockedUntil, rulePrefix } = get(rule);
      return (blockedUntil.get(`${rulePrefix}:${origin}`) ?? 0) >= Date.now();
    },
  };
}
