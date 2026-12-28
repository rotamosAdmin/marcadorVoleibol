import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../domain/app-info';
import { createProject } from '../domain/create-project';
import type { ProjectFile, TimelineFile, VersionFile } from '../domain/package-format';
import type { CoverBackground, Project } from '../domain/project';
import { lineup, point, serviceError, substitution } from '../domain/match-log.testing';
import { replay } from '../domain/match-state';
import { exportFileName, packageFiles } from './export-project';
import { activeDesign } from '../domain/designs';
import { drawCover, drawLineup, INTRO_LOGO_SIZE } from '../domain/presentation-svg';
import type { PerTeam, ScoreboardDesign, Team } from '../domain/project';
import {
  customCoverProject,
  friendlyProject,
  incompleteProject,
  presentationProject,
  rotationProject,
  SAMPLE_OPTIONS,
  sampleProject,
  sponsorsProject,
} from './sample-project.testing';

async function pack(project: Project, options = SAMPLE_OPTIONS) {
  const list = await packageFiles(project, options);
  const files = new Map(list.map(({ name, bytes }) => [name, bytes]));
  /** De un estado vacío, nada. */
  const text = (name: string | null) => (name === null ? '' : new TextDecoder().decode(files.get(name)));
  const json = <T>(name: string) => JSON.parse(text(name)) as T;
  const timeline = json<TimelineFile>('overlay/timeline.json');
  return { names: [...files.keys()], files, text, json, timeline };
}

const isFrame = (name: string) => name.startsWith('overlay/frames/');
const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((match) => match[1]);

describe('contenido', () => {
  it('tiene los archivos del formato', async () => {
    const { names } = await pack(sampleProject());
    expect(names.filter((name) => !isFrame(name))).toEqual([
      'metadata/version.json',
      'project.json',
      'design/scoreboard.json',
      'assets/team_a_logo.png',
      'assets/team_b_logo.png',
      'overlay/timeline.json',
    ]);
  });

  it('separa los diseños y los escudos del proyecto', async () => {
    const project = sampleProject();
    const { files, json } = await pack(project);
    const file = json<ProjectFile>('project.json');
    expect(file).not.toHaveProperty('designs');
    expect(file.teams.B.logo).toEqual({ file: 'assets/team_b_logo.png', width: 12, height: 16 });
    expect(file.events).toEqual(project.events);
    expect(json('design/scoreboard.json')).toEqual({ designs: project.designs });
    expect(files.get('assets/team_a_logo.png')).toEqual(project.teams.A.logo!.png);
  });

  it('indica la versión', async () => {
    const { json } = await pack(sampleProject());
    expect(json<VersionFile>('metadata/version.json')).toEqual({
      schema_version: 3,
      application: 'Marcador',
      version: '0.0.0',
      createdAt: '2026-12-07T20:00:00.000Z',
    });
  });

  it('un amistoso lleva la versión 4; lo demás, la 3, que abren las versiones anteriores', async () => {
    const version = async (project: Project) =>
      (await pack(project)).json<VersionFile>('metadata/version.json').schema_version;
    expect(await version(friendlyProject())).toBe(4);
    const sample = sampleProject();
    expect(await version({ ...sample, rules: { bestOf: 3, sets: sample.rules.sets.slice(0, 3) } })).toBe(3);
    // Un fin del partido en otro formato no tiene efecto, pero solo la versión 4 lo conoce.
    const ended = friendlyProject().events.at(-1)!;
    expect(await version({ ...sample, events: [...sample.events, ended] })).toBe(4);
  });

  describe('versión de esquema (P5)', () => {
    const version = async (project: Project) =>
      (await pack(project)).json<VersionFile>('metadata/version.json').schema_version;
    const official = () => {
      const sample = presentationProject();
      return { ...sample, rules: { bestOf: 5, sets: sample.rules.sets } } as const;
    };
    const withCover = (project: Project, cover: Project['presentation']['cover']['design']) => ({
      ...project,
      presentation: { ...project.presentation, cover: { ...project.presentation.cover, design: cover! } },
    });

    it('un partido oficial con la portada sin tocar lleva la 3', async () => {
      expect(await version(official())).toBe(3);
    });

    it('un amistoso con la portada sin tocar lleva la 4', async () => {
      expect(await version(friendlyProject())).toBe(4);
    });

    it('una portada personalizada lleva la 5, también en un amistoso', async () => {
      const cover = customCoverProject().presentation.cover.design;
      expect(await version(customCoverProject())).toBe(5);
      expect(await version(withCover(official(), cover))).toBe(5);
      expect(await version(withCover(friendlyProject(), cover))).toBe(5);
    });

    it('dorsales, un cambio o un fallo de saque llevan la 8; sin ellos, la de siempre', async () => {
      const sample = sampleProject();
      expect(await version(rotationProject())).toBe(8);
      for (const event of [lineup('A'), substitution('A', 7, 5), serviceError('A')]) {
        expect(await version({ ...sample, events: [...sample.events, event] })).toBe(8);
      }
      expect(await version({ ...sample, events: [...sample.events, point('A')] })).toBe(3);
    });

    it('basta con mover un elemento o poner la portada encima del vídeo', async () => {
      const project = official();
      const start = customCoverProject().presentation.cover.design!;
      const plain = { ...start, background: { kind: 'color' } as const, elements: start.elements.slice(0, 3), images: {} };
      expect(await version(withCover(project, plain))).toBe(5);
      expect(await version(withCover(project, { ...plain, placement: { kind: 'over', startMs: 0 } }))).toBe(5);
    });
  });

  it('escribe la versión de la aplicación, no la de package.json', async () => {
    const { json } = await pack(sampleProject(), { ...SAMPLE_OPTIONS, version: APP_VERSION });
    expect(json<VersionFile>('metadata/version.json').version).toBe(APP_VERSION);
    expect(APP_VERSION).not.toBe('0.0.0');
  });
});

describe('línea temporal', () => {
  it('apunta a una imagen por marcador distinto, sin sobrar ni faltar ninguna', async () => {
    const { names, timeline } = await pack(sampleProject());
    expect(timeline).toMatchObject({ renderable: true, problems: [], endMs: 55_000, scale: 1.25 });
    expect(timeline.states.map(({ fromMs }) => fromMs)).toEqual([
      2000, 10_000, 18_500, 25_033, 27_000, 30_000, 35_000, 40_000, 45_000, 48_000, 50_000,
    ]);
    const frames = names.filter(isFrame);
    expect(frames).toHaveLength(10);
    expect(new Set(timeline.states.map(({ frame }) => frame))).toEqual(new Set(frames));
    expect(timeline.states[8]!.frame).toBe(timeline.states[10]!.frame);
  });

  it('las imágenes son las del diseño activo, con el marcador de cada momento', async () => {
    const { text, timeline } = await pack(sampleProject());
    const shown = timeline.states.map(({ frame }) => texts(text(frame)));
    expect(shown[2]).toEqual(['ÑUÑ', '0', '1', 'TIG', '1', '1']);
    const notice = 'TIEMPO MUERTO · ÑUÑ';
    expect(shown[4]).toEqual(['ÑUÑ', '0', '2', 'TIG', '1', '2', notice]);
    expect(shown.map((frame) => frame.includes(notice)).indexOf(true)).toBe(4);
    expect(shown.map((frame) => frame.includes(notice)).lastIndexOf(true)).toBe(6);
    expect(shown[7]).toEqual(['ÑUÑ', '1', '25', 'TIG', '1', '22']);
    const { width, height } = timeline.size;
    for (const { frame } of timeline.states) {
      expect(text(frame)).toContain(` width="${width}" height="${height}" `);
    }
  });

  it('lleva las huellas de los archivos de los que deriva', async () => {
    const { files, timeline } = await pack(sampleProject());
    expect(Object.keys(timeline.sources)).toEqual(['project.json', 'design/scoreboard.json']);
    for (const [name, hash] of Object.entries(timeline.sources)) {
      expect(hash).toBe(createHash('sha256').update(files.get(name)!).digest('hex'));
    }
  });
});

describe('sets anteriores', () => {
  it.each(['horizontal', 'compact'] as const)('%s: todas las imágenes miden igual', async (layout) => {
    const base = sampleProject();
    const designs = base.designs.map((design) => ({
      ...design,
      layout,
      visible: { ...design.visible, previousSets: true },
    }));
    const { text, timeline } = await pack({ ...base, designs });
    const { width, height } = timeline.size;
    for (const { frame } of timeline.states) {
      expect(text(frame)).toContain(` width="${width}" height="${height}" `);
    }
    // El 1.º, 20-25, se ve desde el principio; el 2.º, 25-22, desde que empieza el 3.º.
    const dimmed = (frame: string) =>
      [...frame.matchAll(/<text[^>]*opacity="0.55"[^>]*>(\d+)</g)].map((match) => match[1]);
    const shown = timeline.states.map(({ frame }) => dimmed(text(frame)));
    expect(shown[7]).toEqual(['20']);
    expect(shown[8]).toEqual(['20', '22']);
  });
});

describe('fin del partido', () => {
  it.each(['horizontal', 'compact'] as const)('%s: todas las imágenes miden igual', async (layout) => {
    const base = sampleProject();
    const { initialState } = base;
    const project: Project = {
      ...base,
      // Con 1-0 para A, el set que gana en 40 s decide el partido.
      rules: { ...base.rules, bestOf: 3 },
      initialState: { ...initialState, previousSets: { kind: 'won', won: { A: 1, B: 0 } } },
      events: base.events.filter(({ videoTimeMs }) => videoTimeMs! <= 40_000),
      designs: base.designs.map((design) => ({
        ...design,
        layout,
        visible: { ...design.visible, setsWon: false, timeoutNotice: false },
      })),
    };
    const { text, timeline } = await pack(project);
    const { width, height } = timeline.size;
    const shown = timeline.states.map(({ frame }) => text(frame));
    for (const svg of shown) expect(svg).toContain(` width="${width}" height="${height}" `);
    expect(shown.map((svg) => svg.includes('FIN DEL PARTIDO')).indexOf(true)).toBe(shown.length - 1);
    expect(timeline.states.at(-1)!.fromMs).toBe(40_000);
  });
});

describe('presentación', () => {
  const isIntro = (name: string) => name.startsWith('overlay/intro/');

  it('sin presentación, ninguna pantalla', async () => {
    const { names, timeline } = await pack(sampleProject());
    expect(timeline.intro).toEqual({ background: '#0f172a', screens: [] });
    expect(names.some(isIntro)).toBe(false);
  });

  it('la portada y luego la alineación, con su duración', async () => {
    const project = presentationProject();
    const { names, text, timeline } = await pack(project);
    expect(timeline.intro).toEqual({
      background: activeDesign(project).colors.background,
      screens: [
        { frame: 'overlay/intro/0001.svg', durationMs: 3000 },
        { frame: 'overlay/intro/0002.svg', durationMs: 4000 },
      ],
    });
    expect(names.slice(-2)).toEqual(['overlay/intro/0001.svg', 'overlay/intro/0002.svg']);
    const source = { match: project.match, teams: project.teams, design: activeDesign(project) };
    expect(text('overlay/intro/0001.svg')).toBe(drawCover(source, SAMPLE_OPTIONS.measure));
    expect(text('overlay/intro/0002.svg')).toBe(drawLineup(source, SAMPLE_OPTIONS.measure));
  });

  it('solo la alineación', async () => {
    const base = presentationProject();
    const project = { ...base, presentation: { ...base.presentation, cover: { enabled: false, durationMs: 8000 } } };
    const { text, timeline } = await pack(project);
    expect(timeline.intro.screens).toEqual([{ frame: 'overlay/intro/0001.svg', durationMs: 4000 }]);
    expect(text('overlay/intro/0001.svg')).toContain('>Sara<');
  });

  it('la alineación sin jugadoras no se incluye', async () => {
    const base = presentationProject();
    const teams = { A: { ...base.teams.A, players: [] }, B: { ...base.teams.B, players: [] } };
    const { names, timeline } = await pack({ ...base, teams });
    expect(timeline.intro.screens).toEqual([{ frame: 'overlay/intro/0001.svg', durationMs: 3000 }]);
    expect(names.filter(isIntro)).toEqual(['overlay/intro/0001.svg']);
  });

  it('sin apto para vídeo, ninguna pantalla, como el marcador', async () => {
    const project = { ...incompleteProject(), presentation: presentationProject().presentation };
    const { names, timeline } = await pack(project);
    expect(timeline.intro.screens).toEqual([]);
    expect(names.some(isIntro)).toBe(false);
  });

  it('los escudos, reducidos al tamaño en que se ven en la portada', async () => {
    const sides: number[] = [];
    const reduceLogos = async (teams: PerTeam<Team>, { sizes, scale }: ScoreboardDesign) => {
      sides.push(sizes.logo * scale);
      return teams;
    };
    await pack(presentationProject(), { ...SAMPLE_OPTIONS, reduceLogos });
    expect(sides).toContain(INTRO_LOGO_SIZE);
  });

  it('una portada personalizada lleva sus imágenes en assets/cover/', async () => {
    const project = customCoverProject();
    const design = project.presentation.cover.design!;
    const { files, json, text, names } = await pack(project);
    const file = json<ProjectFile>('project.json');
    expect(file.presentation.cover.design!.images).toEqual({
      pabellon: { file: 'assets/cover/pabellon.png', width: 16, height: 16 },
      cartel: { file: 'assets/cover/cartel.png', width: 12, height: 16 },
    });
    expect(file.presentation.cover.design!.elements).toEqual(design.elements);
    expect(files.get('assets/cover/pabellon.png')).toEqual(design.images.pabellon!.png);
    expect(files.get('assets/cover/cartel.png')).toEqual(design.images.cartel!.png);
    expect(names.filter((name) => name.startsWith('assets/cover/'))).toHaveLength(2);
    // La pantalla del vídeo es la misma que la vista previa, con el diseño propio.
    const source = { match: project.match, teams: project.teams, design: activeDesign(project), cover: design };
    expect(text('overlay/intro/0001.svg')).toBe(drawCover(source, SAMPLE_OPTIONS.measure));
    expect(text('overlay/intro/0001.svg')).toContain('Jornada 12');
  });

  describe('portada encima del vídeo (P4)', () => {
    const over = (startMs: number, background?: CoverBackground) => {
      const project = customCoverProject();
      const { cover } = project.presentation;
      const design = { ...cover.design!, placement: { kind: 'over', startMs } as const };
      return {
        ...project,
        presentation: {
          ...project.presentation,
          cover: { ...cover, design: background ? { ...design, background } : design },
        },
      };
    };

    it('va en una capa, no antes de la grabación', async () => {
      const project = over(20_000);
      const { names, text, timeline } = await pack(project);
      expect(timeline.intro.screens).toEqual([{ frame: 'overlay/intro/0001.svg', durationMs: 4000 }]);
      expect(text('overlay/intro/0001.svg')).toContain('>Sara<');
      expect(timeline.layers).toEqual([
        { frame: 'overlay/layers/0001.svg', fromMs: 20_000, toMs: 23_000, fadeMs: 500 },
      ]);
      expect(names.at(-1)).toBe('overlay/layers/0001.svg');
      const design = project.presentation.cover.design;
      const source = { match: project.match, teams: project.teams, design: activeDesign(project), cover: design };
      expect(text('overlay/layers/0001.svg')).toBe(drawCover(source, SAMPLE_OPTIONS.measure));
    });

    it('el marcador no se ve mientras está y vuelve con el estado de ese momento', async () => {
      const visible = (await pack(customCoverProject())).timeline.states;
      const { states } = (await pack(over(20_000))).timeline;
      const at = (list: typeof states, timeMs: number) =>
        list.filter(({ fromMs }) => fromMs <= timeMs).at(-1)?.frame;
      expect(at(states, 20_000)).toBeNull();
      expect(at(states, 22_999)).toBeNull();
      expect(at(visible, 19_999)).toMatch(/^overlay\/frames\//);
      expect(at(states, 19_999)).toBe(at(visible, 19_999));
      expect(at(states, 23_000)).toBe(at(visible, 23_000));
      expect(states.filter(({ fromMs }) => fromMs > 23_000)).toEqual(
        visible.filter(({ fromMs }) => fromMs > 23_000),
      );
    });

    it('sin capas si no va encima o no es apto para vídeo', async () => {
      expect((await pack(customCoverProject())).timeline).not.toHaveProperty('layers');
      const incomplete = { ...over(0), events: incompleteProject().events };
      expect((await pack(incomplete)).timeline).not.toHaveProperty('layers');
    });

    it('antes de la grabación, una portada sin fondo deja ver el primer fotograma', async () => {
      const project = over(0, { kind: 'transparent' });
      const cover = { ...project.presentation.cover, design: { ...project.presentation.cover.design!, placement: { kind: 'before' } as const } };
      const { timeline } = await pack({ ...project, presentation: { ...project.presentation, cover } });
      expect(timeline.intro.screens).toEqual([
        { frame: 'overlay/intro/0001.svg', durationMs: 3000, transparent: true },
        { frame: 'overlay/intro/0002.svg', durationMs: 4000 },
      ]);
      expect((await pack(customCoverProject())).timeline.intro.screens[0]).not.toHaveProperty('transparent');
    });
  });

  it('sin portada personalizada, ni diseño ni imágenes', async () => {
    const { json, names } = await pack(presentationProject());
    expect(json<ProjectFile>('project.json').presentation.cover).not.toHaveProperty('design');
    expect(names.some((name) => name.startsWith('assets/cover/'))).toBe(false);
  });

  it('las huellas cubren los datos de la presentación', async () => {
    const { files, timeline } = await pack(presentationProject());
    const hash = createHash('sha256').update(files.get('project.json')!).digest('hex');
    expect(timeline.sources['project.json']).toBe(hash);
    expect(new TextDecoder().decode(files.get('project.json'))).toContain('"presentation"');
  });
});

describe('proyectos incompletos', () => {
  it('se exportan marcados como no aptos para vídeo', async () => {
    const project = incompleteProject();
    const { names, json, timeline } = await pack(project);
    expect(timeline.renderable).toBe(false);
    expect(timeline.problems).toHaveLength(3);
    expect(timeline.states).toEqual([]);
    expect(names.some(isFrame)).toBe(false);
    expect(json<ProjectFile>('project.json').events).toEqual(project.events);
  });

  it('también los recién creados', async () => {
    const { timeline } = await pack(createProject({ name: 'Nuevo' }));
    expect(timeline).toMatchObject({ renderable: false, states: [] });
  });
});

it.each([
  ['Final', '2026-12-07', '2026-12-07 Final.zip'],
  ['A/B: "ida" <1>?', '', 'A B ida 1.zip'],
  ['???', '', 'partido.zip'],
  ['🏐'.repeat(100), '', `${'🏐'.repeat(80)}.zip`],
])('nombre de archivo de %s', (name, date, expected) => {
  expect(exportFileName({ match: { ...sampleProject().match, name, date } })).toBe(expected);
});

describe('patrocinadores', () => {
  const states = ({ timeline }: { timeline: TimelineFile }, index: number) => {
    const piece = timeline.sponsors!.pieces[index]!;
    return piece.kind === 'frames' ? piece.states.map(({ fromMs, frame }) => [fromMs, frame]) : [];
  };

  it('sus logos, sus piezas de abajo arriba y la pantalla final', async () => {
    const { names, files, json, text, timeline } = await pack(sponsorsProject());
    expect(names).toContain('assets/sponsors/goxua.png');
    expect(files.get('assets/sponsors/optica-mar.png')).toEqual(sponsorsProject().sponsors![1]!.logo.png);
    expect(json<ProjectFile>('project.json').sponsors![0]).toEqual({
      id: 'goxua',
      name: 'Panadería Goxua',
      slogan: 'Pan de siempre',
      updatedAt: '2026-12-01T10:00:00.000Z',
      logo: { file: 'assets/sponsors/goxua.png', width: 16, height: 16 },
    });
    // La barra, debajo de las demás.
    expect(timeline.sponsors!.pieces.map(({ kind }) => kind)).toEqual([
      'ticker',
      'frames',
      'frames',
      'frames',
      'frames',
    ]);
    expect(timeline.closing!.durationMs).toBe(3000);
    expect(texts(text(timeline.closing!.frame))).toEqual(['Gracias a nuestros patrocinadores']);
    const drawn = names.filter((name) => name.startsWith('overlay/sponsors/'));
    const used = timeline.sponsors!.pieces.flatMap((piece) =>
      piece.kind === 'ticker' ? [piece.strip] : piece.states.flatMap(({ frame }) => frame ?? []),
    );
    expect(new Set([...used, timeline.closing!.frame])).toEqual(new Set(drawn));
  });

  it('cada imagen mide lo que dice su pieza', async () => {
    const { text, timeline } = await pack(sponsorsProject());
    for (const piece of timeline.sponsors!.pieces) {
      const frames = piece.kind === 'ticker' ? [piece.strip] : piece.states.map(({ frame }) => frame);
      for (const frame of frames) {
        if (frame === null) continue;
        expect(text(frame)).toContain(` width="${piece.size.width}" height="${piece.size.height}" `);
      }
    }
  });

  it('los estados: reutilizan imágenes y dejan huecos', async () => {
    const packed = await pack(sponsorsProject());
    const frame = (number: number) => `overlay/sponsors/000${number}.svg`;
    expect(packed.timeline.sponsors!.pieces[0]).toMatchObject({
      edge: 'bottom',
      speed: 1 / 12,
      intervals: [
        { fromMs: 60_000, toMs: 70_000 },
        { fromMs: 120_000, toMs: null },
      ],
    });
    // El logo fijo, hasta el final de la grabación.
    expect(states(packed, 1)).toEqual([[0, frame(2)]]);
    expect(states(packed, 2)).toEqual([
      [5000, frame(3)],
      [15_000, frame(4)],
      [25_000, frame(3)],
      [35_000, frame(4)],
      [40_000, null],
    ]);
    expect(states(packed, 3)).toEqual([
      [60_000, frame(5)],
      [65_000, null],
      [120_000, frame(6)],
      [125_000, null],
    ]);
    // El tiempo muerto y el descanso.
    expect(states(packed, 4)).toEqual([
      [27_000, frame(7)],
      [37_000, null],
      [40_000, frame(7)],
      [45_000, null],
    ]);
  });

  it('el número de imágenes no depende de lo que dure la grabación', async () => {
    const project = sponsorsProject();
    const long = { ...project, match: { ...project.match, videoDurationMs: 2 * 60 * 60 * 1000 } };
    const count = async (one: Project) => (await pack(one)).names.filter((name) => name.startsWith('overlay/sponsors/')).length;
    expect(await count(long)).toBe(await count(project));
    expect(await count({ ...project, match: { ...project.match, videoDurationMs: null } })).toBe(await count(project));
  });

  it('versión 6 solo si hay alguna pieza', async () => {
    const version = async (project: Project) =>
      (await pack(project)).json<VersionFile>('metadata/version.json').schema_version;
    const project = sponsorsProject();
    expect(await version(project)).toBe(6);
    expect(await version({ ...project, sponsorPieces: [] })).toBe(3);
    expect(await version({ ...customCoverProject(), sponsors: project.sponsors! })).toBe(5);
    expect(await version({ ...friendlyProject(), sponsors: project.sponsors!, sponsorPieces: project.sponsorPieces! })).toBe(6);
  });

  it('sin piezas, el vídeo se genera como siempre aunque haya patrocinadores elegidos', async () => {
    const project = { ...sponsorsProject(), sponsorPieces: [] };
    const { names, timeline } = await pack(project);
    expect(names).toContain('assets/sponsors/goxua.png');
    expect(names.some((name) => name.startsWith('overlay/sponsors/'))).toBe(false);
    expect(timeline).not.toHaveProperty('sponsors');
    expect(timeline).not.toHaveProperty('closing');
  });

  it('una pieza sin patrocinadores no se incluye, ni nada si no es apto para vídeo', async () => {
    const project = sponsorsProject();
    const empty = project.sponsorPieces!.map((piece) => ({ ...piece, sponsorIds: [] }));
    expect((await pack({ ...project, sponsorPieces: empty })).timeline).not.toHaveProperty('sponsors');
    expect((await pack({ ...project, events: [] })).timeline).not.toHaveProperty('closing');
  });
});

describe('rotación (versión 8)', () => {
  it('el marcador del vídeo es idéntico con ella y sin ella', async () => {
    const project = rotationProject();
    expect(replay(project).flatMap(({ issues }) => issues)).toEqual([]);
    const [plain, rotated] = await Promise.all([pack(sampleProject()), pack(project)]);
    // `sources` son las huellas de los archivos de origen, que sí cambian.
    expect({ ...rotated.timeline, sources: null }).toEqual({ ...plain.timeline, sources: null });
    const frames = ({ names, text }: typeof plain) => names.filter(isFrame).map((name) => [name, text(name)]);
    expect(frames(rotated)).toEqual(frames(plain));
  });
});
