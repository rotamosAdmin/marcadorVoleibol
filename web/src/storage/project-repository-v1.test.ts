import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectFile, ScoreboardFile } from '../domain/package-format';
import { expectedProjectV1, packageV1 } from '../format/package-v1.testing';
import { sampleProject } from '../format/sample-project.testing';
import { openZip } from '../format/zip-reader';
import { IndexedDbProjectRepository } from './project-repository';

describe('proyectos guardados en el navegador', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** La base de datos tal como la dejaba la versión 1. */
  async function storeV1(...projects: object[]): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('volleyscore', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction('projects', 'readwrite');
        for (const project of projects) transaction.objectStore('projects').put(project);
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
      };
    });
  }

  async function projectV1(id: string): Promise<{ id: string }> {
    const zip = await openZip(await packageV1(), Infinity);
    const json = async <T>(name: string) =>
      JSON.parse(new TextDecoder().decode((await zip.read(name))!)) as T;
    const { teams, ...project } = await json<ProjectFile>('project.json');
    const { designs } = await json<ScoreboardFile>('design/scoreboard.json');
    const logos = sampleProject().teams;
    return {
      ...project,
      id,
      teams: { A: { ...teams.A, logo: logos.A.logo }, B: { ...teams.B, logo: logos.B.logo } },
      designs,
    } as { id: string };
  }

  it('se convierten todos al abrir la base de datos, sin perder nada', async () => {
    await storeV1(await projectV1('uno'), await projectV1('dos'));
    const projects = await new IndexedDbProjectRepository().list();
    expect(projects).toHaveLength(2);
    const expected = expectedProjectV1();
    // En el navegador no pasan por el validador: los campos faltan, que equivale a desactivado y
    // a plano.
    const designs = expected.designs.map((design) => ({
      ...design,
      finish: undefined,
      visible: { ...design.visible, previousSets: undefined },
    }));
    for (const id of ['uno', 'dos']) expect(projects).toContainEqual({ ...expected, id, designs });
  });

  it('una sola vez', async () => {
    await storeV1(await projectV1('uno'));
    const repository = new IndexedDbProjectRepository();
    const project = (await repository.get('uno'))!;
    const changed = {
      ...project,
      rules: { ...project.rules, sets: project.rules.sets.map((set) => ({ ...set, maxTimeouts: 0 })) },
    };
    await repository.save(changed);
    expect(await new IndexedDbProjectRepository().get('uno')).toEqual(changed);
  });

  it('uno dañado no impide abrir los demás', async () => {
    await storeV1({ id: 'mal', updatedAt: '', designs: 3, teams: null }, await projectV1('bien'));
    expect(await new IndexedDbProjectRepository().get('bien')).toBeDefined();
  });
});
