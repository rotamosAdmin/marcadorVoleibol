// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/create-project';
import { appendEvent, createEvent, type NewEvent } from '../domain/event-list';
import { currentState } from '../domain/match-state';
import { projectSetStats } from '../domain/project-stats';
import { lineup, serviceError, substitution } from '../domain/match-log.testing';
import type { MatchEvent, Project } from '../domain/project';
import { proposeSet } from '../domain/volleyball-rules';
import { MemoryProjectRepository } from '../services/memory-repositories.testing';
import { ProjectStore } from '../services/project-store';
import { buttonNamed, groupOf, installDialogs, labelled, named, setChecked, submit, type } from '../util/dom.testing';
import type { AppContext } from './app-context';
import { createTimelineView } from './timeline-view';

const TIME = 'Tiempo del vídeo (vacío: pendiente)';

/** Un set 1 con tres puntos (A, B, A) en los segundos 10, 20 y 30. */
function playedProject(): Project {
  let project: Project = {
    ...createProject({ name: 'Final' }),
    teams: {
      A: { ...createProject({ name: 'x' }).teams.A, name: 'Leonas' },
      B: { ...createProject({ name: 'x' }).teams.B, name: 'Peñón' },
    },
  };
  const add = (event: NewEvent) => {
    project = { ...project, events: appendEvent(project, createEvent(event, new Date('2026-12-01T10:00:00Z'))) };
  };
  add({ type: 'set_start', videoTimeMs: 0, payload: proposeSet(project, 1) });
  add({ type: 'point', team: 'A', videoTimeMs: 10_000, payload: {} });
  add({ type: 'point', team: 'B', videoTimeMs: 20_000, payload: {} });
  add({ type: 'point', team: 'A', videoTimeMs: 30_000, payload: {} });
  return project;
}

let repository: MemoryProjectRepository;
let store: ProjectStore;
let controller: AbortController;
let view: HTMLElement;
let original: Project;

async function mount(project = playedProject(), timeProblems = false) {
  original = project;
  await store.add(project);
  view = createTimelineView(store, controller.signal, { player: null } as unknown as AppContext, { timeProblems });
  document.body.append(view);
}

/** Lo que hay ahora en el proyecto abierto. */
const events = () => store.state.project!.events;
/** Lo que hay guardado, no solo en pantalla. */
const saved = async () => {
  await store.flush();
  return (await repository.get(original.id))!.events;
};
const shape = (list: readonly MatchEvent[]) =>
  list.map((e) => `${e.type}${'team' in e ? `:${e.team}` : ''}@${e.videoTimeMs}`);
const rowCount = () => view.querySelectorAll('.timeline__event').length;
const dialog = () => document.querySelector<HTMLDialogElement>('dialog')!;
const act = (name: string) => buttonNamed(view, name).click();
/** Espera a que aparezca el diálogo (se abre tras un `await`). */
const dialogOpened = () => vi.waitFor(() => expect(document.querySelector('dialog[open]')).not.toBeNull());
const dialogClosed = () => vi.waitFor(() => expect(document.querySelector('dialog')).toBeNull());

beforeAll(installDialogs);
beforeEach(() => {
  repository = new MemoryProjectRepository();
  store = new ProjectStore(repository);
  controller = new AbortController();
});
afterEach(() => {
  controller.abort();
  document.body.replaceChildren();
});

describe('Cronología: corregir un evento', () => {
  it('lista los eventos con su resultado', async () => {
    await mount();
    expect(rowCount()).toBe(4);
    expect(view.textContent).toContain('Eventos: 4. Con avisos: 0.');
    expect(view.querySelector('.timeline__detail')!.textContent).toContain('Set 1 · 0-0');
  });

  it('muestra los dorsales y los cambios, y al editar su tiempo no los toca', async () => {
    const played = playedProject();
    const [start, ...rest] = played.events;
    await mount({ ...played, events: [start!, lineup('A', {}, 1000), substitution('A', 7, 5, 2000), ...rest] });
    const types = [...view.querySelectorAll('.timeline__type')].map((node) => node.textContent);
    expect(types.slice(1, 3)).toEqual([
      'Dorsales: 14, 7, 12, 10, 9, 3 · Leonas',
      'Cambio: entra el 5 por el 7 · Leonas',
    ]);
    act('Editar el evento 3');
    await dialogOpened();
    type(labelled(dialog(), TIME), '0:03');
    submit(dialog().querySelector('form')!);
    await dialogClosed();
    expect((await saved())[2]).toEqual({ ...original.events[2], videoTimeMs: 3000 });
  });

  it('cambiar el equipo de un punto lo guarda en ese evento y deja los demás', async () => {
    await mount();
    act('Editar el evento 3');
    await dialogOpened();
    expect(dialog().querySelector('h3')!.textContent).toBe('Editar evento');
    setChecked(labelled(dialog(), 'Leonas'), true);
    submit(dialog().querySelector('form')!);
    await dialogClosed();

    const stored = await saved();
    expect(shape(stored)).toEqual(['set_start@0', 'point:A@10000', 'point:A@20000', 'point:A@30000']);
    // Es el mismo evento: conserva su identidad.
    expect(stored[2]!.id).toBe(original.events[2]!.id);
    expect(stored[2]!.recordedAt).toBe(original.events[2]!.recordedAt);
    expect(stored.filter((_, i) => i !== 2)).toEqual(original.events.filter((_, i) => i !== 2));
    expect(view.querySelectorAll('.timeline__detail')[3]!.textContent).toContain('Set 1 · 3-0');
  });

  it('cambiar el tiempo de un evento lo guarda y marca el desorden', async () => {
    await mount();
    act('Editar el evento 2');
    await dialogOpened();
    type(labelled(dialog(), TIME), '0:45');
    submit(dialog().querySelector('form')!);
    await dialogClosed();

    expect((await saved())[1]!.videoTimeMs).toBe(45_000);
    expect(view.textContent).toContain('Eventos con un tiempo anterior al que les precede: 1.');
    // Y «Ordenar por tiempo» lo coloca donde toca.
    act('Ordenar por tiempo');
    expect(shape(await saved())).toEqual(['set_start@0', 'point:B@20000', 'point:A@30000', 'point:A@45000']);
  });

  it('cancelar, o aceptar sin cambiar nada, no toca el proyecto ni se puede deshacer', async () => {
    await mount();
    act('Editar el evento 2');
    await dialogOpened();
    buttonNamed(dialog(), 'Cancelar').click();
    await dialogClosed();

    act('Editar el evento 2');
    await dialogOpened();
    submit(dialog().querySelector('form')!);
    await dialogClosed();

    expect(await saved()).toEqual(original.events);
    expect(buttonNamed(view, 'Deshacer').disabled).toBe(true);
  });

  it('un tiempo no válido no cambia nada y el diálogo sigue abierto', async () => {
    await mount();
    act('Editar el evento 2');
    await dialogOpened();
    type(labelled(dialog(), TIME), 'abc');
    submit(dialog().querySelector('form')!);

    expect(dialog().hasAttribute('open')).toBe(true);
    expect(dialog().querySelector('[role=alert]')!.textContent).not.toBe('');
    expect(await saved()).toEqual(original.events);
  });

  it('salir de la pantalla cierra el diálogo abierto', async () => {
    await mount();
    act('Editar el evento 2');
    await dialogOpened();
    controller.abort();
    await dialogClosed();
    expect(events()).toEqual(original.events);
  });
});

describe('Cronología: insertar eventos', () => {
  it('«Insertar antes de» pone el evento en esa posición con la hora de su vecino', async () => {
    await mount();
    act('Insertar antes de el evento 3');
    await dialogOpened();
    expect(dialog().querySelector('h3')!.textContent).toBe('Insertar en la posición 3');
    type(labelled<HTMLSelectElement>(dialog(), 'Tipo'), 'timeout');
    setChecked(labelled(dialog(), 'Peñón'), true);
    type(labelled(dialog(), TIME), '0:15');
    submit(dialog().querySelector('form')!);
    await dialogClosed();

    const stored = await saved();
    expect(shape(stored)).toEqual([
      'set_start@0',
      'point:A@10000',
      'timeout:B@15000',
      'point:B@20000',
      'point:A@30000',
    ]);
    expect(stored[2]!.id).not.toBe(original.events[2]!.id);
    expect(stored[2]!.recordedAt).toBe(original.events[1]!.recordedAt);
    expect(stored.filter((e) => e.type !== 'timeout')).toEqual(original.events);
  });

  it('«Añadir al final» ofrece una corrección de marcador y la guarda', async () => {
    await mount();
    act('Añadir al final');
    await dialogOpened();
    expect(dialog().querySelector('h3')!.textContent).toBe('Añadir al final');
    type(labelled<HTMLSelectElement>(dialog(), 'Tipo'), 'score_correction');
    const score = groupOf(dialog(), 'Marcador del set');
    // El borrador parte del marcador que había: 2-1.
    expect(labelled(score, 'Leonas').value).toBe('2');
    type(labelled(score, 'Leonas'), '5');
    type(labelled(score, 'Peñón'), '4');
    submit(dialog().querySelector('form')!);
    await dialogClosed();

    const stored = await saved();
    expect(stored).toHaveLength(5);
    expect(stored[4]).toMatchObject({ type: 'score_correction', payload: { score: { A: 5, B: 4 } } });
    expect(stored.slice(0, 4)).toEqual(original.events);
    expect(view.textContent).toContain('Eventos: 5.');
  });

  it('cancelar al insertar no añade nada', async () => {
    await mount();
    act('Añadir al final');
    await dialogOpened();
    buttonNamed(dialog(), 'Cancelar').click();
    await dialogClosed();
    expect(await saved()).toEqual(original.events);
  });
});

describe('Cronología: borrar y deshacer', () => {
  it('«Eliminar» quita solo ese evento', async () => {
    await mount();
    act('Eliminar el evento 3');
    expect(shape(await saved())).toEqual(['set_start@0', 'point:A@10000', 'point:A@30000']);
    expect(rowCount()).toBe(3);
  });

  it('«Eliminar marcados» quita todos los marcados y el contador sigue a la selección', async () => {
    await mount();
    expect(buttonNamed(view, 'Eliminar marcados (0)').disabled).toBe(true);
    setChecked(named(view, 'Marcar el evento 2'), true);
    setChecked(named(view, 'Marcar el evento 4'), true);
    act('Eliminar marcados (2)');

    expect(shape(await saved())).toEqual(['set_start@0', 'point:B@20000']);
    expect(buttonNamed(view, 'Eliminar marcados (0)').disabled).toBe(true);
  });

  it('«Marcar todos los que se muestran» marca solo los que pasan el filtro', async () => {
    await mount();
    setChecked(labelled(groupOf(view, 'Equipo'), 'Leonas'), true);
    expect(view.querySelectorAll('.timeline__event')).toHaveLength(2);
    setChecked(labelled(view, 'Marcar todos los que se muestran'), true);
    act('Eliminar marcados (2)');
    expect(shape(await saved())).toEqual(['set_start@0', 'point:B@20000']);
  });

  it('deshacer y rehacer devuelven los eventos tal como estaban', async () => {
    await mount();
    act('Eliminar el evento 2');
    expect(await saved()).toHaveLength(3);

    act('Deshacer');
    expect(await saved()).toEqual(original.events);
    expect(buttonNamed(view, 'Deshacer').disabled).toBe(true);

    act('Rehacer');
    expect(shape(await saved())).toEqual(['set_start@0', 'point:B@20000', 'point:A@30000']);
    expect(buttonNamed(view, 'Rehacer').disabled).toBe(true);
  });

  it('un cambio nuevo, tras deshacer, descarta lo que se podía rehacer', async () => {
    await mount();
    act('Eliminar el evento 2');
    act('Deshacer');
    act('Eliminar el evento 4');
    expect(buttonNamed(view, 'Rehacer').disabled).toBe(true);
  });
});

describe('Cronología: mover y desplazar', () => {
  it('«Subir» y «Bajar» cambian el orden y los límites están desactivados', async () => {
    await mount();
    expect(buttonNamed(view, 'Subir el evento 1').disabled).toBe(true);
    expect(buttonNamed(view, 'Bajar el evento 4').disabled).toBe(true);
    act('Subir el evento 3');
    expect(shape(await saved())).toEqual(['set_start@0', 'point:B@20000', 'point:A@10000', 'point:A@30000']);
    act('Bajar el evento 3');
    expect(shape(await saved())).toEqual(['set_start@0', 'point:B@20000', 'point:A@30000', 'point:A@10000']);
  });

  it('con una búsqueda no se puede mover: el vecino podría estar oculto', async () => {
    await mount();
    type(view.querySelector<HTMLInputElement>('input[type=search]')!, '0:20');
    expect(buttonNamed(view, 'Subir el evento 3').disabled).toBe(true);
  });

  it('desplaza solo los eventos marcados, sin tocar el resto', async () => {
    await mount();
    setChecked(named(view, 'Marcar el evento 3'), true);
    const form = view.querySelector<HTMLFormElement>('form:not([role=search])')!;
    type(labelled(form, 'Desplazar (segundos)'), '1,5');
    submit(form);
    expect(shape(await saved())).toEqual(['set_start@0', 'point:A@10000', 'point:B@21500', 'point:A@30000']);
    expect(view.textContent).toContain('Eventos desplazados: 1.');
  });

  it('«Todos» desplaza todos los que tienen tiempo, y «Desde el primero marcado» el marcado y los siguientes', async () => {
    await mount();
    const form = view.querySelector<HTMLFormElement>('form:not([role=search])')!;
    setChecked(labelled(groupOf(form, 'Eventos'), 'Todos'), true);
    type(labelled(form, 'Desplazar (segundos)'), '+2');
    submit(form);
    expect((await saved()).map((e) => e.videoTimeMs)).toEqual([2000, 12_000, 22_000, 32_000]);

    setChecked(named(view, 'Marcar el evento 3'), true);
    setChecked(labelled(groupOf(form, 'Eventos'), 'Desde el primero marcado'), true);
    type(labelled(form, 'Desplazar (segundos)'), '-2');
    submit(form);
    expect((await saved()).map((e) => e.videoTimeMs)).toEqual([2000, 12_000, 20_000, 30_000]);
  });

  it('pide marcar algo si hace falta y no cambia nada con un tiempo que dejaría negativos', async () => {
    await mount();
    const form = view.querySelector<HTMLFormElement>('form:not([role=search])')!;
    type(labelled(form, 'Desplazar (segundos)'), '1');
    submit(form);
    expect(form.querySelector('[role=alert]')!.textContent).toBe('Marca antes algún evento en la tabla.');

    setChecked(labelled(groupOf(form, 'Eventos'), 'Todos'), true);
    type(labelled(form, 'Desplazar (segundos)'), '-5');
    submit(form);
    expect(form.querySelector('[role=alert]')!.textContent).toContain('quedarían con tiempo negativo');
    type(labelled(form, 'Desplazar (segundos)'), 'mucho');
    submit(form);
    expect(form.querySelector('[role=alert]')!.textContent).not.toBe('');
    expect(await saved()).toEqual(original.events);
  });
});

describe('Cronología: búsqueda', () => {
  it('filtra por tipo y equipo, y avisa si no hay coincidencias', async () => {
    await mount();
    type(labelled<HTMLSelectElement>(view, 'Tipo'), 'point');
    expect(rowCount()).toBe(3);
    setChecked(labelled(groupOf(view, 'Equipo'), 'Peñón'), true);
    expect(rowCount()).toBe(1);
    type(labelled<HTMLSelectElement>(view, 'Tipo'), 'timeout');
    expect(rowCount()).toBe(0);
    expect(view.textContent).toContain('Ningún evento coincide con la búsqueda.');
  });

  it('un marcador mal escrito se explica y no oculta nada', async () => {
    await mount();
    type(view.querySelector<HTMLInputElement>('input[type=search]')!, '18-');
    expect(view.querySelector('#timeline-search-error')!.textContent).not.toBe('');
  });

  it('un proyecto sin eventos lo dice', async () => {
    await mount({ ...playedProject(), events: [] });
    expect(view.textContent).toContain('Todavía no hay eventos.');
    expect(view.querySelector<HTMLElement>('.timeline')!.hidden).toBe(true);
  });

  it('llegando desde el aviso de vídeo, muestra solo los eventos con problemas de tiempo', async () => {
    const project = playedProject();
    const events = [...project.events];
    events[2] = { ...events[2]!, videoTimeMs: null };
    await mount({ ...project, events }, true);
    expect(rowCount()).toBe(1);
    expect(view.querySelector('.timeline__type')!.textContent).toBe('Punto · Peñón');
  });
});

describe('Cronología: rotación, cambios y fallos de saque', () => {
  /** El set 1 con los dorsales del local, que saca al empezar. */
  function rotationProject(...extra: MatchEvent[]): Project {
    const played = playedProject();
    const [start, ...rest] = played.events;
    return { ...played, events: [start!, lineup('A', {}, 1000), ...rest, ...extra] };
  }
  const issues = () => [...view.querySelectorAll('.timeline__issues')].map((node) => node.textContent);
  /** Los puntos del set 1: inicio 0-0 con saque del local, y el visitante anota el segundo. */
  const errors = () => projectSetStats(store.state.project!).sets[0]!.serviceErrors;

  it('al editar un punto se marca y se quita «Fallo de saque», sin cambiar el marcador', async () => {
    await mount();
    const score = currentState(original).set!.score;
    act('Editar el evento 3');
    await dialogOpened();
    setChecked(labelled(dialog(), 'Fallo de saque'), true);
    submit(dialog().querySelector('form')!);
    await dialogClosed();

    expect((await saved())[2]).toEqual({ ...original.events[2], payload: { serviceError: true } });
    expect(errors()).toEqual({ A: 1, B: 0 });
    expect(currentState(store.state.project!).set!.score).toEqual(score);
    expect(view.querySelectorAll('.timeline__type')[2]!.textContent).toBe('Punto por fallo de saque · Peñón');
    expect(issues()).toEqual([]);

    act('Editar el evento 3');
    await dialogOpened();
    expect(labelled(dialog(), 'Fallo de saque').checked).toBe(true);
    setChecked(labelled(dialog(), 'Fallo de saque'), false);
    submit(dialog().querySelector('form')!);
    await dialogClosed();
    expect((await saved())[2]).toEqual(original.events[2]);
    expect(errors()).toBeUndefined();
  });

  it('señala un fallo en un punto de quien ya sacaba, que no cuenta', async () => {
    await mount();
    act('Editar el evento 2');
    await dialogOpened();
    setChecked(labelled(dialog(), 'Fallo de saque'), true);
    submit(dialog().querySelector('form')!);
    await dialogClosed();
    expect(issues()).toEqual(['⚠ Quien anota ya sacaba: el fallo de saque no cuenta.']);
    expect(view.textContent).toContain('Con avisos: 1.');
    expect(errors()).toBeUndefined();
  });

  it('los fallos de saque se buscan por tipo y por equipo que anota', async () => {
    const played = playedProject();
    const events = [...played.events];
    events[2] = { ...serviceError('B', 20_000), id: events[2]!.id };
    await mount({ ...played, events });
    type(labelled<HTMLSelectElement>(view, 'Tipo'), 'service_error');
    expect(rowCount()).toBe(1);
    type(labelled<HTMLSelectElement>(view, 'Tipo'), 'point');
    expect(rowCount()).toBe(3);
  });

  it('edita los dorsales de un cambio', async () => {
    await mount(rotationProject(substitution('A', 7, 5, 40_000)));
    act('Editar el evento 6');
    await dialogOpened();
    const change = groupOf(dialog(), 'Cambio de Leonas');
    expect([labelled(change, 'Sale').value, labelled(change, 'Entra').value]).toEqual(['7', '5']);
    type(labelled(change, 'Sale'), '10');
    type(labelled(change, 'Entra'), '8');
    submit(dialog().querySelector('form')!);
    await dialogClosed();
    expect((await saved())[5]).toEqual({ ...original.events[5], payload: { out: 10, in: 8 } });
    expect(issues()).toEqual([]);
  });

  it('no guarda un cambio con dorsales no válidos', async () => {
    await mount(rotationProject(substitution('A', 7, 5, 40_000)));
    act('Editar el evento 6');
    await dialogOpened();
    const error = () => dialog().querySelector('[role=alert]')!.textContent;
    type(labelled(dialog(), 'Entra'), '100');
    submit(dialog().querySelector('form')!);
    expect(error()).toBe('Los dorsales deben ser números enteros entre 0 y 99.');
    type(labelled(dialog(), 'Entra'), '7');
    submit(dialog().querySelector('form')!);
    expect(error()).toBe('Quien sale y quien entra deben tener dorsales distintos.');
    expect(await saved()).toEqual(original.events);
  });

  it('señala un cambio de alguien que no está en el campo, que no tiene efecto', async () => {
    await mount(rotationProject(substitution('A', 99, 5, 40_000)));
    expect(issues()).toEqual(['⚠ El 99 no está en el campo. El cambio no tiene efecto.']);
    expect(currentState(original).set!.lineups!.A!.positions).not.toContain(5);
  });

  it('eliminar un punto que hizo rotar recalcula la rotación siguiente', async () => {
    await mount(rotationProject());
    const positions = () => currentState(store.state.project!).set!.lineups!.A!.positions;
    // El local recupera el saque en el 2-1 y rota una vez.
    expect(positions()).toEqual([7, 12, 10, 9, 3, 14]);
    act('Eliminar el evento 4');
    expect(positions()).toEqual([14, 7, 12, 10, 9, 3]);
  });

  it('los dorsales y los cambios se sitúan, se buscan y se eliminan como los demás', async () => {
    await mount(rotationProject(substitution('A', 7, 5, 40_000)));
    type(labelled<HTMLSelectElement>(view, 'Tipo'), 'substitution');
    expect(rowCount()).toBe(1);
    act('Eliminar el evento 6');
    type(labelled<HTMLSelectElement>(view, 'Tipo'), 'lineup');
    act('Eliminar el evento 2');
    expect((await saved()).map((event) => event.type)).toEqual(['set_start', 'point', 'point', 'point']);
  });
});
