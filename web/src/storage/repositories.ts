import type { LiveMatch } from '../domain/live-match';
import type { Project } from '../domain/project';
import type { Sponsor } from '../domain/sponsor';

/**
 * Puertos del almacenamiento (D1): cambiar de almacenamiento solo obliga a escribir otro adaptador
 * de estas interfaces y elegirlo en `main.ts`.
 */

export interface ProjectRepository {
  /** Del modificado más recientemente al más antiguo. */
  list(): Promise<Project[]>;
  get(id: string): Promise<Project | undefined>;
  save(project: Project): Promise<void>;
  delete(id: string): Promise<void>;
  /** Identificadores de los que `list` no ha podido leer. Siguen guardados. */
  readonly unreadable?: readonly string[];
}

/** El proyecto existe, pero está dañado o es de una versión posterior. */
export class UnreadableProjectError extends Error {
  constructor(id: string, options?: ErrorOptions) {
    super(`No se puede leer el proyecto ${id}.`, options);
  }
}

/** Partidos en directo guardados en el móvil (L2), aparte de los proyectos. */
export interface LiveMatchRepository {
  /** Del modificado más recientemente al más antiguo. */
  list(): Promise<LiveMatch[]>;
  get(id: string): Promise<LiveMatch | undefined>;
  save(match: LiveMatch): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface SponsorRepository {
  list(): Promise<Sponsor[]>;
  /** Todos o ninguno. */
  save(sponsors: readonly Sponsor[]): Promise<void>;
  delete(id: string): Promise<void>;
}
