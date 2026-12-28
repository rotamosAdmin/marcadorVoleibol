// Límites de consultas con ventana deslizante (L9), por red de origen (`networkOf`), por club
// (`partner`) o, los globales, para toda la web. Lo que sirve la caché de la CDN (L5) no llega a las funciones, así que no cuenta.
// Aquí solo están los límites y la interfaz; los adaptadores son `upstash-limits.ts` (producción) y
// `MemoryLimits` (`memory-store.ts`, pruebas y `npm run dev`).

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const LIMITS = {
  /** Crear partidos desde una red: de sobra para un día de torneo. */
  create: { requests: 10, windowMs: HOUR },
  /**
   * Partidos nuevos del público en toda la web. Con 96 KB por partido (`MAX_BODY_BYTES`) y 30 días de caducidad,
   * como mucho, con los de los clubes, (50 + 30) × 30 × 96 KB ≈ 236 MB: la base de datos (250 MB) no
   * se llena.
   */
  createAll: { requests: 50, windowMs: 24 * HOUR },
  /** Partidos nuevos de todos los clubes integrados: aparte, para que un tope no agote el otro. */
  partnerCreateAll: { requests: 30, windowMs: 24 * HOUR },
  /** Peticiones de un club, por su nombre: salen de servidores que comparten dirección con otros. */
  partner: { requests: 60, windowMs: MINUTE },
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

/** Límites de cada regla. Son siempre `LIMITS`, salvo en las pruebas de contrato, con ventanas cortas. */
export type Limits = Readonly<Record<LimitRule, { readonly requests: number; readonly windowMs: number }>>;

/** Clave de los límites globales. */
export const EVERYONE = '*';

export interface RateLimits {
  /** Cuenta un uso; `false` si ya se había llegado al límite. */
  hit(rule: LimitRule, origin: string): Promise<boolean>;
  /**
   * Sin consultar la base de datos: `true` si un `hit` se ha rechazado y su ventana no ha acabado.
   * Así los rechazos siguientes no gastan comandos y una avalancha desde una red no agota la cuota.
   */
  blocked(rule: LimitRule, origin: string): boolean;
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
