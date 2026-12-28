// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createLiveMatch, markGone, scorePoint, withReadCode, type LiveMatch } from '../domain/live-match';
import type { CheckResult, LiveCloudClient } from '../services/live-cloud-client';
import { MemoryLiveMatchRepository } from '../services/memory-repositories.testing';
import { createLiveMatchList, shortDate } from './live-match-list';

vi.mock('../components/confirm-dialog', () => ({ confirmDialog: vi.fn(async () => true) }));
vi.mock('../services/text-measurer', () => ({ loadTextMeasurer: async () => undefined }));

const controllers: AbortController[] = [];

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.abort());
});

const match = (A: string, createdAt: string, updatedAt = createdAt): LiveMatch => ({
  ...withReadCode(
    createLiveMatch(
      { teams: { A: { name: A, color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } }, bestOf: 3, firstServe: 'A' },
      new Date(createdAt),
    ),
    `C${A.slice(0, 5).toUpperCase().padEnd(5, 'X')}`,
  ),
  updatedAt,
});

async function open(matches: LiveMatch[], answer: (id: string) => CheckResult['kind'] = () => 'exists') {
  const live = new MemoryLiveMatchRepository();
  for (const item of matches) await live.save(item);
  const checked: string[] = [];
  const cloud = {
    checkMatch: async (id: string) => {
      checked.push(id);
      return { kind: answer(id) };
    },
    deleteMatch: async () => {
      throw new Error('No se debe borrar de la nube');
    },
    readSummary: async () => {
      throw new Error('No se debe leer de la nube');
    },
  } as unknown as LiveCloudClient;
  const controller = new AbortController();
  controllers.push(controller);
  const list = createLiveMatchList(live, controller.signal, cloud);
  document.body.replaceChildren(list);
  await settle();
  return { list, live, checked };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const sections = (list: HTMLElement) => [...list.querySelectorAll('details')];
const history = (list: HTMLElement) => sections(list).find((part) => part.querySelector('summary')?.textContent === 'Histórico')!;

it('un partido que la nube ya no tiene pasa al histórico con su fecha, su nombre y su resultado', async () => {
  const kept = match('Peñón', '2026-12-20T10:00:00.000Z');
  const gone = scorePoint(match('Arratia', '2026-11-12T10:00:00.000Z'), 'A', new Date('2026-11-12T11:00:00.000Z'));
  const { list, live } = await open([kept, gone], (id) => (id === gone.id ? 'gone' : 'exists'));
  const [previous, past] = sections(list);
  expect(previous!.hidden).toBe(false);
  expect(previous!.textContent).toContain('Peñón');
  expect(previous!.textContent).not.toContain('Arratia');
  expect(past!.hidden).toBe(false);
  expect(past!.querySelector('h3')?.textContent).toBe('Arratia – Ugao');
  expect(past!.querySelector('.muted')?.textContent).toBe(`${shortDate(gone.createdAt)} · sin terminar, set 1`);
  expect(past!.querySelector('.live-matches__result')?.getAttribute('href')).toBe(`#/anotar/${gone.id}`);
  expect((await live.get(gone.id))!.cloud.gone).toBeDefined();
});

it('el histórico no ofrece continuar ni compartir, y sí descargar y eliminar', async () => {
  const { list } = await open([markGone(match('Arratia', '2026-11-12T10:00:00.000Z'))]);
  const past = history(list);
  const labels = [...past.querySelectorAll('a, button')].map((part) => part.ariaLabel ?? part.textContent);
  expect(labels).toContain('Descargar');
  expect(labels).toContain('Eliminar');
  expect(labels).not.toContain('Continuar');
  expect(labels).not.toContain('Compartir');
  expect(sections(list)[0]!.hidden).toBe(true);
});

it('ordena el histórico del cambio más reciente al más antiguo y no vuelve a preguntar por él', async () => {
  const older = markGone(match('Arratia', '2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z'));
  const newer = markGone(match('Bilbo', '2026-09-01T10:00:00.000Z', '2026-11-02T10:00:00.000Z'));
  const { list, checked } = await open([older, newer]);
  expect([...history(list).querySelectorAll('h3')].map((title) => title.textContent)).toEqual(['Bilbo – Ugao', 'Arratia – Ugao']);
  expect(checked).toEqual([]);
});

it('sin partidos caducados no aparece', async () => {
  const { list } = await open([match('Peñón', '2026-12-20T10:00:00.000Z')]);
  expect(history(list).hidden).toBe(true);
});

it('eliminar uno del histórico lo borra solo del dispositivo, sin conexión', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const gone = markGone(match('Arratia', '2026-11-12T10:00:00.000Z'));
  const { list, live } = await open([gone]);
  const remove = [...history(list).querySelectorAll('button')].find((button) => button.textContent === 'Eliminar')!;
  remove.click();
  await settle();
  await settle();
  expect(await live.list()).toEqual([]);
  expect(history(list).hidden).toBe(true);
});

it('escribe la fecha corta', () => {
  expect(shortDate('2026-12-12T10:00:00.000Z')).toBe('12 dic 2026');
});

it('un partido ya comenzado cuenta en la lista los sets anteriores, aunque no se sepan sus puntos', async () => {
  const started = createLiveMatch({
    teams: { A: { name: 'Orduña', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 5,
    firstServe: 'A',
    initialState: {
      setNumber: 3,
      previousSets: { kind: 'won', won: { A: 2, B: 0 } },
      score: { A: 0, B: 0 },
      serving: 'A',
      timeouts: { A: 0, B: 0 },
    },
  });
  const { list } = await open([started]);
  expect(list.querySelector('.project-item .muted')?.textContent).toContain('Sets 2–0 · set 3');
});
