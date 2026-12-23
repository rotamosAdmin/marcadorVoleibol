import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../domain/project';
import { exportProject } from '../format/export-project';
import { packSetting, SAMPLE_OPTIONS, sampleProject } from '../format/sample-project.testing';
import { importProject, type AskConflict, type ConflictChoice } from './import-project';
import { MemoryProjectRepository } from './memory-repositories.testing';
import { ProjectStore } from './project-store';

const pack = (project: Project) => exportProject(project, SAMPLE_OPTIONS);

describe('importProject', () => {
  let repository: MemoryProjectRepository;
  let store: ProjectStore;

  beforeEach(() => {
    repository = new MemoryProjectRepository();
    store = new ProjectStore(repository);
  });

  const choose = (choice: ConflictChoice) => vi.fn<AskConflict>(async () => choice);
  /** El mismo proyecto que se importa, con otro contenido. */
  const existing = (): Project => {
    const project = sampleProject();
    return { ...project, match: { ...project.match, name: 'El de aquí' }, events: [] };
  };

  it('en otro navegador queda idéntico y abierto, sin preguntar', async () => {
    const project = sampleProject();
    const ask = choose('cancel');
    const result = await importProject(store, await pack(project), ask);
    expect(result).toEqual({ kind: 'imported', project });
    expect(await repository.list()).toEqual([project]);
    expect(store.state.project).toEqual(project);
    expect(ask).not.toHaveBeenCalled();
  });

  it('si no es válido, no se guarda nada', async () => {
    const file = await packSetting('project.json', 'events.3.team', 'C');
    const result = await importProject(store, file, choose('replace'));
    expect(result).toMatchObject({ kind: 'failed' });
    expect(await repository.list()).toEqual([]);
  });

  it('si ya existe y se elige copia, quedan ambos', async () => {
    const before = existing();
    await store.add(before);
    const ask = choose('copy');
    await importProject(store, await pack(sampleProject()), ask);
    expect(ask).toHaveBeenCalledWith(before, sampleProject());
    const projects = await repository.list();
    expect(projects).toHaveLength(2);
    expect(projects).toContainEqual(before);
    const copy = projects.find(({ id }) => id !== before.id)!;
    expect(copy.match.name).toBe('Final (copia)');
    expect(copy.events).toEqual(sampleProject().events);
  });

  it('si se elige reemplazar, queda el importado y no se deshace hacia el anterior', async () => {
    await store.add(existing());
    store.updateEvents(() => sampleProject().events.slice(0, 2));
    await importProject(store, await pack(sampleProject()), choose('replace'));
    expect(await repository.list()).toEqual([sampleProject()]);
    expect(store.canUndo).toBe(false);
  });

  it('si se cancela, no cambia nada', async () => {
    const before = existing();
    await store.add(before);
    const result = await importProject(store, await pack(sampleProject()), choose('cancel'));
    expect(result).toEqual({ kind: 'cancelled' });
    expect(await repository.list()).toEqual([before]);
  });
});
