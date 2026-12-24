// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { createProject, defaultSetRules } from '../domain/create-project';
import type { InitialState, MatchRules, Project } from '../domain/project';
import { MemoryProjectRepository } from '../services/memory-repositories.testing';
import { ProjectStore } from '../services/project-store';
import { labelled, named, setChecked, type } from '../util/dom.testing';
import { createInitialStateForm, type InitialStateForm } from './initial-state-form';

let repository: MemoryProjectRepository;
let store: ProjectStore;
let form: InitialStateForm;
let onChange: Mock<() => void>;
let id: string;

async function mount(rules?: MatchRules, initialState?: Partial<InitialState>) {
  const base = createProject({ name: 'Final' });
  const project: Project = {
    ...base,
    teams: { A: { ...base.teams.A, name: 'Leonas' }, B: { ...base.teams.B, name: 'Peñón' } },
    ...(rules && { rules }),
    initialState: { ...base.initialState, ...initialState },
  };
  id = project.id;
  await store.add(project);
  onChange = vi.fn<() => void>();
  form = createInitialStateForm(store, onChange);
  document.body.append(form.node);
}

/** Los dos campos de un equipo bajo un título del recuadro («Marcador inicial», «Tiempos muertos ya pedidos»). */
function pair(heading: string) {
  const list = form.node.querySelector('.ios-list')!;
  const children = [...list.children];
  const start = children.findIndex((child) => child.classList.contains('ios-list__heading') && child.textContent === heading);
  if (start < 0) throw new Error(`No hay ningún bloque «${heading}»`);
  const [a, b] = children.slice(start + 1, start + 3).map((row) => row.querySelector('input')!);
  return { A: a!, B: b! };
}
const score = () => pair('Marcador inicial');
const timeouts = () => pair('Tiempos muertos ya pedidos');
const initial = () => store.state.project!.initialState;
const savedInitial = async () => {
  await store.flush();
  return (await repository.get(id))!.initialState;
};
const problems = () => [...form.node.querySelectorAll('.error span')].map((span) => span.textContent);
const setButton = (n: number) => labelled(form.node, String(n));
const previousHeading = () =>
  [...form.node.querySelectorAll<HTMLElement>('.ios-list__heading')].find((node) => node.textContent === 'Sets anteriores')!;
const resultRow = (label: string, team: 'Leonas' | 'Peñón') => named(form.node, `${label}, ${team}`);

beforeEach(() => {
  repository = new MemoryProjectRepository();
  store = new ProjectStore(repository);
});
afterEach(() => document.body.replaceChildren());

describe('Estado inicial: partido al mejor de 5', () => {
  beforeEach(() => mount());

  it('muestra el estado guardado: set 1, 0-0 y sin tiempos muertos', () => {
    expect(setButton(1).checked).toBe(true);
    expect(score().A.value).toBe('0');
    expect(score().B.value).toBe('0');
    expect(timeouts().A.value).toBe('0');
    expect(previousHeading().hidden).toBe(true);
    expect(form.valid()).toBe(true);
  });

  it('un marcador válido se guarda al momento, con el saque que había', async () => {
    store.update((project) => ({ ...project, initialState: { ...project.initialState, serving: 'B' } }));
    type(score().A, '7');
    type(score().B, '5');
    expect(initial()).toMatchObject({ score: { A: 7, B: 5 }, serving: 'B', setNumber: 1 });
    expect(await savedInitial()).toMatchObject({ score: { A: 7, B: 5 }, serving: 'B' });
    expect(form.valid()).toBe(true);
    expect(problems()).toEqual([]);
    expect(onChange).toHaveBeenCalled();
  });

  it('los tiempos muertos ya pedidos se guardan', async () => {
    type(timeouts().A, '1');
    type(timeouts().B, '2');
    expect((await savedInitial()).timeouts).toEqual({ A: 1, B: 2 });
  });

  it('más tiempos muertos que los permitidos no se guarda y marca los campos', async () => {
    type(timeouts().A, '3');
    expect(form.valid()).toBe(false);
    expect(initial().timeouts).toEqual({ A: 0, B: 0 });
    expect(await savedInitial()).toMatchObject({ timeouts: { A: 0, B: 0 } });
    expect(problems()[0]).toBe('Los cambios no se guardan hasta corregir esto:');
    expect(problems().length).toBeGreaterThan(1);
    expect(onChange).toHaveBeenCalled();
  });

  it('un campo vacío no se guarda y pide completar los números', () => {
    type(score().A, '');
    expect(form.valid()).toBe(false);
    expect(problems()).toContain('Completa con números todos los campos.');
    expect(score().A.ariaInvalid).toBe('true');
    expect(score().A.getAttribute('aria-describedby')).toBe('initial-state-error');
    expect(score().B.ariaInvalid).toBeNull();
    expect(initial().score).toEqual({ A: 0, B: 0 });
  });

  it('un marcador negativo no se guarda', () => {
    type(score().B, '-1');
    expect(form.valid()).toBe(false);
    expect(initial().score).toEqual({ A: 0, B: 0 });
  });

  it('corregir lo escrito quita el aviso y guarda', async () => {
    type(score().A, '');
    type(score().A, '12');
    expect(form.valid()).toBe(true);
    expect(problems()).toEqual([]);
    expect(score().A.ariaInvalid).toBeNull();
    expect(score().A.hasAttribute('aria-describedby')).toBe(false);
    expect((await savedInitial()).score).toEqual({ A: 12, B: 0 });
  });

  it('empezar en el set 3 pide los dos sets anteriores y no guarda hasta completarlos', async () => {
    setChecked(setButton(3), true);
    expect(previousHeading().hidden).toBe(false);
    expect(form.valid()).toBe(false);
    expect(problems()).toContain('Completa con números todos los campos.');
    expect(initial().setNumber).toBe(1);

    type(resultRow('Set 1', 'Leonas'), '25');
    type(resultRow('Set 1', 'Peñón'), '20');
    type(resultRow('Set 2', 'Leonas'), '18');
    expect(form.valid()).toBe(false);
    type(resultRow('Set 2', 'Peñón'), '25');

    expect(form.valid()).toBe(true);
    const expected = {
      setNumber: 3,
      previousSets: {
        kind: 'results',
        results: [
          { A: 25, B: 20 },
          { A: 18, B: 25 },
        ],
      },
    };
    expect(initial()).toMatchObject(expected);
    expect(await savedInitial()).toMatchObject(expected);
  });

  it('unos sets anteriores que no son un set terminado no se guardan', async () => {
    setChecked(setButton(2), true);
    type(resultRow('Set 1', 'Leonas'), '10');
    type(resultRow('Set 1', 'Peñón'), '8');
    expect(form.valid()).toBe(false);
    expect(initial().setNumber).toBe(1);
    expect(problems().length).toBeGreaterThan(1);
  });

  it('se pueden indicar solo los sets ganados por cada equipo', async () => {
    setChecked(setButton(3), true);
    setChecked(labelled(form.node, 'Solo cuántos ganó cada equipo'), true);
    type(named(form.node, 'Sets ganados, Leonas'), '1');
    type(named(form.node, 'Sets ganados, Peñón'), '1');
    expect(form.valid()).toBe(true);
    expect((await savedInitial()).previousSets).toEqual({ kind: 'won', won: { A: 1, B: 1 } });
  });

  it('volver al set 1 quita los sets anteriores', () => {
    setChecked(setButton(2), true);
    expect(previousHeading().hidden).toBe(false);
    setChecked(setButton(1), true);
    expect(previousHeading().hidden).toBe(true);
    expect(form.valid()).toBe(true);
    expect(initial().setNumber).toBe(1);
    expect(initial().previousSets).toEqual({ kind: 'results', results: [] });
  });

  it('enviar el formulario no recarga la página', () => {
    const event = new Event('submit', { cancelable: true });
    form.node.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});

describe('Estado inicial: rehacer los campos', () => {
  beforeEach(() => mount());

  it('sync rehace los campos si el estado cambió por otro camino', () => {
    store.update((project) => ({ ...project, initialState: { ...project.initialState, score: { A: 9, B: 4 } } }));
    expect(score().A.value).toBe('0');
    form.sync();
    expect(score().A.value).toBe('9');
    expect(score().B.value).toBe('4');
  });

  it('sync no toca lo que se está escribiendo si lo guardado es lo mismo', () => {
    type(score().A, '6');
    const input = score().A;
    form.sync();
    expect(score().A).toBe(input);
  });

  it('sync no cambia el saque: no es un campo del recuadro', () => {
    const input = score().A;
    store.update((project) => ({ ...project, initialState: { ...project.initialState, serving: 'B' } }));
    form.sync();
    expect(score().A).toBe(input);
  });

  it('reset deja lo escrito y no guardado como lo guardado', () => {
    type(score().A, '');
    expect(form.valid()).toBe(false);
    form.reset();
    expect(form.valid()).toBe(true);
    expect(score().A.value).toBe('0');
    expect(problems()).toEqual([]);
  });
});

describe('Estado inicial: amistoso', () => {
  beforeEach(() => mount({ bestOf: 'friendly', sets: defaultSetRules('friendly') }));

  it('el número de set se escribe, de 1 a 99', async () => {
    type(labelled(form.node, 'Empieza en el set'), '4');
    expect(previousHeading().hidden).toBe(false);
    for (const [set, a, b] of [[1, 25, 10], [2, 25, 11], [3, 12, 25]] as const) {
      type(resultRow(`Set ${set}`, 'Leonas'), String(a));
      type(resultRow(`Set ${set}`, 'Peñón'), String(b));
    }
    expect(form.valid()).toBe(true);
    expect((await savedInitial()).setNumber).toBe(4);
    expect((await savedInitial()).previousSets).toMatchObject({ kind: 'results' });
  });

  it('no admite un número de set fuera de rango', () => {
    const input = labelled(form.node, 'Empieza en el set');
    type(input, '0');
    expect(form.valid()).toBe(false);
    expect(problems()).toContain('El número de set debe estar entre 1 y 99.');
    expect(initial().setNumber).toBe(1);
    type(input, '100');
    expect(form.valid()).toBe(false);
    expect(initial().setNumber).toBe(1);
    type(input, '');
    expect(form.valid()).toBe(false);
    expect(problems()).toContain('Completa con números todos los campos.');
    type(input, '1');
    expect(form.valid()).toBe(true);
  });
});
