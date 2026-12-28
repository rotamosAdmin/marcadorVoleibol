import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/create-project';
import { duplicateProject } from '../domain/duplicate-project';
import { DEFAULT_PRESENTATION } from '../domain/presentation';
import { NO_ADJUSTMENTS } from '../domain/image-adjustments';
import { DEFAULT_SHORTCUTS } from '../domain/shortcuts';
import { exportProject } from '../format/export-project';
import {
  customCoverProject,
  incompleteProject,
  SAMPLE_OPTIONS,
  sampleProject,
  sponsorsProject,
} from '../format/sample-project.testing';
import { importProject } from './import-project';
import { readPackage } from '../format/read-package';
import { openZip } from '../format/zip-reader';
import { toBase64 } from '../util/base64';
import { createDesktop, type PythonApi } from './desktop';
import { ProjectStore } from './project-store';
import { DesktopProjectRepository } from '../storage/desktop-project-repository';
import { UnreadableProjectError } from '../storage/repositories';
import { DesktopSettings } from '../storage/desktop-settings';
import { desktopShortcuts } from '../storage/shortcut-storage';
import { chosenName, VideoSettings } from '../storage/video-settings';

/** Lo que guardaría Python, en memoria. */
let files: Map<string, string | null>;
let settings: string | null;
let api: PythonApi;
let repository: DesktopProjectRepository;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  files = new Map();
  settings = null;
  api = {
    app_info: async () => ({ version: '1.0.0', date: null }),
    list_projects: async () => [...files].map(([id, content]) => ({ id, content })),
    read_project: async (id) => files.get(id) ?? null,
    save_project: async (id, content) => void files.set(id, content),
    delete_project: async (id) => void files.delete(id),
    read_settings: async () => settings,
    save_settings: async (content) => void (settings = content),
    save_file: async (name) => `C:\\Copias\\${name}`,
    choose_video: async () => null,
    choose_folder: async () => null,
    check_video: async () => Promise.reject(new Error()),
    play_video: async () => null,
    estimate_limit: async () => ({ errors: [], limit: null }),
    video_frame: async () => ({ errors: [], frame: null }),
    suggest_adjustments: async () => ({ errors: [], adjustments: null }),
    start_preview: async () => '1',
    preview_status: async () => null,
    cancel_preview: async () => false,
    prepare_video: async () => ({ id: '1', errors: [], warnings: [] }),
    enqueue_video: async () => 1,
    video_queue: async () => ({ paused: false, jobs: [] }),
    cancel_video: async () => false,
    move_video: async () => false,
    move_video_to: async () => false,
    remove_video: async () => false,
    resume_videos: async () => {},
    open_video_folder: async () => {},
    page_ready: async () => {},
    close_window: async () => {},
  };
  repository = new DesktopProjectRepository(createDesktop(api));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('proyectos en disco', () => {
  it.each([
    ['con escudos, diseños y eventos', sampleProject()],
    ['incompleto', incompleteProject()],
    ['recién creado', createProject({ name: 'Peñón 🏐' })],
    ['con la portada personalizada', customCoverProject()],
    ['con patrocinadores', sponsorsProject()],
  ])('ida y vuelta: %s', async (_, project) => {
    await repository.save(project);
    expect(await repository.get(project.id)).toEqual(project);
    expect(await repository.list()).toEqual([project]);
    expect(repository.unreadable).toEqual([]);
    await repository.delete(project.id);
    expect(await repository.get(project.id)).toBeUndefined();
  });

  it('un escudo grande', async () => {
    const project = sampleProject();
    const logo = project.teams.A.logo!;
    const png = new Uint8Array(2_000_000).map((_, index) => index * 31);
    png.set(logo.png.subarray(0, 24));
    const teams = { ...project.teams, A: { ...project.teams.A, logo: { ...logo, png } } };
    await repository.save({ ...project, teams });
    const read = await repository.get(project.id);
    expect(Buffer.compare(read!.teams.A.logo!.png, png)).toBe(0);
  });

  it('del más reciente al más antiguo', async () => {
    for (const day of ['02', '03', '01']) {
      await repository.save(createProject({ name: day }, new Date(`2026-12-${day}`)));
    }
    expect((await repository.list()).map((p) => p.match.name)).toEqual(['03', '02', '01']);
  });

  it.each([
    ['match-v1.zip', 1],
    // Exportado por la web publicada.
    ['match-web.zip', 2],
  ])('migra los de un esquema anterior: %s', async (fixture, version) => {
    const blob = new Blob([await readFile(`../fixtures/${fixture}`)]);
    const zip = await openZip(blob, Infinity);
    const json = async (name: string): Promise<unknown> =>
      JSON.parse(new TextDecoder().decode((await zip.read(name))!));
    const logos: Record<string, string> = {};
    for (const name of ['assets/team_a_logo.png', 'assets/team_b_logo.png']) {
      logos[name] = toBase64((await zip.read(name))!);
    }
    const { id } = (await json('project.json')) as { id: string };
    files.set(
      id,
      JSON.stringify({
        schema_version: version,
        project: await json('project.json'),
        scoreboard: await json('design/scoreboard.json'),
        logos,
      }),
    );
    const project = await repository.get(id);
    expect({ ok: true, project }).toEqual(await readPackage(blob));
    expect(project?.presentation).toEqual(DEFAULT_PRESENTATION);
  });

  const edited = async (change: (file: Record<string, unknown>) => void) => {
    const project = sampleProject();
    await repository.save(project);
    const file = JSON.parse(files.get(project.id)!) as Record<string, unknown>;
    change(file);
    return JSON.stringify(file);
  };

  it.each<[string, () => Promise<string | null>]>([
    ['ilegible', async () => null],
    ['vacío', async () => ''],
    ['cortado', async () => (await edited(() => {})).slice(0, 500)],
    ['otra cosa', async () => 'null'],
    ['sin datos', () => edited((file) => delete file.project)],
    ['sin escudo', () => edited((file) => (file.logos = {}))],
    ['escudo dañado', () => edited((file) => (file.logos = { 'assets/team_a_logo.png': '¡' }))],
    ['versión posterior', () => edited((file) => (file.schema_version = 99))],
    ['otro identificador', () => edited((file) => ((file.project as { id: string }).id = 'otro'))],
  ])('dañado (%s): se señala, se conserva y los demás se pueden usar', async (_, damage) => {
    const content = await damage();
    files.clear();
    const good = createProject({ name: 'Bueno' });
    await repository.save(good);
    files.set(sampleProject().id, content);
    const store = new ProjectStore(repository);

    expect(await store.list()).toEqual([good]);
    expect(store.unreadable).toEqual([sampleProject().id]);
    expect(await store.open(good.id)).toBe(true);
    expect(files.get(sampleProject().id)).toBe(content);
  });

  it('importar la copia de uno dañado no lo pisa', async () => {
    const project = sampleProject();
    files.set(project.id, '{');
    await expect(repository.get(project.id)).rejects.toThrow(UnreadableProjectError);
    const zip = await exportProject(project, SAMPLE_OPTIONS);
    const ask = vi.fn<() => Promise<'cancel'>>(async () => 'cancel');
    const result = await importProject(new ProjectStore(repository), zip, ask);
    expect(result.kind).toBe('imported');
    expect(ask).not.toHaveBeenCalled();
    expect(files.get(project.id)).toBe('{');
    expect((await repository.list())[0]!.events).toEqual(project.events);
  });

  it('si el disco está lleno, se avisa y el cambio sigue pendiente', async () => {
    const store = new ProjectStore(repository);
    const save = vi.spyOn(api, 'save_project').mockRejectedValue(new Error('No space left'));
    await store.add(sampleProject());
    expect(store.state).toMatchObject({ unsaved: true, saveFailed: true });
    save.mockRestore();
    await store.flush();
    expect(store.state).toMatchObject({ unsaved: false, saveFailed: false });
    expect(await repository.list()).toEqual([sampleProject()]);
  });
});

const openSettings = () => DesktopSettings.load(createDesktop(api));

describe('atajos en disco', () => {
  const changed = { ...DEFAULT_SHORTCUTS, pointA: 'l' };

  it('se conservan, sin perder otras preferencias', async () => {
    settings = '{"videos":{"a":"C:\\\\v.mp4"}}';
    const shortcuts = desktopShortcuts(await openSettings());
    expect(shortcuts.load()).toEqual(DEFAULT_SHORTCUTS);
    expect(await shortcuts.save(changed)).toBe(true);
    expect(shortcuts.load()).toEqual(changed);
    expect(desktopShortcuts(await openSettings()).load()).toEqual(changed);
    expect(JSON.parse(settings)).toMatchObject({ videos: { a: 'C:\\v.mp4' } });
  });

  it.each(['{', 'null', '[]', '{"shortcuts":3}'])('dañados: %s', async (content) => {
    settings = content;
    expect(desktopShortcuts(await openSettings()).load()).toEqual(DEFAULT_SHORTCUTS);
  });

  it('avisa si no se pueden guardar', async () => {
    api.save_settings = async () => {
      throw new Error('No space left');
    };
    expect(await desktopShortcuts(await openSettings()).save(changed)).toBe(false);
  });
});

it('guardar el ZIP pasa su contenido en base64', async () => {
  const save = vi.spyOn(api, 'save_file');
  const zip = new Blob([new Uint8Array([0, 255, 128])]);
  expect(await createDesktop(api).saveFile('a.zip', zip)).toBe('C:\\Copias\\a.zip');
  expect(save).toHaveBeenCalledWith('a.zip', 'AP+A');
});

describe('vídeo de cada proyecto', () => {
  const NOTHING = {
    video: null,
    folder: null,
    quality: 'balanced',
    name: null,
    maxBytes: null,
    unit: 'GB',
    mode: 'fast',
    image: NO_ADJUSTMENTS,
  };
  const openVideos = async () => new VideoSettings(await openSettings());

  it('se recuerda al reabrir, sin perder los atajos', async () => {
    const opened = await openSettings();
    const videos = new VideoSettings(opened);
    expect(videos.get('a')).toEqual(NOTHING);
    await Promise.all([
      videos.set('a', { video: 'C:\\Peñón.mp4' }),
      desktopShortcuts(opened).save({ ...DEFAULT_SHORTCUTS, pointA: 'l' }),
      videos.set('a', { folder: 'D:\\', quality: 'high', name: 'Set 1' }),
    ]);
    const choice = { ...NOTHING, video: 'C:\\Peñón.mp4', folder: 'D:\\', quality: 'high', name: 'Set 1' };
    expect(videos.get('a')).toEqual(choice);
    expect((await openVideos()).get('a')).toEqual(choice);
    expect(desktopShortcuts(await openSettings()).load().pointA).toBe('l');
  });

  it('recuerda el peso máximo, su unidad y el modo', async () => {
    const videos = await openVideos();
    await videos.set('a', { maxBytes: 2 * 1024 ** 3, unit: 'GB', mode: 'slow' });
    const reopened = (await openVideos()).get('a');
    expect(reopened).toMatchObject({ maxBytes: 2 * 1024 ** 3, unit: 'GB', mode: 'slow' });
    await videos.set('a', { maxBytes: null });
    expect((await openVideos()).get('a').maxBytes).toBeNull();
  });

  it.each([
    '{"maxBytes":"2","unit":"TB","mode":"turbo"}',
    '{"maxBytes":-5}',
    '{"maxBytes":0}',
    '{"maxBytes":1.5}',
    '{"maxBytes":null,"unit":3,"mode":null}',
  ])('peso máximo dañado en los ajustes: %s', async (saved) => {
    settings = `{"videos":{"a":${saved}}}`;
    expect((await openVideos()).get('a')).toEqual(NOTHING);
  });

  it('ajustes anteriores, sin peso máximo, se leen sin él', async () => {
    settings = '{"videos":{"a":{"video":"C:\\\\a.mp4","folder":null,"quality":"high","name":null}}}';
    expect((await openVideos()).get('a')).toEqual({ ...NOTHING, video: 'C:\\a.mp4', quality: 'high' });
  });

  it('recuerda los ajustes de imagen de cada proyecto', async () => {
    const videos = await openVideos();
    const image = { ...NO_ADJUSTMENTS, brightness: 30, temperature: -10 };
    await videos.set('a', { image });
    const reopened = await openVideos();
    expect(reopened.get('a').image).toEqual(image);
    expect(reopened.get('b').image).toEqual(NO_ADJUSTMENTS);
  });

  it('ofrece los ajustes del último proyecto distinto en que se cambiaron', async () => {
    const videos = await openVideos();
    const first = { ...NO_ADJUSTMENTS, brightness: 30 };
    const second = { ...NO_ADJUSTMENTS, contrast: 20 };
    expect(videos.lastImage('a')).toBeNull();
    await videos.set('a', { image: first });
    expect(videos.lastImage('a')).toBeNull();
    expect(videos.lastImage('b')).toEqual(first);
    // Restablecer no los sustituye.
    await videos.set('a', { image: NO_ADJUSTMENTS });
    expect((await openVideos()).lastImage('b')).toEqual(first);
    await videos.set('b', { image: second });
    expect(videos.lastImage('b')).toEqual(first);
    expect((await openVideos()).lastImage('a')).toEqual(second);
    expect(videos.lastImage('c')).toEqual(second);
  });

  it.each([
    '{"lastImages":3}',
    '{"lastImages":[null,{"projectId":3},{"projectId":"a","image":{"brightness":500}}]}',
  ])('últimos ajustes dañados: %s', async (content) => {
    settings = content;
    expect((await openVideos()).lastImage('b')).toBeNull();
  });

  it('no pasa a la copia de un proyecto', async () => {
    const videos = await openVideos();
    const project = sampleProject();
    await videos.set(project.id, { video: 'C:\\v.mp4', name: 'Set 1' });
    expect(videos.get(duplicateProject(project).id)).toEqual(NOTHING);
  });

  it('se olvida al eliminar el proyecto', async () => {
    const videos = await openVideos();
    await videos.set('a', { video: 'C:\\a.mp4' });
    await videos.set('b', { video: 'C:\\b.mp4' });
    await videos.delete('a');
    const reopened = await openVideos();
    expect(reopened.get('a')).toEqual(NOTHING);
    expect(reopened.get('b').video).toBe('C:\\b.mp4');
  });

  it.each(['{"videos":3}', '{"videos":{"a":null}}', '{"videos":{"a":{"video":3,"quality":"x","name":3}}}'])(
    'dañado: %s',
    async (content) => {
      settings = content;
      expect((await openVideos()).get('a')).toEqual(NOTHING);
    },
  );

  it('si no se puede guardar, falla, pero vale para la sesión y se puede reintentar', async () => {
    const save = vi.spyOn(api, 'save_settings').mockRejectedValueOnce(new Error('No space left'));
    const videos = await openVideos();
    await expect(videos.set('a', { video: 'C:\\a.mp4' })).rejects.toThrow();
    expect(videos.get('a').video).toBe('C:\\a.mp4');
    await videos.set('a', { quality: 'fast' });
    expect(save).toHaveBeenCalledTimes(2);
    expect((await openVideos()).get('a')).toEqual({ ...NOTHING, video: 'C:\\a.mp4', quality: 'fast' });
  });
});

it.each([
  ['Set 1', 'Set 1'],
  [' Set 1.mp4 ', 'Set 1'],
  ['', null],
  ['  ', null],
  ['.mp4', null],
  ['Peñón vs Rivas', null],
  ['Peñón vs Rivas.MP4', null],
])('nombre del vídeo escrito «%s»: se guarda %s', (text, expected) => {
  expect(chosenName(text, 'Peñón vs Rivas')).toBe(expected);
});

it('para generar se pasa el ZIP en base64', async () => {
  const prepare = vi.spyOn(api, 'prepare_video');
  const zip = new Blob([new Uint8Array([0, 255, 128])]);
  const options = {
    video: 'C:\\v.mp4',
    folder: 'C:\\',
    quality: 'fast',
    name: 'Set 1',
    maxBytes: null,
    mode: 'fast',
    shortSide: null,
    image: null,
  } as const;
  await createDesktop(api).prepareVideo('a', zip, options);
  expect(prepare).toHaveBeenCalledWith('a', 'AP+A', 'C:\\v.mp4', 'C:\\', 'fast', 'Set 1', null, 'fast', null, null);
});

it('con peso máximo se pasan el peso, el modo y la resolución aceptada', async () => {
  const prepare = vi.spyOn(api, 'prepare_video');
  const options = {
    video: 'C:\\v.mp4',
    folder: 'C:\\',
    quality: 'fast',
    name: null,
    maxBytes: 2_000_000_000,
    mode: 'slow',
    shortSide: 1080,
    image: { ...NO_ADJUSTMENTS, brightness: 30 },
  } as const;
  await createDesktop(api).prepareVideo('a', new Blob([]), options);
  expect(prepare).toHaveBeenCalledWith(
    'a',
    '',
    'C:\\v.mp4',
    'C:\\',
    'fast',
    null,
    2_000_000_000,
    'slow',
    1080,
    { ...NO_ADJUSTMENTS, brightness: 30 },
  );
});

it('estimar el peso máximo pasa el vídeo, el peso, el modo, la presentación y la pantalla final', async () => {
  const estimate = vi.spyOn(api, 'estimate_limit');
  await createDesktop(api).estimateLimit('C:\\v.mp4', 2_000_000_000, 'slow', 18_000, 8000);
  expect(estimate).toHaveBeenCalledWith('C:\\v.mp4', 2_000_000_000, 'slow', 18_000, 8000);
});

it('mover un vídeo a un puesto lo hace en una sola llamada al puente', async () => {
  const move = vi.spyOn(api, 'move_video_to').mockResolvedValue(true);
  const moveOne = vi.spyOn(api, 'move_video');
  expect(await createDesktop(api).moveVideoTo('job-5', 0)).toBe(true);
  expect(move).toHaveBeenCalledOnce();
  expect(move).toHaveBeenCalledWith('job-5', 0);
  expect(moveOne).not.toHaveBeenCalled();
});

it('si el vídeo ya no espera, mover a un puesto devuelve false', async () => {
  vi.spyOn(api, 'move_video_to').mockResolvedValue(false);
  expect(await createDesktop(api).moveVideoTo('job-5', 2)).toBe(false);
});
