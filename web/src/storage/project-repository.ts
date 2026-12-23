import { SCHEMA_VERSION } from '../domain/package-format';
import type { Project } from '../domain/project';
import { migrateStored } from '../import/migrations';
import { inTransaction, openDatabase } from './indexed-db';
import type { ProjectRepository } from './repositories';

/** La del esquema: al subir, los proyectos guardados pasan por las mismas migraciones que los paquetes. */
const DATABASE_VERSION = SCHEMA_VERSION;
const PROJECTS = 'projects';

export class IndexedDbProjectRepository implements ProjectRepository {
  readonly #open: () => Promise<IDBDatabase>;

  constructor(databaseName = 'volleyscore') {
    this.#open = openDatabase(databaseName, DATABASE_VERSION, (database, transaction, oldVersion) => {
      if (oldVersion === 0) database.createObjectStore(PROJECTS, { keyPath: 'id' });
      else migrateProjects(transaction.objectStore(PROJECTS), oldVersion);
    });
  }

  async list(): Promise<Project[]> {
    const projects = await this.#run<Project[]>('readonly', (store) => store.getAll());
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(id: string): Promise<Project | undefined> {
    return this.#run<Project | undefined>('readonly', (store) => store.get(id));
  }

  async save(project: Project): Promise<void> {
    await this.#run<IDBValidKey>('readwrite', (store) => store.put(project));
  }

  async delete(id: string): Promise<void> {
    await this.#run<undefined>('readwrite', (store) => store.delete(id));
  }

  #run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return inTransaction(this.#open(), PROJECTS, mode, operation);
  }
}

/**
 * Dentro de la actualización, para reescribir lo guardado: si algo falla, los proyectos quedan como
 * estaban. Las migraciones son las de los paquetes (`migrateStored`), que sirven a cualquier
 * almacenamiento.
 */
function migrateProjects(store: IDBObjectStore, from: number): void {
  const request = store.openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    cursor.update(migrateStored(cursor.value, from));
    cursor.continue();
  };
}
