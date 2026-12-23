import type { LiveMatch } from '../domain/live-match';
import { upgradeStoredMatch, type StoredLiveMatch } from '../domain/live-match-upgrade';
import { inTransaction, openDatabase } from './indexed-db';
import type { LiveMatchRepository } from './repositories';

const DATABASE_VERSION = 1;
const MATCHES = 'matches';

/** Su propia base de datos: su versión no depende del esquema de los proyectos. */
export class IndexedDbLiveMatchRepository implements LiveMatchRepository {
  readonly #open: () => Promise<IDBDatabase>;

  constructor(databaseName = 'volleyscore-live') {
    this.#open = openDatabase(databaseName, DATABASE_VERSION, (database) => {
      database.createObjectStore(MATCHES, { keyPath: 'id' });
    });
  }

  async list(): Promise<LiveMatch[]> {
    const matches = await this.#run<StoredLiveMatch[]>('readonly', (store) => store.getAll());
    return matches.map(upgradeStoredMatch).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<LiveMatch | undefined> {
    const match = await this.#run<StoredLiveMatch | undefined>('readonly', (store) => store.get(id));
    return match && upgradeStoredMatch(match);
  }

  async save(match: LiveMatch): Promise<void> {
    await this.#run<IDBValidKey>('readwrite', (store) => store.put(match));
  }

  async delete(id: string): Promise<void> {
    await this.#run<undefined>('readwrite', (store) => store.delete(id));
  }

  #run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return inTransaction(this.#open(), MATCHES, mode, operation);
  }
}
