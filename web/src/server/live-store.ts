// Dónde guardan las funciones los partidos: Upstash Redis en Vercel, en memoria en las pruebas.

interface Condition {
  readonly key: string;
  /** Valor que debe tener la clave; `null`: que no exista. */
  readonly expected: string | null;
}

interface Commit {
  readonly conditions: readonly Condition[];
  /** Claves y valores que se guardan con la caducidad indicada. */
  readonly writes: Readonly<Record<string, string>>;
  /** Claves que se conservan como están, renovando su caducidad. */
  readonly renew?: readonly string[];
  /** Claves que se borran. */
  readonly deletes?: readonly string[];
  readonly ttlSeconds: number;
}

export interface LiveStore {
  get(key: string): Promise<string | null>;
  /**
   * Todo o nada: si se cumplen las condiciones, guarda, renueva y borra, y devuelve `true`. Así dos
   * peticiones a la vez (un envío y un relevo) no se pisan.
   */
  commit(commit: Commit): Promise<boolean>;
}
