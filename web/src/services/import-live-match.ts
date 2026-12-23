// Importar un partido anotado en directo (L7): se crean proyectos locales, independientes de la nube.
import type { CloudMatchRecord } from '../domain/live-cloud';
import { projectsFromLiveMatch, sameLiveSource, type LiveImportChoice } from '../domain/live-import';
import type { Project } from '../domain/project';
import type { ProjectStore } from './project-store';
import type { ConflictChoice } from './import-project';

/** Pregunta qué hacer con los proyectos ya importados del mismo partido y los mismos sets. */
export type AskLiveConflict = (existing: readonly Project[]) => Promise<ConflictChoice>;

export type LiveImportResult =
  | { readonly kind: 'imported'; readonly projects: readonly Project[] }
  | { readonly kind: 'cancelled' };

/**
 * Guarda los proyectos elegidos. Si ya se había importado lo mismo, se pregunta una sola vez:
 * reemplazar conserva el identificador del anterior (y su vídeo); copiar crea proyectos nuevos.
 */
export async function importLiveMatch(
  store: Pick<ProjectStore, 'list' | 'add'>,
  record: CloudMatchRecord,
  choice: LiveImportChoice,
  ask: AskLiveConflict,
  now = new Date(),
): Promise<LiveImportResult> {
  let projects = projectsFromLiveMatch(record, choice, now);
  const saved = await store.list();
  const previous = (project: Project) => saved.find((other) => sameLiveSource(other, project));
  const existing = projects.map(previous).filter((project) => project !== undefined);

  if (existing.length > 0) {
    const answer = await ask(existing);
    if (answer === 'cancel') return { kind: 'cancelled' };
    projects = projects.map((project) => {
      const old = previous(project);
      if (!old) return project;
      return answer === 'replace'
        ? { ...project, id: old.id, createdAt: old.createdAt }
        : { ...project, match: { ...project.match, name: `${project.match.name} (copia)` } };
    });
  }

  for (const project of projects) await store.add(project);
  return { kind: 'imported', projects };
}
