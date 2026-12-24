// Pide al navegador que no borre los datos de la web (D4 de `instalar-como-app`).

/** Lo que se necesita de `navigator.storage`; no existe en todos los navegadores. */
export interface StorageManagerLike {
  persisted(): Promise<boolean>;
  persist(): Promise<boolean>;
}

/**
 * Pide conservar los datos si aún no se conservan. Nunca falla ni hace esperar: el navegador puede rechazarlo
 * (o no tener la API) y el partido se crea igual.
 */
export function requestPersistentStorage(storage: StorageManagerLike | undefined): void {
  if (!storage?.persisted || !storage.persist) return;
  void storage
    .persisted()
    .then((persisted) => (persisted ? true : storage.persist()))
    .catch(() => false);
}
