// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import type { LiveMatch } from '../domain/live-match';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { DEFAULT_LIVE_OPTIONS, type LiveOptions } from '../storage/live-options';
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
