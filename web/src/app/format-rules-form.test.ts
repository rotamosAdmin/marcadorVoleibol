// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createProject, defaultSetRules } from '../domain/create-project';
import type { InitialState, MatchRules, Project } from '../domain/project';
import { MemoryProjectRepository } from '../services/memory-repositories.testing';
import { ProjectStore } from '../services/project-store';
import { labelled, type } from '../util/dom.testing';
import { createFormatRules } from './format-rules-form';

const NORMAL = 'Puntos set normal';
const LAST = 'Puntos último set';
const LEAD = 'Diferencia puntos para ganar set';
const TIMEOUTS = 'Número tiempos muertos';
const OFFICIAL = 'Según reglas oficiales';
const ALL_SETS = 'Jugar todos los sets';

let repository: MemoryProjectRepository;
let store: ProjectStore;
let form: ReturnType<typeof createFormatRules>;
let host: HTMLElement;
let id: string;

/** Monta el recuadro con un proyecto con esas reglas (y, si se indica, ese estado inicial). */
async function mount(rules?: MatchRules, initialState?: Partial<InitialState>) {
  const base = createProject({ name: 'Final' });
  const project: Project = {
    ...base,
    ...(rules && { rules }),
    initialState: { ...base.initialState, ...initialState },
  };
  id = project.id;
  await store.add(project);
  form = createFormatRules(store);
  host = document.createElement('div');
  host.append(...form.rows, form.error);
  document.body.append(host);
}

const field = (label: string) => labelled(host, label);
const rules = () => store.state.project!.rules;
/** Lo que hay guardado en el repositorio, no solo en pantalla. */
const savedRules = async () => {
  await store.flush();
  return (await repository.get(id))!.rules;
};
const problems = () => [...form.error.querySelectorAll('span')].map((span) => span.textContent);

beforeEach(() => {
  repository = new MemoryProjectRepository();
  store = new ProjectStore(repository);
});
afterEach(() => document.body.replaceChildren());

describe('Formato: según reglas oficiales', () => {
  it('con las reglas oficiales, muestra el texto y oculta los campos', async () => {
    await mount();
    expect(field(OFFICIAL).checked).toBe(true);
    expect(host.textContent).toContain('Sets a 25 puntos, salvo el último, a 15');
    expect(field(NORMAL).closest('label')!.hidden).toBe(true);
  });

  it('desmarcarlo enseña los campos con lo guardado y no cambia nada', async () => {
    await mount();
    const before = rules();
    field(OFFICIAL).click();
    expect(field(OFFICIAL).checked).toBe(false);
    expect(field(NORMAL).value).toBe('25');
    expect(field(LAST).value).toBe('15');
    expect(field(LEAD).value).toBe('2');
    expect(field(TIMEOUTS).value).toBe('2');
    expect(field(NORMAL).closest('label')!.hidden).toBe(false);
    expect(rules()).toBe(before);
  });

  it('marcarlo de nuevo restablece las reglas del formato', async () => {
    await mount({ bestOf: 5, sets: defaultSetRules(5).map((set) => ({ ...set, targetPoints: 21 })) });
    expect(field(OFFICIAL).checked).toBe(false);
    field(OFFICIAL).click();
    expect(rules()).toEqual({ bestOf: 5, sets: defaultSetRules(5) });
    expect(await savedRules()).toEqual({ bestOf: 5, sets: defaultSetRules(5) });
    expect(field(NORMAL).closest('label')!.hidden).toBe(true);
  });
});

describe('Formato: reglas propias', () => {
  beforeEach(async () => {
    await mount();
    field(OFFICIAL).click();
  });

  it('guarda cada cambio válido al momento: normal y último set por separado', async () => {
    type(field(NORMAL), '21');
    type(field(LAST), '11');
    type(field(LEAD), '3');
    type(field(TIMEOUTS), '1');
    const expected = [21, 21, 21, 21, 11].map((targetPoints) => ({ targetPoints, minLead: 3, maxTimeouts: 1 }));
    expect(rules().sets).toEqual(expected);
    expect((await savedRules()).sets).toEqual(expected);
    expect(form.error.textContent).toBe('');
  });

  it('un valor que no vale no se guarda y avisa en el campo', async () => {
    const before = await savedRules();
    type(field(NORMAL), '0');
    expect(rules()).toEqual(before);
    expect(await savedRules()).toEqual(before);
    expect(problems()).toEqual([
      'Los cambios no se guardan hasta corregir esto:',
      'Los puntos de un set normal debe ser un número entero mayor o igual que 1.',
    ]);
    expect(field(NORMAL).ariaInvalid).toBe('true');
    expect(field(NORMAL).getAttribute('aria-describedby')).toBe(form.error.id);
    expect(field(LAST).ariaInvalid).toBeNull();
  });

  it('un campo vacío no se guarda y pide completar los números', async () => {
    const before = rules();
    type(field(LEAD), '');
    expect(rules()).toBe(before);
    expect(problems()).toContain('Completa con números todos los campos.');
    expect(field(LEAD).ariaInvalid).toBe('true');
  });

  it('los tiempos muertos solo van de 0 a 5', async () => {
    type(field(TIMEOUTS), '6');
    expect(problems()).toContain('Los tiempos muertos deben ser un número entero entre 0 y 5.');
    expect(rules().sets[0]!.maxTimeouts).toBe(2);
    type(field(TIMEOUTS), '0');
    expect(rules().sets[0]!.maxTimeouts).toBe(0);
    expect(form.error.textContent).toBe('');
    expect(field(TIMEOUTS).ariaInvalid).toBeNull();
  });

  it('corregir el valor quita el aviso y guarda', async () => {
    type(field(NORMAL), '-3');
    expect(field(NORMAL).ariaInvalid).toBe('true');
    type(field(NORMAL), '15');
    expect(form.error.textContent).toBe('');
    expect(field(NORMAL).ariaInvalid).toBeNull();
    expect(field(NORMAL).hasAttribute('aria-describedby')).toBe(false);
    expect(rules().sets[0]!.targetPoints).toBe(15);
  });

  it('«Jugar todos los sets» se guarda con las reglas', async () => {
    setSwitch(ALL_SETS, true);
    expect(rules().playAllSets).toBe(true);
    expect((await savedRules()).playAllSets).toBe(true);
    setSwitch(ALL_SETS, false);
    expect(rules()).not.toHaveProperty('playAllSets');
  });

  it('desmarcar lo escrito y marcar las oficiales deshace las reglas propias', async () => {
    type(field(NORMAL), '21');
    field(OFFICIAL).click();
    expect(rules()).toEqual({ bestOf: 5, sets: defaultSetRules(5) });
  });
});

describe('Formato: avisos que impiden el cambio', () => {
  it('no deja dejar de jugar todos los sets si el partido ya tiene ganador', async () => {
    await mount(
      { bestOf: 3, sets: defaultSetRules(3), playAllSets: true },
      {
        setNumber: 3,
        previousSets: {
          kind: 'results',
          results: [
            { A: 25, B: 10 },
            { A: 25, B: 12 },
          ],
        },
      },
    );
    expect(field(OFFICIAL).checked).toBe(false);
    const before = rules();
    setSwitch(ALL_SETS, false);
    // La casilla vuelve a su sitio y no se guarda nada.
    expect(field(ALL_SETS).checked).toBe(true);
    expect(rules()).toBe(before);
    expect(problems()).toEqual(['El partido ya tiene ganador: no se puede dejar de jugar todos los sets.']);
  });

  it('marcar las oficiales con el partido ganado y «jugar todos» activo se rechaza', async () => {
    await mount(
      { bestOf: 3, sets: defaultSetRules(3), playAllSets: true },
      {
        setNumber: 3,
        previousSets: {
          kind: 'results',
          results: [
            { A: 25, B: 10 },
            { A: 25, B: 12 },
          ],
        },
      },
    );
    field(OFFICIAL).click();
    expect(field(OFFICIAL).checked).toBe(false);
    expect(rules().playAllSets).toBe(true);
    expect(problems()[0]).toContain('El partido ya tiene ganador');
  });

  it('rechaza unas reglas con las que el estado inicial ya no vale', async () => {
    await mount(undefined, { score: { A: 20, B: 18 } });
    field(OFFICIAL).click();
    const before = rules();
    type(field(NORMAL), '15');
    expect(rules()).toBe(before);
    expect(problems()[0]).toMatch(/Ajústalo antes en Sets\.$/);
  });
});

describe('Formato: amistoso', () => {
  beforeEach(async () => {
    await mount({ bestOf: 'friendly', sets: defaultSetRules('friendly') });
    field(OFFICIAL).click();
  });

  it('no tiene último set ni «jugar todos los sets»', () => {
    expect(field(LAST).closest('label')!.hidden).toBe(true);
    expect(field(ALL_SETS).closest('label')!.hidden).toBe(true);
    expect(field(NORMAL).closest('label')!.hidden).toBe(false);
  });

  it('guarda una sola regla común para todos los sets', async () => {
    type(field(NORMAL), '21');
    expect(rules()).toEqual({ bestOf: 'friendly', sets: [{ targetPoints: 21, minLead: 2, maxTimeouts: 2 }] });
    expect(await savedRules()).toEqual(rules());
  });

  it('el último set vacío no impide guardar: no se usa', () => {
    type(field(LAST), '');
    type(field(LEAD), '3');
    expect(rules().sets[0]!.minLead).toBe(3);
    expect(form.error.textContent).toBe('');
  });
});

describe('Formato: refresh', () => {
  it('pone los campos al día con el formato guardado', async () => {
    await mount();
    store.update((project) => ({
      ...project,
      rules: { bestOf: 3, sets: defaultSetRules(3).map((set) => ({ ...set, targetPoints: 20 })) },
    }));
    form.refresh();
    expect(field(OFFICIAL).checked).toBe(false);
    expect(field(NORMAL).value).toBe('20');
    expect(field(LAST).value).toBe('20');
  });
});

/** Cambia un interruptor como lo hace una persona: con un clic. */
function setSwitch(label: string, checked: boolean) {
  const control = field(label);
  if (control.checked !== checked) control.click();
}
