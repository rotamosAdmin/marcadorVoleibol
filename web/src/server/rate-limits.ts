// Límites de consultas con ventana deslizante (L9), por red de origen (`networkOf`) o, los globales,
// para toda la web. Lo que sirve la caché de la CDN (L5) no llega a las funciones, así que no cuenta.
//
// Cada `hit` es un comando de Upstash. Cuando rechaza, el servidor lo recuerda hasta que acaba la
// ventana y los rechazos siguientes no gastan comandos (`blocked` y la caché de `@upstash/ratelimit`):
// así una avalancha desde una red no agota la cuota del mes.
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const LIMITS = {
  /** Crear partidos desde una red: de sobra para un día de torneo. */
  create: { requests: 10, windowMs: HOUR },
  /**
   * Partidos nuevos en toda la web. Con 96 KB por partido (`MAX_BODY_BYTES`) y 30 días de caducidad,
   * como mucho 60 × 30 × 96 KB ≈ 170 MB: la base de datos (250 MB) no se llena.
   */
  createAll: { requests: 60, windowMs: 24 * HOUR },
  /**
   * Envíos y relevos desde una red: un dispositivo envía como mucho uno por punto (unos 130 por hora),
   * así que caben varias pistas en la misma wifi.
   */
  write: { requests: 900, windowMs: HOUR },
  /** Leer el resumen o el registro: generoso, para no molestar a quien sigue el partido. */
  read: { requests: 60, windowMs: MINUTE },
  /** Borrar partidos: los de una temporada de una vez, pero no a ciegas. */
  delete: { requests: 30, windowMs: HOUR },
  /** Códigos que no existen: estricto, para frenar a quien los vaya probando. */
  miss: { requests: 10, windowMs: 10 * MINUTE },
} as const;

export type LimitRule = keyof typeof LIMITS;

/** Clave de los límites globales. */
export const EVERYONE = '*';

export interface RateLimits {
  /** Cuenta un uso; `false` si ya se había llegado al límite. */
  hit(rule: LimitRule, origin: string): Promise<boolean>;
  /** Sin consultar la base de datos: `true` si un `hit` se ha rechazado y su ventana no ha acabado. */
  blocked(rule: LimitRule, origin: string): boolean;
}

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

/**
 * La red de una IP, para contar los límites: la IPv4 tal cual y, de una IPv6, su `/64`, porque una
 * sola conexión doméstica tiene millones de direcciones. Lo que no es una IP se devuelve igual.
 */
export function networkOf(ip: string): string {
  const address = ip.trim().toLowerCase().replace(/%.*$/, '');
  if (!address.includes(':')) return address;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (mapped) return mapped[1]!;
  const halves = address.split('::');
  if (halves.length > 2) return address;
  const groups = (half: string | undefined) => (half ? half.split(':') : []);
  const head = groups(halves[0]);
  const tail = groups(halves[1]);
  const missing = 8 - head.length - tail.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return address;
  const all = [...head, ...Array<string>(missing).fill('0'), ...tail];
  if (!all.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return address;
  return `${all
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':')}::/64`;
}
