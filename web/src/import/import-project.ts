import { duplicateProject } from '../domain/duplicate-project';
import type { Project } from '../domain/project';
import type { ProjectStore } from '../services/project-store';
import { UnreadableProjectError } from '../storage/repositories';
import { readPackage } from './read-package';

export type ConflictChoice = 'replace' | 'copy' | 'cancel';

/** Pregunta qué hacer con un proyecto que ya existe. */
export type AskConflict = (existing: Project, imported: Project) => Promise<ConflictChoice>;

export type ImportResult =
  | { readonly kind: 'imported'; readonly project: Project }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'failed'; readonly error: string };

/** Importa un paquete y abre el proyecto. Si no es válido o se cancela, no se guarda nada. */
export async function importProject(
  store: Pick<ProjectStore, 'get' | 'add'>,
  file: Blob,
  ask: AskConflict,
): Promise<ImportResult> {
  const result = await readPackage(file);
  if (!result.ok) return { kind: 'failed', error: result.error };

  let { project } = result;
  const existing = await find(store, project.id);
  if (existing === 'unreadable') {
    // El dañado no se pisa: quizá se pueda recuperar.
    project = duplicateProject(project);
  } else if (existing) {
    const choice = await ask(existing, project);
    if (choice === 'cancel') return { kind: 'cancelled' };
    if (choice === 'copy') project = duplicateProject(project);
  }
  await store.add(project);
  return { kind: 'imported', project };
}

async function find(
  store: Pick<ProjectStore, 'get'>,
  id: string,
): Promise<Project | 'unreadable' | undefined> {
  try {
    return await store.get(id);
  } catch (error) {
    if (error instanceof UnreadableProjectError) return 'unreadable';
    throw error;
  }
}
