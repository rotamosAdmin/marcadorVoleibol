// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createProject } from '../domain/create-project';
import { draftsAt } from '../domain/event-drafts';
import type { NewEvent } from '../domain/event-list';
import type { Project } from '../domain/project';
import { buttonNamed, groupOf, installDialogs, labelled, setChecked, submit, type } from '../util/dom.testing';
import { eventDialog } from './event-dialog';

const project: Project = {
  ...createProject({ name: 'Final' }),
  teams: {
    A: { ...createProject({ name: 'x' }).teams.A, name: 'Leonas' },
    B: { ...createProject({ name: 'x' }).teams.B, name: 'Peñón' },
  },
};
const drafts = draftsAt(project, 0);
const draftOf = (kind: NewEvent['type']) => drafts.filter((draft) => draft.type === kind);

let controller: AbortController;
const open = (title: string, options: readonly NewEvent[]) => {
  const result = eventDialog({ title, teams: project.teams, drafts: options, signal: controller.signal });
  const dialog = document.querySelector('dialog')!;
  return { result, dialog, form: dialog.querySelector('form')!, error: dialog.querySelector('[role=alert]')! };
};

beforeAll(installDialogs);
beforeEach(() => {
  controller = new AbortController();
});
afterEach(() => {
  controller.abort();
  document.body.replaceChildren();
});

describe('diálogo de evento', () => {
  it('con un solo tipo (editar) no deja cambiarlo y muestra los valores del evento', () => {
    const { dialog } = open('Editar evento', [{ type: 'point', team: 'B', videoTimeMs: 65_000, payload: {} }]);
    expect(dialog.querySelector('h3')!.textContent).toBe('Editar evento');
    expect(labelled(dialog, 'Tipo').closest('label')!.hidden).toBe(true);
    expect(labelled(dialog, 'Tiempo del vídeo (vacío: pendiente)').value).toBe('01:05.000');
    expect(labelled(dialog, 'Peñón').checked).toBe(true);
    expect(labelled(dialog, 'Leonas').checked).toBe(false);
  });

  it('guarda el equipo y el tiempo escritos', async () => {
    const { result, form, dialog } = open('Editar evento', [
      { type: 'timeout', team: 'A', videoTimeMs: null, payload: {} },
    ]);
    setChecked(labelled(dialog, 'Peñón'), true);
    type(labelled(dialog, 'Tiempo del vídeo (vacío: pendiente)'), '18:30');
    submit(form);
    expect(await result).toEqual({ type: 'timeout', team: 'B', videoTimeMs: 1_110_000, payload: {} });
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('un tiempo vacío deja el evento pendiente de situar', async () => {
    const { result, form } = open('Editar evento', [{ type: 'point', team: 'A', videoTimeMs: 5000, payload: {} }]);
    type(labelled(form, 'Tiempo del vídeo (vacío: pendiente)'), '');
    submit(form);
    expect(await result).toMatchObject({ type: 'point', videoTimeMs: null });
  });

  it('un tiempo que no se entiende se explica y el diálogo sigue abierto', () => {
    const { form, error, dialog } = open('Editar evento', [{ type: 'point', team: 'A', videoTimeMs: null, payload: {} }]);
    type(labelled(form, 'Tiempo del vídeo (vacío: pendiente)'), 'pronto');
    submit(form);
    expect(error.textContent).toBe('Escribe el tiempo como 18:30, 1:18:30.250 o 1830.');
    expect(dialog.hasAttribute('open')).toBe(true);
  });

  it('cambiar el tipo cambia los campos y borra el error anterior', () => {
    const { form, dialog, error } = open('Insertar', drafts);
    expect([...labelled<HTMLSelectElement>(dialog, 'Tipo').options].map((o) => o.textContent)).toEqual([
      'Punto',
      'Tiempo muerto',
      'Cambio de saque',
      'Corrección',
      'Inicio de set',
      'Final de set',
    ]);
    type(labelled(form, 'Tiempo del vídeo (vacío: pendiente)'), 'x');
    submit(form);
    expect(error.textContent).not.toBe('');
    type(labelled<HTMLSelectElement>(dialog, 'Tipo'), 'score_correction');
    expect(error.textContent).toBe('');
    expect(groupOf(dialog, 'Marcador del set')).toBeTruthy();
  });

  it('la corrección de marcador guarda los puntos escritos', async () => {
    const { result, form, dialog } = open('Insertar', draftOf('score_correction'));
    const score = groupOf(dialog, 'Marcador del set');
    type(labelled(score, 'Leonas'), '12');
    type(labelled(score, 'Peñón'), '9');
    submit(form);
    expect(await result).toMatchObject({ type: 'score_correction', payload: { score: { A: 12, B: 9 } } });
  });

  it('una corrección con puntos vacíos o negativos no se guarda', () => {
    const { form, dialog, error } = open('Insertar', draftOf('score_correction'));
    const score = groupOf(dialog, 'Marcador del set');
    type(labelled(score, 'Leonas'), '');
    submit(form);
    expect(error.textContent).toBe('Los puntos deben ser números enteros mayores o iguales que 0.');
    type(labelled(score, 'Leonas'), '-1');
    submit(form);
    expect(error.textContent).toBe('Los puntos deben ser números enteros mayores o iguales que 0.');
    expect(dialog.hasAttribute('open')).toBe(true);
  });

  it('el inicio de set guarda sus reglas y el saque', async () => {
    const { result, form, dialog } = open('Insertar', draftOf('set_start'));
    setChecked(labelled(dialog, 'Peñón'), true);
    type(labelled(dialog, 'Número de set'), '2');
    type(labelled(groupOf(dialog, 'Reglas'), 'Puntos'), '15');
    submit(form);
    expect(await result).toMatchObject({
      type: 'set_start',
      payload: { setNumber: 2, targetPoints: 15, serving: 'B' },
    });
  });

  it('un inicio de set imposible muestra todos los motivos', () => {
    const { form, dialog, error } = open('Insertar', draftOf('set_start'));
    type(labelled(groupOf(dialog, 'Reglas'), 'Tiempos muertos'), '1');
    type(labelled(groupOf(dialog, 'Tiempos muertos ya pedidos'), 'Leonas'), '2');
    submit(form);
    expect(error.textContent).toContain('no pueden superar el máximo del set (1)');
    expect(dialog.hasAttribute('open')).toBe(true);
  });

  it('un inicio de set con el set ya ganado no se guarda', () => {
    const { form, dialog, error } = open('Insertar', draftOf('set_start'));
    type(labelled(groupOf(dialog, 'Marcador inicial'), 'Leonas'), '30');
    submit(form);
    expect(error.textContent).toContain('ya estaría terminado');
  });

  it('«Final de set» y «Fin del partido» solo llevan el tiempo', async () => {
    const { result, form } = open('Insertar', [{ type: 'match_end', videoTimeMs: null, payload: {} }]);
    type(labelled(form, 'Tiempo del vídeo (vacío: pendiente)'), '1:00');
    submit(form);
    expect(await result).toEqual({ type: 'match_end', videoTimeMs: 60_000, payload: {} });
  });

  it('«Cancelar» y la señal cierran el diálogo sin devolver nada', async () => {
    const first = open('Editar evento', draftOf('point'));
    buttonNamed(first.form, 'Cancelar').click();
    expect(await first.result).toBeNull();
    expect(document.querySelector('dialog')).toBeNull();

    const second = open('Editar evento', draftOf('point'));
    controller.abort();
    expect(await second.result).toBeNull();
    expect(document.querySelector('dialog')).toBeNull();
  });
});
