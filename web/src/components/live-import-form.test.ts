// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/create-project';
import { toCloudMatch, type CloudMatchRecord } from '../domain/live-cloud';
import type { LiveImportChoice } from '../domain/live-import';
import { closeSet, createLiveMatch, scorePoint, startNextSet, type LiveMatch } from '../domain/live-match';
import type { TeamId } from '../domain/project';
import { projectHash } from '../routes/routes';
import { LiveCloudClient, type Fetch } from '../services/live-cloud-client';
import { MemoryProjectRepository } from '../services/memory-repositories.testing';
import { ProjectStore } from '../services/project-store';
import { buttonNamed, installDialogs, labelled, setChecked, submit, type } from '../util/dom.testing';
import { createLiveImportForm, importAsProjects, type LiveImportTarget } from './live-import-form';

const play = (match: LiveMatch, teams: string) =>
  [...teams].reduce((current, team) => scorePoint(current, team as TeamId), match);

/** 25-21 para el local y el set 2 en juego, como lo guarda la nube. */
function liveMatch(): LiveMatch {
  let match = createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#facc15' }, B: { name: 'Ugao', color: '#1d4ed8' } },
    bestOf: 5,
    firstServe: 'A',
  });
  match = closeSet(play(match, 'B'.repeat(21) + 'A'.repeat(25)));
  return play(startNextSet(match, 'B'), 'AB');
}
const cloudJson = () => JSON.stringify({ match: JSON.parse(JSON.stringify(toCloudMatch(liveMatch()))) });
const reply = (status: number, body = '') => new Response(body, { status });

let calls: string[];
let answer: () => Promise<Response>;
let chosen: { record: CloudMatchRecord; choice: LiveImportChoice }[];
let controller: AbortController;
let importResult: boolean | Error;

const target = (singleSet = false): LiveImportTarget => ({
  singleSet,
  async importChoice(record, choice) {
    chosen.push({ record, choice });
    if (importResult instanceof Error) throw importResult;
    return importResult;
  },
});

function mount(singleSet = false) {
  const fetch: Fetch = async (input) => {
    calls.push(input);
    return answer();
  };
  const form = createLiveImportForm(new LiveCloudClient(fetch), controller.signal, target(singleSet));
  document.body.append(form);
  const input = labelled(form, 'Código o enlace del partido');
  const search = async (text: string) => {
    type(input, text);
    submit(form as HTMLFormElement);
  };
  return { form, input, search };
}
const error = () => document.querySelector('#live-import-error')!.textContent;
const found = () => document.querySelector('.live-import')!;

beforeAll(installDialogs);
beforeEach(() => {
  calls = [];
  chosen = [];
  importResult = true;
  answer = async () => reply(200, cloudJson());
  controller = new AbortController();
});
afterEach(() => {
  controller.abort();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('importar un partido en directo: buscar', () => {
  it('con un código válido pide el registro del partido y muestra lo encontrado', async () => {
    const { search } = mount();
    await search('abc 234');
    await vi.waitFor(() => expect(found().textContent).toContain('Peñón - Ugao'));
    expect(calls).toEqual(['/api/log/ABC234']);
    expect(found().textContent).toContain('Sets: 1-0 · en juego');
    expect(found().textContent).toContain('El partido aún se está anotando');
    expect(error()).toBe('');
  });

  it('también vale el enlace para seguir el partido', async () => {
    const { search } = mount();
    await search('https://marcador.rotamos.es/v/k7m3qx');
    await vi.waitFor(() => expect(calls).toEqual(['/api/log/K7M3QX']));
  });

  it('un texto que no es un código se explica y no llama al servidor', async () => {
    const { search, input } = mount();
    await search('hola');
    expect(error()).toContain('Escribe el código del partido');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(calls).toEqual([]);
  });

  it('el enlace para anotar no sirve y se explica', async () => {
    const { search } = mount();
    await search('https://marcador.rotamos.es/#/anotar/ABC234/secreto');
    expect(error()).toContain('Ese enlace es para anotar el partido');
    expect(calls).toEqual([]);
  });

  it('un código que no existe dice cuál era y cuándo caducan los partidos', async () => {
    answer = async () => reply(404);
    const { search } = mount();
    await search('ABC234');
    await vi.waitFor(() => expect(error()).toContain('No hay ningún partido con el código ABC234'));
    expect(error()).toContain('30 días');
    expect(found().children).toHaveLength(0);
  });

  it('sin conexión lo dice, y se puede volver a buscar', async () => {
    answer = async () => {
      throw new TypeError('Failed to fetch');
    };
    const { search } = mount();
    await search('ABC234');
    await vi.waitFor(() => expect(error()).toContain('hace falta conexión a internet'));
    expect(buttonNamed(document.body, 'Buscar').disabled).toBe(false);

    answer = async () => reply(200, cloudJson());
    await search('ABC234');
    await vi.waitFor(() => expect(found().textContent).toContain('Peñón - Ugao'));
    expect(error()).toBe('');
  });

  it('un servidor que falla, o una respuesta que no es un partido, no se confunden con «no existe»', async () => {
    answer = async () => reply(500);
    const { search } = mount();
    await search('ABC234');
    await vi.waitFor(() => expect(error()).toBe('El servidor no responde ahora. Inténtalo más tarde.'));

    answer = async () => reply(200, '{"match":{"nada":1}}');
    await search('ABC234');
    await vi.waitFor(() => expect(error()).toBe('El servidor no responde ahora. Inténtalo más tarde.'));
  });

  it('mientras busca, «Buscar» está desactivado y se ve de qué código se trata', async () => {
    let finish!: (response: Response) => void;
    answer = () => new Promise((resolve) => (finish = resolve));
    const { search } = mount();
    await search('ABC234');
    expect(buttonNamed(document.body, 'Buscar').disabled).toBe(true);
    expect(document.querySelector('[role=status]')!.textContent).toBe('Buscando el partido ABC234…');
    finish(reply(200, cloudJson()));
    await vi.waitFor(() => expect(buttonNamed(document.body, 'Buscar').disabled).toBe(false));
    expect(document.querySelector('[role=status]')!.textContent).toBe('');
  });

  it('si se sale de la pantalla antes de que responda, no muestra nada', async () => {
    let finish!: (response: Response) => void;
    answer = () => new Promise((resolve) => (finish = resolve));
    const { search } = mount();
    await search('ABC234');
    controller.abort();
    finish(reply(200, cloudJson()));
    await vi.waitFor(() => expect(buttonNamed(document.body, 'Buscar').disabled).toBe(false));
    expect(found().children).toHaveLength(0);
  });

  it('escribir otra cosa borra el error y lo encontrado', async () => {
    const { search, input } = mount();
    await search('ABC234');
    await vi.waitFor(() => expect(found().children.length).toBeGreaterThan(0));
    type(input, 'ABC23');
    expect(found().children).toHaveLength(0);
    await search('hola');
    expect(error()).not.toBe('');
    type(input, 'ABC234');
    expect(error()).toBe('');
  });
});

describe('importar un partido en directo: elegir qué importar', () => {
  const find = async (singleSet = false) => {
    const view = mount(singleSet);
    await view.search('ABC234');
    await vi.waitFor(() => expect(found().children.length).toBeGreaterThan(0));
    return view;
  };

  it('por defecto importa el partido entero y vacía el formulario al terminar', async () => {
    const { input } = await find();
    buttonNamed(found(), 'Importar').click();
    await vi.waitFor(() => expect(found().children).toHaveLength(0));
    expect(chosen).toHaveLength(1);
    expect(chosen[0]!.choice).toEqual({ kind: 'match' });
    expect(chosen[0]!.record.code).toBe('ABC234');
    expect(input.value).toBe('');
  });

  it('con «Sets por separado» importa los sets marcados', async () => {
    await find();
    setChecked(labelled(found(), 'Sets por separado, un proyecto por set'), true);
    setChecked(labelled(found(), 'Set 1: 25-21'), false);
    buttonNamed(found(), 'Importar').click();
    await vi.waitFor(() => expect(chosen).toHaveLength(1));
    expect(chosen[0]!.choice).toEqual({ kind: 'sets', setNumbers: [2] });
  });

  it('con «Sets por separado» y ninguno marcado, pide elegir y no importa', async () => {
    await find();
    setChecked(labelled(found(), 'Sets por separado, un proyecto por set'), true);
    setChecked(labelled(found(), 'Set 1: 25-21'), false);
    setChecked(labelled(found(), 'Set 2: 1-1 (en juego)'), false);
    buttonNamed(found(), 'Importar').click();
    expect(found().textContent).toContain('Elige al menos un set.');
    expect(chosen).toEqual([]);
  });

  it('los sets están desactivados mientras se importa el partido entero', async () => {
    await find();
    expect(labelled(found(), 'Set 1: 25-21').disabled).toBe(true);
    setChecked(labelled(found(), 'Sets por separado, un proyecto por set'), true);
    expect(labelled(found(), 'Set 1: 25-21').disabled).toBe(false);
    setChecked(labelled(found(), 'El partido entero, en un proyecto'), true);
    expect(labelled(found(), 'Set 1: 25-21').disabled).toBe(true);
  });

  it('si solo cabe un set, ofrece el partido entero o un set', async () => {
    await find(true);
    expect(labelled(found(), 'El partido entero').checked).toBe(true);
    setChecked(labelled(found(), 'Solo el set 2: 1-1 (en juego)'), true);
    buttonNamed(found(), 'Importar').click();
    await vi.waitFor(() => expect(chosen).toHaveLength(1));
    expect(chosen[0]!.choice).toEqual({ kind: 'sets', setNumbers: [2] });
  });

  it('si no se ha importado nada, sigue mostrando la elección', async () => {
    importResult = false;
    await find();
    buttonNamed(found(), 'Importar').click();
    await vi.waitFor(() => expect(chosen).toHaveLength(1));
    await vi.waitFor(() => expect(buttonNamed(found(), 'Importar').disabled).toBe(false));
    expect(found().textContent).toContain('Peñón - Ugao');
  });

  it('si falla al importar, lo dice y se puede reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    importResult = new Error('disco lleno');
    await find();
    buttonNamed(found(), 'Importar').click();
    await vi.waitFor(() => expect(found().textContent).toContain('No se ha podido importar el partido.'));
    expect(buttonNamed(found(), 'Importar').disabled).toBe(false);
  });
});

describe('importar como proyectos', () => {
  const record = (): CloudMatchRecord => ({ code: 'ABC234', match: toCloudMatch(liveMatch()) });
  let store: ProjectStore;
  beforeEach(() => {
    store = new ProjectStore(new MemoryProjectRepository());
    location.hash = '';
  });

  it('un solo proyecto se guarda y se abre', async () => {
    const imported: unknown[] = [];
    const result = await importAsProjects(store, controller.signal, (p) => imported.push(p)).importChoice(
      record(),
      { kind: 'match' },
    );
    expect(result).toBe(true);
    const [project] = await store.list();
    expect(project!.match.name).toContain('Peñón - Ugao');
    expect(location.hash).toBe(projectHash(project!.id));
    expect(imported).toEqual([]);
  });

  it('varios proyectos se guardan, se cierra el que estaba abierto y se avisa para mostrarlos', async () => {
    await store.add(createProject({ name: 'Abierto' }));
    const imported: (readonly { match: { name: string } }[])[] = [];
    const result = await importAsProjects(store, controller.signal, (p) => imported.push(p)).importChoice(
      record(),
      { kind: 'sets', setNumbers: [1, 2] },
    );
    expect(result).toBe(true);
    expect(store.state.project).toBeNull();
    expect(imported).toHaveLength(1);
    expect(imported[0]!.map((p) => p.match.name)).toEqual(['Peñón - Ugao · Set 1', 'Peñón - Ugao · Set 2']);
    expect((await store.list()).map((p) => p.match.name).sort()).toEqual([
      'Abierto',
      'Peñón - Ugao · Set 1',
      'Peñón - Ugao · Set 2',
    ]);
  });
});
