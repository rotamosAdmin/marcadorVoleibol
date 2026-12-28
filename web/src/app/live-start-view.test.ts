// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { viewLiveMatch, type LiveMatch } from '../domain/live-match';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { DEFAULT_LIVE_OPTIONS, type LiveOptions } from '../storage/live-options';
import { groupOf, labelled, named, setChecked, type } from '../util/dom.testing';
import { createLiveStartView } from './live-start-view';

let stored: LiveOptions = DEFAULT_LIVE_OPTIONS;
const controller = new AbortController();

afterEach(() => {
  stored = DEFAULT_LIVE_OPTIONS;
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function open() {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const live = new MemoryLiveMatchRepository();
  const view = createLiveStartView(live, { load: () => stored, save: (next) => (stored = next) }, controller.signal);
  document.body.replaceChildren(view);
  await settle();
  const rotation = () => view.querySelector<HTMLInputElement>('input[name="rotation"]:checked')!.value;
  const submit = async (): Promise<LiveMatch> => {
    view.querySelector('form')!.requestSubmit();
    await settle();
    return (await live.list())[0]!;
  };
  return { view, rotation, submit };
}

it('la primera vez propone la rotación del local', async () => {
  const { rotation, submit } = await open();
  expect(rotation()).toBe('A');
  expect((await submit()).rotation).toEqual({ team: 'A' });
});

it.each([
  { value: 'B', rotation: { team: 'B' }, remembered: 'B' },
  { value: 'none', rotation: undefined, remembered: null },
])('con «$value» crea el partido así y la siguiente vez lo propone', async ({ value, rotation, remembered }) => {
  const { view, submit } = await open();
  view.querySelector<HTMLInputElement>(`input[name="rotation"][value="${value}"]`)!.click();
  expect((await submit()).rotation).toEqual(rotation);
  expect(stored).toEqual({ ...DEFAULT_LIVE_OPTIONS, rotationTeam: remembered });
  expect((await open()).rotation()).toBe(value);
});

const TOGGLE = 'El partido ya ha empezado';
const setButton = (view: HTMLElement, set: number) =>
  view.querySelector<HTMLInputElement>(`input[name="live-set"][value="${set}"]`);
const chooseFormat = (view: HTMLElement, value: string) =>
  view.querySelector<HTMLInputElement>(`input[name="best-of"][value="${value}"]`)!.click();
const score = (view: HTMLElement, label: string, local: string, visitor: string) => {
  type(named(view, `${label}, Local`), local);
  type(named(view, `${label}, Visitante`), visitor);
};
const problems = (view: HTMLElement) =>
  [...view.querySelectorAll('.started-match .error span')].map((span) => span.textContent);
const invalid = (view: HTMLElement) =>
  [...view.querySelectorAll('[aria-invalid="true"]')].map(
    (node) => node.getAttribute('aria-label') ?? node.querySelector('legend')?.textContent,
  );
const openStarted = async () => {
  const opened = await open();
  setChecked(labelled(opened.view, TOGGLE), true);
  return opened;
};

it('apagado no pide nada más y el partido empieza en el set 1 a 0-0', async () => {
  const { view, submit } = await open();
  expect(view.querySelector<HTMLElement>('.started-match')!.hidden).toBe(true);
  expect(groupOf(view, 'Saca primero')).toBeTruthy();
  expect(await submit()).not.toHaveProperty('initialState');
});

it('encendido, empieza en el set, los puntos, el saque y los tiempos muertos indicados', async () => {
  const { view, submit } = await openStarted();
  groupOf(view, 'Saca ahora').querySelector<HTMLInputElement>('input[value="B"]')!.click();
  score(view, 'Puntos', '13', '10');
  type(named(view, 'Tiempos muertos ya pedidos, Local'), '1');
  const match = await submit();
  expect(match).toMatchObject({
    firstServe: 'B',
    initialState: { setNumber: 1, score: { A: 13, B: 10 }, serving: 'B', timeouts: { A: 1, B: 0 } },
  });
  expect(viewLiveMatch(match).state.set).toMatchObject({ score: { A: 13, B: 10 }, serving: 'B' });
});

it('en el tercer set, con los resultados de los anteriores', async () => {
  const { view, submit } = await openStarted();
  setButton(view, 3)!.click();
  score(view, 'Puntos', '4', '6');
  score(view, 'Set 1', '25', '20');
  score(view, 'Set 2', '22', '25');
  expect(viewLiveMatch(await submit()).state).toMatchObject({
    setsWon: { A: 1, B: 1 },
    set: { setNumber: 3, score: { A: 4, B: 6 } },
  });
});

it('sin saber los puntos de los anteriores, basta con cuántos ganó cada equipo', async () => {
  const { view, submit } = await openStarted();
  setButton(view, 3)!.click();
  setChecked(labelled(view, 'Solo cuántos ganó cada equipo'), true);
  score(view, 'Sets ganados', '1', '1');
  expect((await submit()).initialState!.previousSets).toEqual({ kind: 'won', won: { A: 1, B: 1 } });
});

it('apagarla después de rellenarla no tiene en cuenta lo escrito', async () => {
  const { view, submit } = await openStarted();
  score(view, 'Puntos', '13', '10');
  setChecked(labelled(view, TOGGLE), false);
  expect(groupOf(view, 'Saca primero')).toBeTruthy();
  expect(await submit()).not.toHaveProperty('initialState');
});

it('un set ya ganado no empieza: dice el motivo, marca los puntos y enfoca el primero', async () => {
  const { view, submit } = await openStarted();
  score(view, 'Puntos', '25', '20');
  expect(problems(view)).toEqual([]);
  expect(await submit()).toBeUndefined();
  expect(problems(view)).toEqual(['Con un marcador inicial de 25-20 el set ya estaría terminado.']);
  expect(invalid(view)).toEqual(['Puntos, Local', 'Puntos, Visitante']);
  expect(document.activeElement).toBe(named(view, 'Puntos, Local'));
  expect(document.activeElement!.getAttribute('aria-describedby')).toBe(view.querySelector('.started-match .error')!.id);
  score(view, 'Puntos', '24', '20');
  expect([problems(view), invalid(view)]).toEqual([[], []]);
  expect(await submit()).toBeDefined();
});

it('un partido ya decidido solo se puede empezar con «Jugar todos los sets»', async () => {
  const { view, submit } = await openStarted();
  chooseFormat(view, '3');
  setButton(view, 3)!.click();
  score(view, 'Set 1', '25', '20');
  score(view, 'Set 2', '25', '18');
  expect(await submit()).toBeUndefined();
  expect(problems(view)[0]).toContain('ya estaría terminado');
  expect(invalid(view)).toHaveLength(4);
  setChecked(labelled(view, 'Jugar todos los sets'), true);
  expect(await submit()).toMatchObject({ initialState: { setNumber: 3 } });
});

it('si faltan los puntos de un set anterior, pide los puntos o los sets ganados', async () => {
  const { view, submit } = await openStarted();
  setButton(view, 2)!.click();
  expect(await submit()).toBeUndefined();
  expect(problems(view)).toEqual(['Indica los puntos de los sets anteriores o solo cuántos ganó cada equipo.']);
  expect(document.activeElement).toBe(named(view, 'Set 1, Local'));
});

it('al cambiar a un formato sin el set elegido, avisa y no empieza hasta elegir otro', async () => {
  const { view, submit } = await openStarted();
  setButton(view, 5)!.click();
  for (const set of [1, 2]) score(view, `Set ${set}`, set === 1 ? '25' : '20', set === 1 ? '20' : '25');
  chooseFormat(view, '3');
  expect(problems(view)).toEqual(['El número de set debe estar entre 1 y 3.']);
  expect(invalid(view)).toEqual(['Set en juego']);
  expect(await submit()).toBeUndefined();
  expect(document.activeElement).toBe(setButton(view, 1));
  setButton(view, 3)!.click();
  // Lo escrito de los sets que siguen existiendo se conserva.
  expect(await submit()).toMatchObject({ initialState: { setNumber: 3, previousSets: { kind: 'results' } } });
});

it('en un amistoso el set se escribe y el anterior puede haber acabado en empate', async () => {
  const { view, submit } = await openStarted();
  chooseFormat(view, 'friendly');
  type(labelled(view, 'Set en juego'), '2');
  score(view, 'Set 1', '20', '20');
  expect(viewLiveMatch(await submit()).results).toEqual([{ score: { A: 20, B: 20 }, winner: null }]);
});

it('los campos llevan el nombre que se escribe para cada equipo, sin perder los puntos', async () => {
  const { view } = await openStarted();
  score(view, 'Puntos', '7', '5');
  type(labelled(view, 'Nombre del equipo local'), 'Marea');
  expect(named(view, 'Puntos, Marea').value).toBe('7');
});
