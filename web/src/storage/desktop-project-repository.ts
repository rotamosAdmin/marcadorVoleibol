import {
  coverImageFile,
  LOGO_FILES,
  packageVersion,
  sponsorImageFile,
  type ProjectFile,
  type ScoreboardFile,
} from '../domain/package-format';
import type { Project } from '../domain/project';
import { toProjectFile } from '../format/export-project';
import { PackageError } from '../format/package-error';
import { buildProject } from '../format/read-package';
import { fromBase64, toBase64 } from '../util/base64';
import { UnreadableProjectError, type ProjectRepository } from './repositories';

export interface StoredProject {
  readonly id: string;
  /** `null` si no se ha podido leer el archivo. */
  readonly content: string | null;
}

/** Lo que necesita el repositorio del puente con Python; lo cumple `Desktop`. Cada operación falla si no se puede completar. */
export interface ProjectFiles {
  listProjects(): Promise<readonly StoredProject[]>;
  /** `null` si no existe. */
  readProject(id: string): Promise<string | null>;
  saveProject(id: string, content: string): Promise<void>;
  deleteProject(id: string): Promise<void>;
}

/** Un proyecto en el disco (G4): lo mismo que el paquete, con las imágenes en base64. */
interface DiskProject {
  readonly schema_version: number;
  readonly project: ProjectFile;
  readonly scoreboard: ScoreboardFile;
  /** Por su ruta en el paquete: los escudos, las imágenes de la portada y los logos de los patrocinadores. */
  readonly logos: Readonly<Record<string, string>>;
}

/** En `%LOCALAPPDATA%\VolleyScore\projects`, a través de Python. */
export class DesktopProjectRepository implements ProjectRepository {
  readonly #desktop: ProjectFiles;
  #unreadable: readonly string[] = [];

  constructor(desktop: ProjectFiles) {
    this.#desktop = desktop;
  }

  get unreadable(): readonly string[] {
    return this.#unreadable;
  }

  async list(): Promise<Project[]> {
    const projects: Project[] = [];
    const unreadable: string[] = [];
    for (const { id, content } of await this.#desktop.listProjects()) {
      try {
        projects.push(await parse(id, content));
      } catch (error) {
        console.error(`No se puede leer el proyecto ${id}`, error);
        unreadable.push(id);
      }
    }
    this.#unreadable = unreadable;
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<Project | undefined> {
    const content = await this.#desktop.readProject(id);
    return content === null ? undefined : parse(id, content);
  }

  async save(project: Project): Promise<void> {
    await this.#desktop.saveProject(project.id, serialize(project));
  }

  async delete(id: string): Promise<void> {
    await this.#desktop.deleteProject(id);
  }
}

function serialize(project: Project): string {
  const logos: Record<string, string> = {};
  for (const team of ['A', 'B'] as const) {
    const { logo } = project.teams[team];
    if (logo) logos[LOGO_FILES[team]] = toBase64(logo.png);
  }
  for (const [id, { png }] of Object.entries(project.presentation.cover.design?.images ?? {})) {
    logos[coverImageFile(id)] = toBase64(png);
  }
  for (const { id, logo } of project.sponsors ?? []) logos[sponsorImageFile(id)] = toBase64(logo.png);
  const file: DiskProject = {
    schema_version: packageVersion(project),
    project: toProjectFile(project),
    scoreboard: { designs: project.designs },
    logos,
  };
  return JSON.stringify(file);
}

async function parse(id: string, content: string | null): Promise<Project> {
  try {
    const file = JSON.parse(content ?? '') as Partial<DiskProject> | null;
    const project = await buildProject(
      file?.schema_version,
      async () => ({ project: file?.project, scoreboard: file?.scoreboard }),
      async (name) => {
        const logo = file?.logos?.[name];
        if (typeof logo !== 'string') throw new PackageError(`Falta la imagen ${name}.`);
        return fromBase64(logo);
      },
    );
    // Con otro, al guardarlo se crearía un segundo archivo.
    if (project.id !== id) throw new PackageError('El identificador no es el del archivo.');
    return project;
  } catch (error) {
    throw new UnreadableProjectError(id, { cause: error });
  }
}
