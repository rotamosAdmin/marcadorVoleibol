import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/create-project';
import { appendEvent, clearEvents, removeEvents, replaceEvent } from '../domain/event-list';
import { point, s, serve, setEnd, setStart, timeout } from '../domain/match-log.testing';
import { currentState } from '../domain/match-state';
import type { MatchEvent, Project, SetStartEvent } from '../domain/project';
import { scoreboardChanges } from '../domain/timeline';
import { IndexedDbProjectRepository } from '../storage/project-repository';
import { ProjectStore } from './project-store';

let repository: IndexedDbProjectRepository;
let store: ProjectStore;

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  repository = new IndexedDbProjectRepository();
  store = new ProjectStore(repository);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const rename =
  (name: string) =>
  (project: Project): Project => ({ ...project, match: { ...project.match, name } });

const quotaError = () => new DOMException('Sin espacio', 'QuotaExceededError');

async function storedName(id: string): Promise<string | undefined> {
  return (await new IndexedDbProjectRepository().get(id))?.match.name;
}

async function addProject(name = 'Inicial'): Promise<Project> {
  const project = createProject({ name }, new Date('2026-01-01'));
  await store.add(project);
  return project;
}

describe('guardado automático', () => {
  it('guarda cada cambio sin pedirlo', async () => {
    const { id, updatedAt } = await addProject();
    store.update(rename('Nuevo'));
    expect(store.state).toMatchObject({ unsaved: true, saveFailed: false });
    await vi.waitFor(() => expect(store.state.unsaved).toBe(false));

    const reopened = new ProjectStore(new IndexedDbProjectRepository());
    expect(await reopened.open(id)).toBe(true);
    expect(reopened.state.project).toEqual(store.state.project);
    expect(reopened.state.project?.match.name).toBe('Nuevo');
    expect(reopened.state.project!.updatedAt > updatedAt).toBe(true);
  });

  it('con cambios seguidos, guarda el último y nunca dos a la vez', async () => {
    const { id } = await addProject();
    let active = 0;
    let maxActive = 0;
    const save = repository.save.bind(repository);
    const spy = vi.spyOn(repository, 'save').mockImplementation(async (project) => {
      maxActive = Math.max(maxActive, ++active);
      await save(project);
      active--;
    });
    for (let i = 1; i <= 50; i++) store.update(rename(`Cambio ${i}`));
    await store.flush();
    expect(await storedName(id)).toBe('Cambio 50');
    expect(maxActive).toBe(1);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('guarda un cambio hecho justo al terminar otro guardado', async () => {
    const { id } = await addProject();
    const unsubscribe = store.subscribe((state) => {
      if (state.unsaved) return;
      unsubscribe();
      store.update(rename('Segundo'));
    });
    store.update(rename('Primero'));
    await vi.waitFor(async () => expect(await storedName(id)).toBe('Segundo'));
    await vi.waitFor(() => expect(store.state.unsaved).toBe(false));
  });

  it('no guarda si nada cambia', async () => {
    await addProject();
    const spy = vi.spyOn(repository, 'save');
    store.update((project) => project);
    expect(spy).not.toHaveBeenCalled();
  });

  it('avisa a los suscritos hasta que cancelan', async () => {
    await addProject();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.update(rename('Nuevo'));
    expect(listener.mock.lastCall?.[0].project.match.name).toBe('Nuevo');
    await store.flush();
    unsubscribe();
    listener.mockClear();
    store.update(rename('Otro'));
    await store.flush();
    expect(listener).not.toHaveBeenCalled();
  });

  it('exige un proyecto abierto', () => {
    expect(() => store.update(rename('X'))).toThrow('No hay ningún proyecto abierto');
  });
});

describe('fallo de guardado', () => {
  it('lo señala, conserva el cambio y se recupera al reintentar', async () => {
    const { id } = await addProject();
    vi.spyOn(repository, 'save').mockRejectedValueOnce(quotaError());
    store.update(rename('Nuevo'));
    await store.flush();
    expect(store.state).toMatchObject({ unsaved: true, saveFailed: true });
    expect(store.state.project?.match.name).toBe('Nuevo');
    expect(await storedName(id)).toBe('Inicial');

    await store.flush();
    expect(store.state).toMatchObject({ unsaved: false, saveFailed: false });
    expect(await storedName(id)).toBe('Nuevo');
  });

  it('el aviso sigue mientras los siguientes cambios también fallen', async () => {
    await addProject();
    vi.spyOn(repository, 'save').mockRejectedValue(quotaError());
    store.update(rename('Uno'));
    await store.flush();
    const seen: boolean[] = [];
    store.subscribe((state) => seen.push(state.saveFailed));
    store.update(rename('Dos'));
    await store.flush();
    expect(new Set(seen)).toEqual(new Set([true]));
  });

  it('no pierde lo que no se guardó al abrir otro proyecto', async () => {
    const first = await addProject('Primero');
    const second = await addProject('Segundo');
    await store.open(first.id);
    const save = vi.spyOn(repository, 'save').mockRejectedValue(quotaError());
    store.update(rename('Sin guardar'));
    await store.flush();
    await store.open(second.id);
    expect((await store.list()).map((p) => p.match.name)).toEqual(['Sin guardar', 'Segundo']);
    await store.open(first.id);
    expect(store.state.project?.match.name).toBe('Sin guardar');

    save.mockRestore();
    await store.flush();
    expect(await storedName(first.id)).toBe('Sin guardar');
  });
});

describe('abrir y eliminar', () => {
  it('indica si el proyecto no existe', async () => {
    expect(await store.open('no')).toBe(false);
    expect(store.state.project).toBeNull();
  });

  it('si se abren dos seguidos, queda el último', async () => {
    const first = await addProject('Primero');
    const second = await addProject('Segundo');
    store.close();
    await Promise.all([store.open(first.id), store.open(second.id)]);
    expect(store.state.project?.id).toBe(second.id);
  });

  it('un proyecto eliminado no reaparece por un guardado en curso', async () => {
    const { id } = await addProject();
    store.update(rename('Uno'));
    store.update(rename('Dos'));
    await store.delete(id);
    expect(store.state).toEqual({ project: null, unsaved: false, saveFailed: false });
    expect(await store.list()).toEqual([]);
  });

  it('si no se puede eliminar, se conserva lo que faltaba por guardar', async () => {
    const { id } = await addProject();
    vi.spyOn(repository, 'save').mockRejectedValueOnce(quotaError());
    store.update(rename('Sin guardar'));
    await store.flush();
    vi.spyOn(repository, 'delete').mockRejectedValueOnce(quotaError());
    await expect(store.delete(id)).rejects.toThrow();
    expect(store.state).toMatchObject({ unsaved: true, saveFailed: true });
    await store.open(id);
    expect(store.state.project?.match.name).toBe('Sin guardar');
  });
});

describe('deshacer y rehacer', () => {
  const add = (event: MatchEvent) => store.updateEvents((project) => appendEvent(project, event));
  const state = () => {
    if (!store.state.project) throw new Error('No hay proyecto');
    return currentState(store.state.project);
  };
  const start = () => add(setStart({ score: s(24, 23) }));

  it('deshace y rehace un cambio de saque', async () => {
    await addProject();
    start();
    add(serve('B'));
    expect(state().set?.serving).toBe('B');
    store.undo();
    expect(state().set?.serving).toBe('A');
    store.redo();
    expect(state().set?.serving).toBe('B');
  });

  it('deshace y rehace un tiempo muerto', async () => {
    await addProject();
    start();
    add(timeout('B'));
    expect(state().set?.timeouts).toEqual(s(0, 1));
    store.undo();
    expect(state().set?.timeouts).toEqual(s(0, 0));
    store.redo();
    expect(state().set?.timeouts).toEqual(s(0, 1));
  });

  it('deshace el punto final en una sola acción', async () => {
    await addProject();
    start();
    add(point('A'));
    expect(state()).toMatchObject({ closed: true, setsWon: s(1, 0) });
    store.undo();
    expect(state()).toMatchObject({ inPlay: true, setsWon: s(0, 0) });
    expect(store.state.project?.events).toHaveLength(1);
    store.redo();
    expect(state()).toMatchObject({ closed: true, setsWon: s(1, 0) });
  });

  it('empezar de nuevo vacía la cronología, devuelve los tiempos muertos y se puede deshacer', async () => {
    await addProject();
    add(setStart({ maxTimeouts: 2 }));
    add(point('A', 1000));
    add(timeout('A', 2000));
    add(timeout('A', 3000));
    const before = store.state.project?.events;
    store.updateEvents(clearEvents);
    expect(store.state.project?.events).toEqual([]);
    expect(state()).toMatchObject({ set: null, inPlay: false });
    add(setStart({ maxTimeouts: 2 }, 500));
    add(timeout('A', 600));
    expect(state().set?.timeouts).toEqual(s(1, 0));
    store.undo();
    store.undo();
    expect(store.state.project?.events).toEqual([]);
    store.undo();
    expect(store.state.project?.events).toBe(before);
    store.redo();
    expect(store.state.project?.events).toEqual([]);
  });

  it('empezar de nuevo sin eventos no es un cambio', async () => {
    await addProject();
    store.updateEvents(clearEvents);
    expect(store.canUndo).toBe(false);
  });

  it('deshace ediciones y eliminaciones', async () => {
    await addProject();
    start();
    add(point('B', 10));
    const before = store.state.project?.events;
    const target = before?.[1];
    if (!target) throw new Error('Falta el punto');
    store.updateEvents((project) => replaceEvent(project, { ...target, videoTimeMs: 99 }));
    store.updateEvents((project) => removeEvents(project, [target.id]));
    store.undo();
    expect(store.state.project?.events[1]?.videoTimeMs).toBe(99);
    store.undo();
    expect(store.state.project?.events).toBe(before);
  });

  it('tras una acción nueva no se puede rehacer', async () => {
    await addProject();
    start();
    store.undo();
    expect([store.canUndo, store.canRedo]).toEqual([false, true]);
    start();
    expect([store.canUndo, store.canRedo]).toEqual([true, false]);
    const { project } = store.state;
    store.redo();
    expect(store.state.project).toBe(project);
  });

  it('un cambio sin efecto no se puede deshacer ni impide rehacer', async () => {
    await addProject();
    start();
    store.undo();
    store.updateEvents((project) => project.events);
    expect([store.canUndo, store.canRedo]).toEqual([false, true]);
  });

  it('solo afecta a los eventos, y cada proyecto tiene su historial', async () => {
    const first = await addProject();
    start();
    store.update(rename('Nuevo'));
    await addProject('Otro');
    expect(store.canUndo).toBe(false);
    await store.open(first.id);
    store.undo();
    expect(store.state.project).toMatchObject({ events: [], match: { name: 'Nuevo' } });
  });

  it('avisa a los suscriptores con el historial ya actualizado y guarda', async () => {
    const { id } = await addProject();
    start();
    const seen: boolean[] = [];
    store.subscribe(() => seen.push(store.canRedo));
    store.undo();
    expect(seen[0]).toBe(true);
    await store.flush();
    expect((await new IndexedDbProjectRepository().get(id))?.events).toEqual([]);
  });
});

describe('completar tiempos pendientes', () => {
  it('el punto que cierra el set da su tiempo al final, y deshacer los deja sin él', async () => {
    await addProject();
    for (const event of [setStart({ score: s(24, 23) }, 0), point('A', null)]) {
      store.updateEvents((project) => appendEvent(project, event));
    }
    const times = () => store.state.project!.events.map((event) => event.videoTimeMs);
    expect(times()).toEqual([0, null, null]);

    const next = store.state.project!.events[1]!;
    store.updateEvents((project) => replaceEvent(project, { ...next, videoTimeMs: 190_000 }));
    expect(times()).toEqual([0, 190_000, 190_000]);

    store.undo();
    expect(times()).toEqual([0, null, null]);
  });
});

describe('proyecto nuevo', () => {
  const untouched = () => createProject({ name: 'Partido sin nombre' });

  it('no se guarda ni sale en la lista mientras no se cambie', async () => {
    const project = untouched();
    store.openNew(project);
    expect(store.isNew).toBe(true);
    expect(store.state).toMatchObject({ project, unsaved: false });
    await store.flush();
    store.close();
    expect(await store.list()).toEqual([]);
    expect(await store.open(project.id)).toBe(false);
  });

  it('se guarda con el primer cambio', async () => {
    const project = untouched();
    store.openNew(project);
    store.update(rename('Final'));
    expect(store.isNew).toBe(false);
    await vi.waitFor(() => expect(store.state.unsaved).toBe(false));
    expect(await storedName(project.id)).toBe('Final');
  });
});

describe('estado inicial alineado con el inicio del primer set', () => {
  const add = (event: MatchEvent) => store.updateEvents((project) => appendEvent(project, event));
  const initial = () => store.state.project!.initialState;
  const starts = () =>
    store.state.project!.events.filter((event): event is SetStartEvent => event.type === 'set_start');
  const firstStart = () => starts()[0]!;
  const changeServing = (event: SetStartEvent, serving: 'A' | 'B') =>
    store.updateEvents((project) => replaceEvent(project, { ...event, payload: { ...event.payload, serving } }));

  it('cambiar el saque del inicio del set 1 cambia el del estado inicial; deshacer y rehacer lo siguen', async () => {
    await addProject();
    add(setStart({ serving: 'A' }));
    add(point('A', 1000));
    expect(initial().serving).toBe('A');

    changeServing(firstStart(), 'B');
    expect(initial().serving).toBe('B');
    store.undo();
    expect(initial().serving).toBe('A');
    expect(firstStart().payload.serving).toBe('A');
    store.redo();
    expect(initial().serving).toBe('B');
    await store.flush();
    expect((await repository.get(store.state.project!.id))?.initialState.serving).toBe('B');
  });

  it('el marcador y los tiempos muertos también', async () => {
    await addProject();
    add(setStart());
    const start = firstStart();
    store.updateEvents((project) =>
      replaceEvent(project, { ...start, payload: { ...start.payload, score: s(5, 3), timeouts: s(1, 0) } }),
    );
    expect(initial()).toMatchObject({ score: s(5, 3), timeouts: s(1, 0) });
  });

  it('empezar el set 1 desde 0-0 con 13-10 indicado deja 0-0 en el estado inicial', async () => {
    await addProject();
    store.update((project) => ({ ...project, initialState: { ...project.initialState, score: s(13, 10) } }));
    add(setStart({ score: s(0, 0), serving: 'B' }));
    expect(initial()).toMatchObject({ score: s(0, 0), serving: 'B' });
  });

  it('cambiar el inicio del set 2 no toca el estado inicial', async () => {
    await addProject();
    add(setStart({ serving: 'A' }));
    store.updateEvents((project) => [...project.events, setEnd(), setStart({ setNumber: 2, serving: 'A' })]);
    const second = starts()[1]!;
    const before = initial();
    changeServing(second, 'B');
    expect(initial()).toBe(before);
  });

  it('abrir un proyecto desalineado lo muestra alineado sin guardarlo', async () => {
    const project = createProject({ name: 'Desalineado' }, new Date('2026-01-01'));
    const stored: Project = { ...project, events: [setStart({ serving: 'B' })] };
    await repository.save(stored);
    expect(await store.open(stored.id)).toBe(true);
    expect(store.state.project?.initialState.serving).toBe('B');
    expect(store.state.project?.events).toEqual(stored.events);
    expect(store.state.project?.updatedAt).toBe(stored.updatedAt);
    expect(store.state.unsaved).toBe(false);
    const saved = await repository.get(stored.id);
    expect(saved?.initialState.serving).toBe('A');
    expect(saved?.updatedAt).toBe(stored.updatedAt);
  });

  it('quien lee el proyecto abierto sin guardar, como el vídeo, lo recibe alineado', async () => {
    const project = createProject({ name: 'Desalineado' }, new Date('2026-01-01'));
    // El set empieza a los 40 s: hasta entonces el marcador muestra el estado inicial.
    const stored: Project = { ...project, events: [setStart({ serving: 'B' }, 40_000)] };
    await repository.save(stored);
    await store.open(stored.id);
    expect((await store.get(stored.id))?.initialState.serving).toBe('B');
    expect((await store.list()).find(({ id }) => id === stored.id)?.initialState.serving).toBe('B');
    // El marcador del vídeo, desde su primer fotograma, ya muestra el saque corregido.
    const forVideo = (await store.get(stored.id))!;
    expect(scoreboardChanges(forVideo)[0]?.state?.serving).toBe('B');
    expect(scoreboardChanges(stored)[0]?.state?.serving).toBe('A');
    // Sin guardarlo: ni `updatedAt` ni el contenido guardado cambian por leerlo.
    expect((await store.get(stored.id))?.updatedAt).toBe(stored.updatedAt);
    expect((await repository.get(stored.id))?.initialState.serving).toBe('A');
  });

  it('importar un proyecto desalineado lo guarda alineado', async () => {
    const project = createProject({ name: 'Importado' }, new Date('2026-01-01'));
    await store.add({ ...project, events: [setStart({ serving: 'B' })] });
    expect((await repository.get(project.id))?.initialState.serving).toBe('B');
  });
});
