import { beforeEach, describe, expect, it } from 'vitest';
import { createProject } from '../domain/create-project';
import { toCloudMatch, type CloudMatchRecord } from '../domain/live-cloud';
import { closeSet, createLiveMatch, scorePoint, startNextSet, type LiveMatch } from '../domain/live-match';
import type { Project, TeamId } from '../domain/project';
import { MemoryProjectRepository } from './memory-repositories.testing';
import { ProjectStore } from './project-store';
import type { ConflictChoice } from './import-project';
import { importLiveMatch } from './import-live-match';

const play = (match: LiveMatch, teams: string) =>
  [...teams].reduce((current, team) => scorePoint(current, team as TeamId), match);

/** 25-21 para el local y el set 2 en juego. */
function record(): CloudMatchRecord {
  let match = createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#facc15' }, B: { name: 'Ugao', color: '#1d4ed8' } },
    bestOf: 5,
    firstServe: 'A',
  });
  match = closeSet(play(match, 'B'.repeat(21) + 'A'.repeat(25)));
  match = play(startNextSet(match, 'B'), 'AB');
  return { code: 'ABC234', match: toCloudMatch(match) };
}

let store: ProjectStore;
let asked: Project[][];

const answer = (choice: ConflictChoice) => async (existing: readonly Project[]) => {
  asked.push([...existing]);
  return choice;
};
const names = async () => (await store.list()).map((project) => project.match.name).sort();

beforeEach(() => {
  store = new ProjectStore(new MemoryProjectRepository());
  asked = [];
});

describe('importar un partido de la nube', () => {
  it('guarda un proyecto por set sin preguntar si no se había importado', async () => {
    await store.add(createProject({ name: 'Otro' }));
    const result = await importLiveMatch(store, record(), { kind: 'sets', setNumbers: [1, 2] }, answer('copy'));
    expect(result.kind).toBe('imported');
    expect(asked).toEqual([]);
    expect(await names()).toEqual(['Otro', 'Peñón - Ugao · Set 1', 'Peñón - Ugao · Set 2']);
  });

  it('al importar otra vez lo mismo, pregunta una vez y reemplaza conservando el identificador', async () => {
    const first = await importLiveMatch(store, record(), { kind: 'sets', setNumbers: [1, 2] }, answer('copy'));
    const [set1, set2] = first.kind === 'imported' ? first.projects : [];
    // Se ha corregido en el escritorio: el reemplazo lo descarta.
    await store.add({ ...set2!, events: set2!.events.slice(0, 1) });

    const again = await importLiveMatch(store, record(), { kind: 'sets', setNumbers: [2] }, answer('replace'));
    expect(asked.map((existing) => existing.map((project) => project.id))).toEqual([[set2!.id]]);
    expect(again.kind === 'imported' && again.projects.map((project) => project.id)).toEqual([set2!.id]);
    const saved = await store.get(set2!.id);
    expect(saved?.events).toHaveLength(3);
    expect(saved?.createdAt).toBe(set2!.createdAt);
    expect(await store.get(set1!.id)).toEqual(set1);
    expect(await names()).toEqual(['Peñón - Ugao · Set 1', 'Peñón - Ugao · Set 2']);
  });

  it('o lo guarda como copia', async () => {
    await importLiveMatch(store, record(), { kind: 'match' }, answer('copy'));
    await importLiveMatch(store, record(), { kind: 'match' }, answer('copy'));
    expect(asked).toHaveLength(1);
    expect(await names()).toEqual(['Peñón - Ugao', 'Peñón - Ugao (copia)']);
  });

  it('o no hace nada', async () => {
    await importLiveMatch(store, record(), { kind: 'sets', setNumbers: [1] }, answer('copy'));
    const result = await importLiveMatch(store, record(), { kind: 'sets', setNumbers: [1, 2] }, answer('cancel'));
    expect(result).toEqual({ kind: 'cancelled' });
    expect(await names()).toEqual(['Peñón - Ugao · Set 1']);
  });

  it('el partido entero y un set suyo son cosas distintas', async () => {
    await importLiveMatch(store, record(), { kind: 'match' }, answer('copy'));
    await importLiveMatch(store, record(), { kind: 'sets', setNumbers: [1] }, answer('copy'));
    expect(asked).toEqual([]);
  });
});
