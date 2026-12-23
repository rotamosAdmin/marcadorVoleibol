import type { LiveMatch } from '../domain/live-match';
import type { Project } from '../domain/project';
import type { Sponsor } from '../domain/sponsor';
import type { LiveMatchRepository, ProjectRepository, SponsorRepository } from '../storage/repositories';

/**
 * Repositorios en memoria para probar `services/` sin IndexedDB (AUD-WEB-004). Guardan copias, como
 * un almacenamiento de verdad: cambiar lo leído no cambia lo guardado, y leer dos veces da dos
 * objetos distintos, como al recargar la página.
 */
class MemoryRepository<T extends { readonly id: string }> {
  readonly #items = new Map<string, T>();

  constructor(items: readonly T[] = []) {
    for (const item of items) this.#items.set(item.id, structuredClone(item));
  }

  async get(id: string): Promise<T | undefined> {
    const item = this.#items.get(id);
    return item && structuredClone(item);
  }

  async delete(id: string): Promise<void> {
    this.#items.delete(id);
  }

  protected all(): T[] {
    return [...this.#items.values()].map((item) => structuredClone(item));
  }

  protected put(items: readonly T[]): void {
    // Se copian todos antes de guardar ninguno: todos o ninguno.
    const copies = items.map((item) => structuredClone(item));
    for (const copy of copies) this.#items.set(copy.id, copy);
  }
}

const newestFirst = (a: { updatedAt: string }, b: { updatedAt: string }) =>
  b.updatedAt.localeCompare(a.updatedAt);

export class MemoryProjectRepository extends MemoryRepository<Project> implements ProjectRepository {
  async list(): Promise<Project[]> {
    return this.all().sort(newestFirst);
  }

  async save(project: Project): Promise<void> {
    this.put([project]);
  }
}

export class MemoryLiveMatchRepository extends MemoryRepository<LiveMatch> implements LiveMatchRepository {
  async list(): Promise<LiveMatch[]> {
    return this.all().sort(newestFirst);
  }

  async save(match: LiveMatch): Promise<void> {
    this.put([match]);
  }
}

export class MemorySponsorRepository extends MemoryRepository<Sponsor> implements SponsorRepository {
  /** Por identificador, como IndexedDB. */
  async list(): Promise<Sponsor[]> {
    return this.all().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  async save(sponsors: readonly Sponsor[]): Promise<void> {
    this.put(sponsors);
  }
}
