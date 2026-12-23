/** Piezas comunes de los adaptadores de IndexedDB (D3). */

/** Crea o actualiza los almacenes; corre dentro de la transacción de actualización. */
export type Upgrade = (database: IDBDatabase, transaction: IDBTransaction, oldVersion: number) => void;

/**
 * Abre la base de datos una vez y la reutiliza. Si no se puede abrir, o se cierra (por ejemplo,
 * porque otra pestaña necesita actualizarla o borrarla), la siguiente llamada vuelve a intentarlo.
 */
export function openDatabase(name: string, version: number, upgrade: Upgrade): () => Promise<IDBDatabase> {
  let database: Promise<IDBDatabase> | null = null;
  const forget = () => {
    database = null;
  };

  return () => {
    if (database) return database;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = ({ oldVersion }) => upgrade(request.result, request.transaction!, oldVersion);
      request.onerror = () => reject(failure(request.error, `No se puede abrir ${name}.`));
      request.onsuccess = () => {
        const opened = request.result;
        opened.onclose = forget;
        // Otra pestaña necesita actualizar o borrar la base de datos.
        opened.onversionchange = () => {
          opened.close();
          forget();
        };
        resolve(opened);
      };
    });
    database = opening;
    opening.catch(forget);
    return opening;
  };
}

/**
 * Ejecuta las peticiones de `operation` en una transacción y devuelve su resultado. Se espera a la
 * transacción, no a las peticiones: la falta de espacio puede aparecer al confirmarla, y así lo
 * escrito ya está en disco cuando se da por guardado.
 */
export async function inTransaction<T>(
  database: Promise<IDBDatabase> | IDBDatabase,
  store: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T>;
export async function inTransaction<T>(
  database: Promise<IDBDatabase> | IDBDatabase,
  store: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => readonly IDBRequest<T>[],
): Promise<T[]>;
export async function inTransaction<T>(
  database: Promise<IDBDatabase> | IDBDatabase,
  store: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T> | readonly IDBRequest<T>[],
): Promise<T | T[]> {
  const opened = await database;
  return new Promise((resolve, reject) => {
    const transaction = opened.transaction(store, mode);
    const requests = operation(transaction.objectStore(store));
    transaction.oncomplete = () =>
      resolve(Array.isArray(requests) ? requests.map(({ result }) => result as T) : (requests as IDBRequest<T>).result);
    transaction.onabort = () => reject(failure(transaction.error, 'El navegador ha cancelado la operación.'));
  });
}

/** IndexedDB puede dar el error como `null`: siempre se rechaza con un `Error`. */
function failure(error: DOMException | null, message: string): Error {
  return error ?? new Error(message);
}
