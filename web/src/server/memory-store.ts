// Almacén y límites en memoria, con un reloj que se puede avanzar. Los usan las pruebas y
// `npm run dev` (`dev-api.ts`), en lugar de Upstash.
import type { LiveStore } from './live-store';
import { LIMITS, type LimitRule, type Limits, type RateLimits } from './rate-limits';

export class Clock {
  constructor(public ms = Date.parse('2026-12-12T10:00:00Z')) {}
  advance(ms: number): void {
    this.ms += ms;
  }
}

export class MemoryStore implements LiveStore {
  readonly entries = new Map<string, { value: string; expiresAt: number }>();
  /** Comandos recibidos, para comprobar el gasto. */
  commands = 0;

  constructor(private readonly clock: Clock) {}

  async get(key: string): Promise<string | null> {
    this.commands++;
    return this.read(key);
  }

  async commit({ conditions, writes, renew = [], deletes = [], ttlSeconds }: Parameters<LiveStore['commit']>[0]) {
    this.commands++;
    if (conditions.some(({ key, expected }) => this.read(key) !== expected)) return false;
    const expiresAt = this.clock.ms + ttlSeconds * 1000;
    for (const [key, value] of Object.entries(writes)) this.entries.set(key, { value, expiresAt });
    for (const key of renew) {
      // Como `EXPIRE` en Redis: una clave caducada no vuelve.
      const entry = this.entries.get(key);
      if (entry && entry.expiresAt > this.clock.ms) entry.expiresAt = expiresAt;
    }
    for (const key of deletes) this.entries.delete(key);
    return true;
  }

  private read(key: string): string | null {
    const entry = this.entries.get(key);
    return entry && entry.expiresAt > this.clock.ms ? entry.value : null;
  }
}

/**
 * Ventana deslizante exacta, con los mismos límites que en Upstash. Como allí, un `hit` rechazado
 * deja bloqueado el origen hasta que acaba la ventana, y los rechazos siguientes no cuentan.
 */
export class MemoryLimits implements RateLimits {
  private readonly hits = new Map<string, number[]>();
  private readonly blockedUntil = new Map<string, number>();
  /** Usos que habrían ido a la base de datos, para comprobar el gasto. */
  commands = 0;

  constructor(
    private readonly clock: Clock,
    private readonly limits: Limits = LIMITS,
  ) {}

  async hit(rule: LimitRule, origin: string): Promise<boolean> {
    if (this.blocked(rule, origin)) return false;
    this.commands++;
    const recent = this.recent(rule, origin);
    if (recent.length >= this.limits[rule].requests) {
      this.blockedUntil.set(`${rule}:${origin}`, recent[0]! + this.limits[rule].windowMs);
      return false;
    }
    recent.push(this.clock.ms);
    return true;
  }

  blocked(rule: LimitRule, origin: string): boolean {
    return (this.blockedUntil.get(`${rule}:${origin}`) ?? 0) > this.clock.ms;
  }

  private recent(rule: LimitRule, origin: string): number[] {
    const key = `${rule}:${origin}`;
    const since = this.clock.ms - this.limits[rule].windowMs;
    const recent = (this.hits.get(key) ?? []).filter((time) => time > since);
    this.hits.set(key, recent);
    return recent;
  }
}
