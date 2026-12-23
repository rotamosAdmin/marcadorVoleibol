import type { LiveMatch } from '../domain/live-match';
import type { LiveMatchRepository } from '../storage/repositories';

/**
 * El partido que se está anotando. Cada cambio vale al instante y se guarda en el móvil sin
 * esperar: los guardados van de uno en uno y siempre con la última versión.
 */
export class LiveMatchKeeper {
  readonly #repository: LiveMatchRepository;
  #match: LiveMatch;
  #saving: Promise<void> = Promise.resolve();
  #saveFailed = false;

  constructor(repository: LiveMatchRepository, match: LiveMatch) {
    this.#repository = repository;
    this.#match = match;
  }

  get match(): LiveMatch {
    return this.#match;
  }

  /** El último guardado falló; se vuelve a intentar con el siguiente cambio. */
  get saveFailed(): boolean {
    return this.#saveFailed;
  }

  /** Aplica un cambio del dominio y lo guarda si ha tenido efecto. */
  apply(change: (match: LiveMatch) => LiveMatch): LiveMatch {
    const next = change(this.#match);
    if (next !== this.#match) {
      this.#match = next;
      this.#save();
    }
    return next;
  }

  /** Termina cuando se han intentado todos los guardados pedidos. */
  get saved(): Promise<void> {
    return this.#saving;
  }

  #save(): void {
    this.#saving = this.#saving.then(async () => {
      // Si mientras tanto ha habido más cambios, basta con guardar el último.
      const match = this.#match;
      try {
        await this.#repository.save(match);
        if (match === this.#match) this.#saveFailed = false;
      } catch (error) {
        console.error('No se ha podido guardar el partido en el móvil', error);
        this.#saveFailed = true;
      }
    });
  }
}
