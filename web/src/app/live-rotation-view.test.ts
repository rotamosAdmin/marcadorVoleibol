// @vitest-environment jsdom
// La rotación en la pantalla de anotar: las ventanas de los dorsales y del campo.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  closeSet,
  createLiveMatch,
  loseControl,
  scorePoint,
  viewLiveMatch,
  withReadCode,
  type LiveMatch,
  type NewLiveMatch,
} from '../domain/live-match';
import { currentLineup, putLineup, rotationTeam } from '../domain/live-rotation';
import { LINEUP } from '../domain/match-log.testing';
import type { LiveCloudClient } from '../services/live-cloud-client';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { DEFAULT_LIVE_OPTIONS, type LiveOptions } from '../storage/live-options';
import { createLiveView } from './live-view';

let stored: LiveOptions = DEFAULT_LIVE_OPTIONS;
const controllers: AbortController[] = [];
Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });
Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true });
// jsdom no abre diálogos; el evento `close` llega después, como en el navegador.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  queueMicrotask(() => this.dispatchEvent(new Event('close')));
};

beforeEach(() => {
  stored = DEFAULT_LIVE_OPTIONS;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('No se debe llamar a la red')));
});

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const start = (over: Partial<NewLiveMatch> = {}): LiveMatch =>
  withReadCode(
    createLiveMatch({
      teams: { A: { name: 'Marea', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
      rotation: { team: 'A' },
      ...over,
    }),
    'K7M4QX',
  );
const winSet = (match: LiveMatch): LiveMatch => {
  let won = match;
  for (let point = 0; point < 25; point++) won = scorePoint(won, 'A');
  return closeSet(won);
};

/** Deja pasar un repaso de las cuentas atrás (250 ms). */
const settle = () => vi.advanceTimersByTimeAsync(300);

async function open(match: LiveMatch) {
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const controller = new AbortController();
  controllers.push(controller);
  const never = () => new Promise(() => undefined);
  const cloud = { create: never, send: never } as unknown as LiveCloudClient;
  const view = createLiveView(
    live,
    { load: () => 'light', save: () => undefined },
    { load: () => stored, save: (next) => (stored = next) },
    match.id,
    match.cloud.editKey,
    controller.signal,
    cloud,
  );
  document.body.replaceChildren(view);
  await settle();
  const saved = async () => (await live.get(match.id))!;
  return { view, saved };
}

const lineupWindow = () => document.querySelector<HTMLDialogElement>('.lineup-dialog');
const rotationWindow = () => document.querySelector<HTMLDialogElement>('.rotation-dialog');
const buttonWith = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('button')].find((button) => (button.ariaLabel ?? button.textContent) === text)!;
const press = async (root: ParentNode, text: string) => {
  buttonWith(root, text).click();
  await settle();
};
const inputWith = (label: string) =>
  [...lineupWindow()!.querySelectorAll('input')].find((input) => input.ariaLabel === label)!;
const write = (label: string, value: string) => {
  const input = inputWith(label);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const writePositions = (numbers: readonly (number | string)[]) =>
  numbers.forEach((number, index) => write(`Posición ${index + 1}`, String(number)));
const written = () => [1, 2, 3, 4, 5, 6].map((position) => inputWith(`Posición ${position}`).value);
const problem = () => lineupWindow()!.querySelector('.error')!.textContent;
const rotationButton = (view: HTMLElement, team = 0) =>
  view.querySelectorAll<HTMLButtonElement>('.live-rotation')[team]!;
/** Los dorsales del campo en el orden en que se ven: 4, 3, 2 y 5, 6, 1. */
const court = () =>
  [...rotationWindow()!.querySelectorAll('.court-cell')].map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim());
const points = (view: HTMLElement) => [...view.querySelectorAll('.live-points')].map((node) => node.textContent);

it('un partido recién creado pide los dorsales, y «Empezar set» los registra', async () => {
  const { view, saved } = await open(start());
  expect(written()).toEqual(['', '', '', '', '', '']);
  expect([...lineupWindow()!.querySelectorAll('.lineup-cell input')].map((input) => input.ariaLabel)).toEqual(
    [4, 3, 2, 5, 6, 1].map((position) => `Posición ${position}`),
  );
  writePositions(LINEUP.positions);
  write('Dorsal del líbero', '1');
  for (const number of LINEUP.liberoFor) inputWith(`El ${number}`).click();
  await press(lineupWindow()!, 'Empezar set');
  expect(lineupWindow()).toBeNull();
  expect(currentLineup(await saved(), 'A')).toEqual(LINEUP);
  expect(rotationButton(view).hidden).toBe(false);
  expect(rotationButton(view, 1).hidden).toBe(true);
});

it('explica qué falta y no guarda', async () => {
  const { saved } = await open(start());
  const submit = () => press(lineupWindow()!, 'Empezar set');
  writePositions([14, 7, 12, 10, 9, '']);
  await submit();
  expect(problem()).toBe('Falta un dorsal.');
  expect(inputWith('Posición 6').ariaInvalid).toBe('true');
  write('Posición 6', '7');
  await submit();
  expect(problem()).toBe('El 7 está repetido.');
  expect(inputWith('Posición 2').ariaInvalid).toBe('true');
  expect(inputWith('Posición 1').ariaInvalid).toBeNull();
  write('Posición 6', '3a');
  await submit();
  expect(problem()).toBe('Los dorsales deben ser números enteros entre 0 y 99.');
  write('Posición 6', '3');
  write('Dorsal del líbero', '1');
  await submit();
  expect(problem()).toBe('Indica por quién entra el líbero.');
  inputWith('El 14').click();
  inputWith('El 7').click();
  await submit();
  expect(problem()).toContain('posiciones opuestas');
  expect((await saved()).events).toHaveLength(1);
});

it('cerrada sin rellenar no vuelve a salir sola, y «Rotación» la abre con el set empezado', async () => {
  const { view, saved } = await open(start());
  await press(lineupWindow()!, 'Cerrar');
  expect(lineupWindow()).toBeNull();
  view.querySelector<HTMLButtonElement>('.live-score')!.click();
  await settle();
  expect(lineupWindow()).toBeNull();
  rotationButton(view).click();
  writePositions(LINEUP.positions);
  await press(lineupWindow()!, 'Guardar');
  const match = await saved();
  expect(currentLineup(match, 'A')?.positions).toEqual(LINEUP.positions);
  expect(viewLiveMatch(match).state.set?.score).toEqual({ A: 1, B: 0 });
});

it('«Sin rotación» la quita del partido y se recuerda para el siguiente', async () => {
  const { view, saved } = await open(start());
  await press(lineupWindow()!, 'Sin rotación');
  expect(lineupWindow()).toBeNull();
  expect(rotationButton(view).hidden).toBe(true);
  expect(rotationTeam(await saved())).toBeNull();
  expect(stored.rotationTeam).toBeNull();
});

it.each([3, 'friendly'] as const)('tras el descanso propone los del set anterior y empieza el set (%s)', async (bestOf) => {
  const { view, saved } = await open(winSet(putLineup(start({ bestOf }), 'A', LINEUP)));
  // Primero el descanso; la ventana espera a que se cierre.
  expect(view.querySelector<HTMLDialogElement>('.live-break')!.open).toBe(true);
  expect(lineupWindow()).toBeNull();
  view.querySelector<HTMLDialogElement>('.live-break')!.close();
  await settle();
  expect(lineupWindow()!.textContent).toContain('Dorsales · set 2');
  expect(written()).toEqual(LINEUP.positions.map(String));
  expect(inputWith('El 12').checked).toBe(true);
  await press(lineupWindow()!, 'Empezar set');
  expect(viewLiveMatch(await saved()).state.set).toMatchObject({ setNumber: 2, serving: 'B' });
  await press(view, 'Deshacer');
  expect(viewLiveMatch(await saved()).phase).toBe('between_sets');
  expect(lineupWindow()).toBeNull();
});

it('sale también al acabar la cuenta atrás del descanso', async () => {
  const { view } = await open(winSet(start()));
  await vi.advanceTimersByTimeAsync(180_000);
  expect(view.querySelector<HTMLDialogElement>('.live-break')!.open).toBe(false);
  expect(lineupWindow()).not.toBeNull();
});

it('con el control en otro dispositivo no se pide nada', async () => {
  const match = loseControl(start());
  const live = new MemoryLiveMatchRepository();
  await live.save(match);
  const controller = new AbortController();
  controllers.push(controller);
  const view = createLiveView(
    live,
    { load: () => 'light', save: () => undefined },
    { load: () => stored, save: () => undefined },
    match.id,
    null,
    controller.signal,
    {} as LiveCloudClient,
  );
  document.body.replaceChildren(view);
  await settle();
  expect(view.querySelector('.live-lost')).not.toBeNull();
  expect(lineupWindow()).toBeNull();
  expect(rotationButton(view).disabled).toBe(true);
});

it('«Rotación» enseña el campo con quien saca y el líbero, y se cierra sin sumar', async () => {
  const { view } = await open(putLineup(start(), 'A', LINEUP));
  rotationButton(view).click();
  expect(court()).toEqual([
    'Posición 4: 10.',
    'Posición 3: 12.',
    'Posición 2: 7.',
    'Posición 5: 9.',
    'Posición 6: 1L, líbero.',
    'Posición 1: 14, al saque.',
  ]);
  // Un clic en el propio diálogo es fuera de su caja.
  rotationWindow()!.click();
  await settle();
  expect(rotationWindow()).toBeNull();
  rotationButton(view).click();
  rotationWindow()!.querySelector<HTMLElement>('.rotation-box')!.click();
  await settle();
  expect(rotationWindow()).not.toBeNull();
  await press(rotationWindow()!, 'Cerrar');
  expect(rotationWindow()).toBeNull();
  expect(points(view)).toEqual(['0', '0']);
});

it('si recibe, no se destaca a nadie al saque', async () => {
  const { view } = await open(scorePoint(putLineup(start(), 'A', LINEUP), 'B'));
  rotationButton(view).click();
  expect(rotationWindow()!.querySelector('.court-cell--serving')).toBeNull();
});

it('«Rotar» y «Atrás» corrigen sin cerrar la ventana ni cambiar el marcador', async () => {
  const { view, saved } = await open(putLineup(start(), 'A', LINEUP));
  rotationButton(view).click();
  await press(rotationWindow()!, 'Rotar');
  expect(court().at(-1)).toBe('Posición 1: 7, al saque.');
  await press(rotationWindow()!, 'Atrás');
  await press(rotationWindow()!, 'Atrás');
  expect(currentLineup(await saved(), 'A')?.positions).toEqual([3, 14, 7, 12, 10, 9]);
  expect(points(view)).toEqual(['0', '0']);
});

it('«Editar dorsales» abre los que hay y guarda la corrección', async () => {
  const { view, saved } = await open(putLineup(start(), 'A', LINEUP));
  rotationButton(view).click();
  await press(rotationWindow()!, 'Editar dorsales');
  expect(rotationWindow()).toBeNull();
  expect(written()).toEqual(LINEUP.positions.map(String));
  expect(buttonWith(lineupWindow()!, 'Sin rotación')).toBeUndefined();
  write('Posición 1', '15');
  await press(lineupWindow()!, 'Guardar');
  expect(currentLineup(await saved(), 'A')?.positions[0]).toBe(15);
});

it('tocar un dorsal registra un cambio, escrito o entre los ya usados', async () => {
  const { view, saved } = await open(putLineup(start(), 'A', LINEUP));
  rotationButton(view).click();
  const touch = (position: string) => {
    [...rotationWindow()!.querySelectorAll<HTMLButtonElement>('.court-cell')]
      .find((cell) => cell.textContent!.startsWith(`Posición ${position}`))!
      .click();
  };
  const other = (value: string) => {
    rotationWindow()!.querySelector('input')!.value = value;
    return press(rotationWindow()!, 'Cambiar');
  };
  const reason = () => rotationWindow()!.querySelector('.rotation-problem')!.textContent;
  touch('2');
  await other('14');
  expect(reason()).toBe('El 14 ya está en el campo.');
  await other('1');
  expect(reason()).toBe('El 1 es el líbero.');
  await other('');
  expect(reason()).toContain('número entero');
  await other('5');
  expect(court()[2]).toBe('Posición 2: 5.');
  touch('2');
  await press(rotationWindow()!, 'Entra el 7');
  expect(currentLineup(await saved(), 'A')?.positions).toEqual(LINEUP.positions);
  expect((await saved()).events.filter(({ type }) => type === 'substitution')).toHaveLength(2);
});

it('tocar al líbero cambia a quien sustituye', async () => {
  const { view, saved } = await open(putLineup(start(), 'A', LINEUP));
  rotationButton(view).click();
  rotationWindow()!.querySelectorAll<HTMLButtonElement>('.court-cell')[4]!.click();
  expect(rotationWindow()!.textContent).toContain('El líbero está por el 3: el cambio es del 3.');
  rotationWindow()!.querySelector('input')!.value = '8';
  await press(rotationWindow()!, 'Cambiar');
  expect(currentLineup(await saved(), 'A')).toMatchObject({ liberoFor: [12, 8] });
  expect(court()[4]).toBe('Posición 6: 1L, líbero.');
});

it('«Siempre visible» muestra el campo en la tarjeta y abre la misma ventana', async () => {
  stored = { ...DEFAULT_LIVE_OPTIONS, rotationView: 'always' };
  const { view } = await open(putLineup(start(), 'A', LINEUP));
  const button = rotationButton(view);
  expect(button.querySelectorAll('.court-cell')).toHaveLength(6);
  expect(button.textContent).toContain('Posición 1: 14, al saque');
  view.querySelectorAll<HTMLButtonElement>('.live-score')[1]!.click();
  view.querySelectorAll<HTMLButtonElement>('.live-score')[0]!.click();
  expect(button.textContent).toContain('Posición 1: 7, al saque');
  button.click();
  expect(rotationWindow()).not.toBeNull();
});

/** Elige en los ajustes y guarda. */
const changeSettings = async (view: HTMLElement, ...values: [name: string, value: string][]) => {
  view.querySelector<HTMLButtonElement>('.live-settings-button')!.click();
  for (const [name, value] of values) {
    document.querySelector<HTMLInputElement>(`.live-settings input[name="${name}"][value="${value}"]`)!.click();
  }
  await press(document.querySelector('.live-settings')!, 'Guardar');
};

it('un partido de antes sigue sin rotación y se activa en los ajustes', async () => {
  const { rotation, ...older } = start();
  expect(rotation).toBeDefined();
  const { view, saved } = await open(older);
  expect(lineupWindow()).toBeNull();
  expect(rotationButton(view).hidden).toBe(true);
  await changeSettings(view);
  expect(stored).toEqual(DEFAULT_LIVE_OPTIONS);
  expect(rotationTeam(await saved())).toBeNull();
  await changeSettings(view, ['live-rotation-view', 'always'], ['live-rotation-team', 'B']);
  expect(stored).toEqual({ ...DEFAULT_LIVE_OPTIONS, rotationView: 'always', rotationTeam: 'B' });
  const match = await saved();
  expect(rotationTeam(match)).toBe('B');
  expect(match.revision).toBe(older.revision);
  expect(lineupWindow()!.textContent).toContain('Ugao');
});

it('«No» quita el botón y conserva lo registrado', async () => {
  const { view, saved } = await open(putLineup(start(), 'A', LINEUP));
  await changeSettings(view, ['live-rotation-view', 'none']);
  expect(rotationButton(view).hidden).toBe(true);
  expect(lineupWindow()).toBeNull();
  const match = await saved();
  expect(rotationTeam(match)).toBeNull();
  expect(currentLineup(match, 'A')).toEqual(LINEUP);
});
