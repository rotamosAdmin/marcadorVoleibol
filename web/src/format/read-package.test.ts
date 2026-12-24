import { describe, expect, it } from 'vitest';
import { createProject } from '../domain/create-project';
import { SCHEMA_VERSION } from '../domain/package-format';
import type { Project } from '../domain/project';
import { exportProject, packageFiles } from './export-project';
import {
  customCoverProject,
  incompleteProject,
  presentationProject,
  SAMPLE_OPTIONS,
  packSetting,
  packWith,
  sampleProject,
  sponsorsProject,
} from './sample-project.testing';
import { createZip } from './zip-writer';
import { migrate, type Migration } from './migrations';
import { readPackage } from './read-package';

const pack = (project: Project) => exportProject(project, SAMPLE_OPTIONS);

async function errorOf(file: Blob): Promise<string> {
  const result = await readPackage(file);
  return result.ok ? 'Se ha aceptado.' : result.error;
}

function isolatedSet(): Project {
  const project = sampleProject();
  const previousSets = { kind: 'won', won: { A: 0, B: 1 } } as const;
  return { ...project, initialState: { ...project.initialState, previousSets } };
}

function withPreviousSets(): Project {
  const project = sampleProject();
  const designs = project.designs.map((design) => ({
    ...design,
    visible: { ...design.visible, previousSets: true },
  }));
  return { ...project, designs };
}

function withFinish(finish: 'flat' | 'broadcast'): Project {
  const project = sampleProject();
  return { ...project, designs: project.designs.map((design) => ({ ...design, finish })) };
}

describe('readPackage', () => {
  it.each([
    ['completo', sampleProject()],
    ['incompleto', incompleteProject()],
    ['recién creado', createProject({ name: 'Nuevo' })],
    ['set aislado', isolatedSet()],
    ['con sets anteriores', withPreviousSets()],
    ['con acabado televisivo', withFinish('broadcast')],
    ['con presentación', presentationProject()],
    ['con la portada personalizada', customCoverProject()],
    ['importado de la nube', { ...sampleProject(), liveSource: { code: 'ABC234', setNumber: 2 } }],
    ['importado entero de la nube', { ...sampleProject(), liveSource: { code: 'ABC234', setNumber: null } }],
  ])('devuelve un proyecto idéntico: %s', async (_, project) => {
    expect(await readPackage(await pack(project))).toEqual({ ok: true, project });
  });

  it('solo necesita los archivos de origen', async () => {
    const file = await packWith({ 'overlay/timeline.json': null, 'overlay/frames/0001.svg': null });
    expect(await readPackage(file)).toEqual({ ok: true, project: sampleProject() });
  });

  it('sin la opción de sets anteriores, está desactivada', async () => {
    const path = 'designs.0.visible.previousSets';
    const file = await packSetting('design/scoreboard.json', path, undefined);
    expect(await readPackage(file)).toEqual({ ok: true, project: sampleProject() });
  });

  it('sin el acabado, es plano', async () => {
    const file = await packSetting('design/scoreboard.json', 'designs.1.finish', undefined);
    expect(await readPackage(file)).toEqual({ ok: true, project: withFinish('flat') });
  });

  it('descarta lo que no conoce', async () => {
    const file = await packSetting('project.json', 'extra', 1);
    expect(await readPackage(file)).toEqual({ ok: true, project: sampleProject() });
  });

  it.each([
    ['un código que no es de lectura', { code: 'abc', setNumber: 1 }],
    ['un set que no es un número', { code: 'ABC234', setNumber: '2' }],
  ])('rechaza el origen en la nube con %s', async (_, liveSource) => {
    expect(await errorOf(await packSetting('project.json', 'liveSource', liveSource))).toContain('liveSource');
  });

  it('no es un ZIP', async () => {
    expect(await errorOf(new Blob(['hola']))).toContain('no es un ZIP');
  });

  it.each([
    'metadata/version.json',
    'project.json',
    'design/scoreboard.json',
    'assets/team_a_logo.png',
  ])('falta o está dañado %s', async (name) => {
    expect(await errorOf(await packWith({ [name]: null }))).toContain(`falta el archivo ${name}`);
    const error = await errorOf(await packWith({ [name]: '{"a":' }));
    expect(error).toContain(name);
    expect(error).toMatch(/dañado|no es válido/);
  });

  describe('portada personalizada', () => {
    /** Paquete del proyecto con la portada personalizada, con cambios en sus archivos. */
    async function packCover(
      change: (design: Record<string, unknown>) => void,
      files: Record<string, Uint8Array | null> = {},
    ): Promise<Blob> {
      const list = await packageFiles(customCoverProject(), SAMPLE_OPTIONS);
      return createZip(
        list.flatMap((file) => {
          if (file.name === 'project.json') {
            const content = JSON.parse(new TextDecoder().decode(file.bytes)) as {
              presentation: { cover: { design: Record<string, unknown> } };
            };
            change(content.presentation.cover.design);
            return [{ ...file, bytes: new TextEncoder().encode(JSON.stringify(content)) }];
          }
          const replaced = files[file.name];
          if (replaced === null) return [];
          return [replaced ? { ...file, bytes: new Uint8Array(replaced) } : file];
        }),
      );
    }
    const elements = (design: Record<string, unknown>) => design.elements as Record<string, unknown>[];
    /** PNG de esas medidas; basta con la cabecera. */
    const pngOf = (width: number, height: number) => {
      const bytes = new Uint8Array(33);
      bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
      new DataView(bytes.buffer).setUint32(16, width);
      new DataView(bytes.buffer).setUint32(20, height);
      return bytes;
    };

    it('admite una imagen que ocupa la portada entera', async () => {
      const file = await packCover(
        (design) => ((design.images as Record<string, Record<string, number>>).pabellon = {
          ...(design.images as Record<string, Record<string, number>>).pabellon,
          width: 1920,
          height: 1080,
        }),
        { 'assets/cover/pabellon.png': pngOf(1920, 1080) },
      );
      const result = await readPackage(file);
      expect(result.ok && result.project.presentation.cover.design!.images.pabellon!.width).toBe(1920);
    });

    it.each<[string, (design: Record<string, unknown>) => void, Record<string, Uint8Array | null>, string]>([
      ['falta una imagen', () => {}, { 'assets/cover/cartel.png': null }, 'falta el archivo assets/cover/cartel.png'],
      ['una imagen no es un PNG', () => {}, { 'assets/cover/cartel.png': new Uint8Array([1, 2]) }, 'assets/cover/cartel.png del paquete no es válida'],
      [
        'una imagen pasa de 1920',
        (design) => ((design.images as Record<string, Record<string, number>>).cartel = {
          file: 'assets/cover/cartel.png' as unknown as number,
          width: 1921,
          height: 16,
        }),
        { 'assets/cover/cartel.png': pngOf(1921, 16) },
        'assets/cover/cartel.png del paquete no es válida',
      ],
      ['un elemento usa una imagen que no está', (design) => delete (design.images as Record<string, unknown>).cartel, {}, 'images'],
      [
        'sobra una imagen',
        (design) => (elements(design).at(-1)!.image = 'pabellon'),
        {},
        'images',
      ],
      [
        'una imagen apunta a otro archivo',
        (design) => ((design.images as Record<string, Record<string, unknown>>).cartel!.file = 'assets/team_a_logo.png'),
        {},
        'cartel',
      ],
      ['un identificador de imagen que no vale como nombre de archivo', (design) => {
        design.images = { '../x': { file: 'assets/cover/../x.png', width: 1, height: 1 } };
        elements(design).at(-1)!.image = '../x';
        design.background = { kind: 'transparent' };
      }, {}, 'image'],
      ['dos elementos del mismo dato', (design) => elements(design).push({ ...elements(design)[0]!, id: 'otro' }), {}, 'elements'],
      ['un elemento de un dato con texto', (design) => (elements(design)[0]!.text = 'x'), {}, 'elements'],
      ['una caja sin tamaño', (design) => (elements(design)[0]!.box = { x: 0, y: 0, width: 0, height: 5 }), {}, 'box'],
      ['una plantilla desconocida', (design) => (design.template = 'otra'), {}, 'template'],
      ['un fondo desconocido', (design) => (design.background = { kind: 'video' }), {}, 'background'],
      ['un velo opaco de más', (design) => (design.veil = { color: '#000000', opacity: 2 }), {}, 'veil'],
      ['encima del vídeo sin momento', (design) => (design.placement = { kind: 'over' }), {}, 'placement'],
    ])('rechaza la portada si %s', async (_, change, files, expected) => {
      expect(await errorOf(await packCover(change, files))).toContain(expected);
    });

    it('descarta lo que no conoce del estilo', async () => {
      const file = await packCover((design) => (elements(design)[0]!.style = { shadow: 1 }));
      const result = await readPackage(file);
      expect(result.ok && result.project.presentation.cover.design!.elements[0]!.style).toEqual({});
    });

    it('un paquete de la versión 3 tiene la portada clásica antes de la grabación', async () => {
      const file = await packWith({ 'metadata/version.json': '{"schema_version": 3}' });
      const result = await readPackage(file);
      expect(result.ok && result.project.presentation.cover).toEqual(sampleProject().presentation.cover);
      expect(result.ok && result.project.presentation.cover).not.toHaveProperty('design');
    });
  });

  describe('patrocinadores', () => {
    type Content = { sponsors: Record<string, unknown>[]; sponsorPieces: Record<string, unknown>[] };
    async function packSponsors(
      change: (content: Content) => void,
      removed: readonly string[] = [],
    ): Promise<Blob> {
      const files = await packageFiles(sponsorsProject(), SAMPLE_OPTIONS);
      return createZip(
        files.flatMap((file) => {
          if (removed.includes(file.name)) return [];
          if (file.name !== 'project.json') return [file];
          const content = JSON.parse(new TextDecoder().decode(file.bytes)) as Content;
          change(content);
          return [{ ...file, bytes: new TextEncoder().encode(JSON.stringify(content)) }];
        }),
      );
    }
    const piece = (content: Content, kind: string) =>
      content.sponsorPieces.find((one) => one.kind === kind)!;

    it('ida y vuelta, sin necesitar la biblioteca', async () => {
      const project = sponsorsProject();
      expect(await readPackage(await pack(project))).toEqual({ ok: true, project });
    });

    it('con patrocinadores y sin piezas', async () => {
      const project = { ...sponsorsProject(), sponsorPieces: [] };
      expect(await readPackage(await pack(project))).toEqual({ ok: true, project });
    });

    it('sin patrocinadores, el proyecto no tiene esos campos', async () => {
      const result = await readPackage(await pack(sampleProject()));
      expect(result.ok && result.project).not.toHaveProperty('sponsors');
      expect(result.ok && result.project).not.toHaveProperty('sponsorPieces');
    });

    it.each<[string, (content: Content) => void, string]>([
      ['un identificador que no vale como nombre de archivo', ({ sponsors }) => (sponsors[0]!.id = '../x'), 'sponsors'],
      ['un logo que apunta a otro archivo', ({ sponsors }) => ((sponsors[0]!.logo as Record<string, unknown>).file = 'assets/team_a_logo.png'), 'logo'],
      ['un logo con otras medidas', ({ sponsors }) => ((sponsors[0]!.logo as Record<string, unknown>).width = 5), 'assets/sponsors/goxua.png'],
      ['un patrocinador sin nombre', ({ sponsors }) => (sponsors[0]!.name = ' '), 'name'],
      ['un lema de 81 caracteres', ({ sponsors }) => (sponsors[0]!.slogan = 'a'.repeat(81)), 'slogan'],
      ['un patrocinador repetido', ({ sponsors }) => sponsors.push(sponsors[0]!), 'sponsors'],
      ['una pieza desconocida', (content) => (piece(content, 'fixed').kind = 'video'), 'kind'],
      ['una pieza con un patrocinador que no está', (content) => (piece(content, 'fixed').sponsorIds = ['z']), 'no está en el proyecto'],
      ['una opacidad del 5 %', (content) => (piece(content, 'fixed').opacity = 0.05), 'opacity'],
      ['un carrusel cada 4 segundos', (content) => (piece(content, 'carousel').everyMs = 4000), 'everyMs'],
      ['un intervalo al revés', (content) => (piece(content, 'carousel').window = { kind: 'range', fromMs: 9, toMs: 3 }), 'antes de empezar'],
      ['una cortinilla de 31 segundos', (content) => (piece(content, 'bumper').durationMs = 31_000), 'durationMs'],
      ['un panel de 9 segundos', (content) => (piece(content, 'breaks').timeoutMs = 9000), 'timeoutMs'],
      ['una pantalla final de 2 segundos', (content) => (piece(content, 'closing').durationMs = 2000), 'durationMs'],
      ['una barra más rápida de lo que hay', (content) => (piece(content, 'ticker').speed = 'turbo'), 'speed'],
      ['nueve piezas', ({ sponsorPieces }) => {
        for (const id of ['x', 'y', 'z']) sponsorPieces.push({ ...sponsorPieces[0]!, id });
      }, '8 piezas'],
    ])('rechaza %s', async (_, change, expected) => {
      expect(await errorOf(await packSponsors(change))).toContain(expected);
    });

    it('rechaza el paquete si falta un logo', async () => {
      const file = await packSponsors(() => {}, ['assets/sponsors/optica-mar.png']);
      expect(await errorOf(file)).toContain('assets/sponsors/optica-mar.png');
    });
  });

  it('versión futura, aunque el resto sea irreconocible', async () => {
    const file = await packWith({
      'metadata/version.json': `{"schema_version": ${SCHEMA_VERSION + 1}}`,
      'project.json': null,
    });
    expect(await errorOf(file)).toContain('aplicación más reciente');
  });

  it.each(['null', '{}', '{"schema_version": "1"}', '{"schema_version": 0}'])(
    'versión no válida: %s',
    async (content) => {
      const file = await packWith({ 'metadata/version.json': content });
      expect(await errorOf(file)).toContain('versión válida');
    },
  );

  it('contenido excesivo', async () => {
    const file = await packWith({ 'project.json': ' '.repeat(60 * 1024 * 1024) });
    expect(file.size).toBeLessThan(1024 * 1024);
    expect(await errorOf(file)).toContain('ocupa demasiado');
  });

  it.each<[string, unknown]>([
    ['id', '../x'],
    ['id', undefined],
    ['updatedAt', 'ayer'],
    ['rules.playAllSets', 'sí'],
    ['match', null],
    ['match.name', ' '],
    ['match.videoDurationMs', 1.5],
    ['teams.A.colors.primary', 'url(http://x)'],
    ['teams.A.logo.file', 'assets/team_b_logo.png'],
    ['teams.B', undefined],
    ['rules.bestOf', 4],
    ['rules.sets.0.targetPoints', 0],
    ['initialState.serving', 'C'],
    ['initialState.previousSets.kind', 'toString'],
    ['initialState.score.A', -1],
    ['initialState.timeouts', undefined],
    ['rules.sets.0.maxTimeouts', -1],
    ['rules.sets.0.maxTimeouts', 6],
    ['events.5.team', undefined],
    ['events.0.payload.timeouts', undefined],
    ['events', {}],
    ['events.0', null],
    ['events.0.type', 'otro'],
    ['events.0.payload.score', { A: 1 }],
    ['events.1.team', undefined],
    ['events.1.videoTimeMs', undefined],
    ['events.1.videoTimeMs', '10'],
    ['overlay.start', ''],
    ['overlay.endMs', -1],
    ['match.time', '25:00'],
    ['match.time', '9:30'],
    ['match.venue', undefined],
    ['teams.A.players', undefined],
    ['teams.A.players', [{ number: 100, name: '', libero: false }]],
    ['teams.A.players', [{ number: 1.5, name: '', libero: false }]],
    ['teams.B.players', [{ number: 1, name: 'Ane' }]],
    ['teams.A.name', 'a'.repeat(101)],
    ['teams.A.abbreviation', 'a'.repeat(101)],
    ['teams.B.shortName', 'a'.repeat(5000)],
    ['teams.A.players', [{ number: 1, name: 'a'.repeat(101), libero: false }]],
    ['presentation', undefined],
    ['presentation.cover.durationMs', 2999],
    ['presentation.lineup.durationMs', 30_001],
    ['presentation.lineup.enabled', 'sí'],
  ])('project.json con %s = %j', async (path, value) => {
    const error = await errorOf(await packSetting('project.json', path, value));
    expect(error).toContain(`project.json → ${path.split('.')[0]}`);
  });

  it('nombres de 100 caracteres: se aceptan', async () => {
    const long = 'a'.repeat(100);
    const file = await packSetting('project.json', 'teams.A.name', long);
    const result = await readPackage(file);
    expect(result.ok && result.project.teams.A.name).toBe(long);
  });

  it.each<[string, unknown]>([
    ['designs', null],
    ['designs.0.fontFamily', 'Comic Sans'],
    ['designs.0.opacity', 2],
    ['designs.0.sizes.score', null],
    ['designs.0.position.anchor', 'top'],
    ['designs.0.position.offsetX', -1],
    ['designs.0.position.offsetY', 100.5],
    ['designs.0.nameStyle', 'otro'],
    ['designs.0.visible.timeouts', undefined],
    ['designs.0.visible.previousSets', 1],
    ['designs.0.finish', 'brillante'],
    ['designs.0.scale', 0],
  ])('design/scoreboard.json con %s = %j', async (path, value) => {
    const error = await errorOf(await packSetting('design/scoreboard.json', path, value));
    expect(error).toContain('design/scoreboard.json → designs');
  });

  it.each<[string, unknown]>([
    ['designs', []],
    ['designs.1.id', 'otro'],
  ])('falta el diseño activo: %s = %j', async (path, value) => {
    const file = await packSetting('design/scoreboard.json', path, value);
    expect(await errorOf(file)).toContain('no contiene el diseño');
  });

  it('identificadores de evento repetidos', async () => {
    const id = sampleProject().events[1]!.id;
    expect(await errorOf(await packSetting('project.json', 'events.0.id', id))).toContain('events');
  });

  it('dorsal repetido: se explica', async () => {
    const players = [7, 3, 7].map((number) => ({ number, name: '', libero: false }));
    const file = await packSetting('project.json', 'teams.B.players', players);
    expect(await errorOf(file)).toBe(
      'La alineación de Los <Tigres> no es válida. El dorsal 7 está repetido: cada deportista ' +
        'necesita uno distinto.',
    );
  });

  it('más de 14 jugadoras', async () => {
    const players = Array.from({ length: 15 }, (_, number) => ({ number, name: '', libero: false }));
    const file = await packSetting('project.json', 'teams.A.players', players);
    expect(await errorOf(file)).toContain('Como mucho, 14 personas por equipo.');
  });

  it('estado inicial imposible', async () => {
    const file = await packSetting('project.json', 'initialState.setNumber', 4);
    expect(await errorOf(file)).toContain('Para empezar en el set 4');
  });

  it('las medidas del escudo no son las del PNG', async () => {
    const file = await packSetting('project.json', 'teams.A.logo.width', 17);
    expect(await errorOf(file)).toContain('assets/team_a_logo.png');
  });
});

describe('migrate', () => {
  const step = (name: string): Migration => (raw) => ({
    ...raw,
    project: `${String(raw.project)} ${name}`,
  });

  it.each([
    [1, ' 1→2 2→3'],
    [2, ' 2→3'],
    [3, ''],
  ])('desde la versión %i encadena las que faltan', (from, expected) => {
    const raw = { project: '', scoreboard: null };
    expect(migrate(raw, from, [step('1→2'), step('2→3')], 3).project).toBe(expected);
  });
});
