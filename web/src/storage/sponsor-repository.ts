import type { Sponsor } from '../domain/sponsor';
import { inTransaction, openDatabase } from './indexed-db';
import type { SponsorRepository } from './repositories';

const SPONSORS = 'sponsors';

/**
 * Base de datos propia, aparte de la de los proyectos (S1): su versión no depende de la del esquema
 * del paquete y borrar un proyecto nunca toca la biblioteca.
 */
export class IndexedDbSponsorRepository implements SponsorRepository {
  readonly #open: () => Promise<IDBDatabase>;

  constructor(databaseName = 'volleyscore-sponsors') {
    this.#open = openDatabase(databaseName, 1, (database) => {
      database.createObjectStore(SPONSORS, { keyPath: 'id' });
    });
  }

  list(): Promise<Sponsor[]> {
    return inTransaction<Sponsor[]>(this.#open(), SPONSORS, 'readonly', (store) => store.getAll());
  }

  async save(sponsors: readonly Sponsor[]): Promise<void> {
    if (sponsors.length === 0) return;
    // Una sola transacción: se guardan todos o ninguno.
    await inTransaction(this.#open(), SPONSORS, 'readwrite', (store) =>
      sponsors.map((sponsor) => store.put(sponsor)),
    );
  }

  async delete(id: string): Promise<void> {
    await inTransaction(this.#open(), SPONSORS, 'readwrite', (store) => store.delete(id));
  }
}
