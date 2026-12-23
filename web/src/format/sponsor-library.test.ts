import { describe, expect, it, vi } from 'vitest';
import { fakePng, sampleSponsor } from '../domain/sponsor.testing';
import { readSponsors } from './read-sponsors';
import { exportSponsors, sponsorLibraryFileName } from './export-sponsors';
import { createZip, type ZipFile } from './zip-writer';

const text = (value: string) => new TextEncoder().encode(value);
const read = async (blob: Blob) => readSponsors(blob);

/** El archivo de la biblioteca con `sponsors.json` cambiado; `null` lo quita. */
async function libraryWith(change: (content: Record<string, unknown>) => void): Promise<Blob> {
  const sponsors = [sampleSponsor('Goxua', { slogan: 'Pan de siempre' })];
  const files = await filesOf(await exportSponsors(sponsors));
  const content = JSON.parse(new TextDecoder().decode(files['sponsors.json'])) as Record<string, unknown>;
  change(content);
  return zip({ ...files, 'sponsors.json': text(JSON.stringify(content)) });
}

async function filesOf(blob: Blob): Promise<Record<string, Uint8Array<ArrayBuffer>>> {
  const { openZip } = await import('./zip-reader');
  const reader = await openZip(blob, 10_000_000);
  const files: Record<string, Uint8Array<ArrayBuffer>> = {};
  for (const name of reader.names) files[name] = (await reader.read(name))!;
  return files;
}

const zip = (files: Record<string, Uint8Array<ArrayBuffer> | null>) =>
  createZip(
    Object.entries(files).flatMap(([name, bytes]): ZipFile[] => (bytes ? [{ name, bytes }] : [])),
  );

describe('exportar e importar la biblioteca', () => {
  it('ida y vuelta: los mismos patrocinadores con logos, lemas y fechas', async () => {
    const sponsors = [
      sampleSponsor('Panadería Goxua', { slogan: 'Pan de siempre', logo: fakePng(300, 100) }),
      sampleSponsor('Bar Ana', { updatedAt: '2026-12-10T08:30:00.000Z', logo: fakePng(64, 64) }),
    ];

    const result = await read(await exportSponsors(sponsors));

    expect(result).toEqual({ ok: true, sponsors: expect.arrayContaining(sponsors) });
    expect(result.ok && result.sponsors).toHaveLength(2);
  });

  it('una biblioteca vacía también se exporta y se importa', async () => {
    expect(await read(await exportSponsors([]))).toEqual({ ok: true, sponsors: [] });
  });

  it('el archivo lleva sponsors.json y un PNG por patrocinador', async () => {
    const files = await filesOf(await exportSponsors([sampleSponsor('Goxua')]));
    expect(Object.keys(files).sort()).toEqual(['logos/goxua.png', 'sponsors.json']);
  });

  it('el nombre del archivo termina en .patrocinadores.zip', () => {
    expect(sponsorLibraryFileName(new Date('2026-12-16T10:00:00Z'))).toBe(
      'Patrocinadores 2026-12-16.patrocinadores.zip',
    );
  });
});

describe('archivos que no se aceptan', () => {
  const rejected = async (file: Blob) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await read(file);
    return result.ok ? 'Se ha aceptado.' : result.error;
  };

  it('algo que no es un ZIP', async () => {
    expect(await rejected(new Blob(['hola']))).toContain('no es un ZIP');
  });

  it('un ZIP cualquiera, sin sponsors.json', async () => {
    expect(await rejected(await zip({ 'otra-cosa.txt': text('hola') }))).toContain(
      'no es una biblioteca de patrocinadores',
    );
  });

  it('un paquete de proyecto', async () => {
    const project = await zip({ 'project.json': text('{}'), 'metadata/version.json': text('{}') });
    expect(await rejected(project)).toContain('no es una biblioteca de patrocinadores');
  });

  it('un sponsors.json que no es JSON', async () => {
    expect(await rejected(await zip({ 'sponsors.json': text('{no') }))).toContain(
      'no es una biblioteca de patrocinadores',
    );
  });

  it('de una versión posterior', async () => {
    const file = await libraryWith((content) => (content.version = 99));
    expect(await rejected(file)).toContain('versión posterior');
  });

  it('con el logo cortado (un ZIP dañado)', async () => {
    const good = await exportSponsors([sampleSponsor('Goxua')]);
    const damaged = good.slice(0, Math.floor(good.size / 2));
    expect(await rejected(damaged)).toContain('dañado');
  });

  it('con un logo que falta', async () => {
    const files = await filesOf(await exportSponsors([sampleSponsor('Goxua')]));
    expect(await rejected(await zip({ ...files, 'logos/goxua.png': null }))).toContain('Falta el logo');
  });

  it('con un logo que no es un PNG', async () => {
    const files = await filesOf(await exportSponsors([sampleSponsor('Goxua')]));
    const fake = zip({ ...files, 'logos/goxua.png': text('<svg><script>alert(1)</script></svg>') });
    expect(await rejected(await fake)).toContain('no es válido');
  });

  it('con un logo cuyas medidas no son las declaradas', async () => {
    const file = await libraryWith((content) => {
      const [entry] = content.sponsors as { logo: { width: number } }[];
      entry!.logo.width = 999;
    });
    expect(await rejected(file)).toContain('no es válido');
  });

  it('con una ruta de logo que se sale de la carpeta', async () => {
    const file = await libraryWith((content) => {
      const [entry] = content.sponsors as { logo: { file: string } }[];
      entry!.logo.file = '../fuera.png';
    });
    expect(await rejected(file)).toContain('no es una biblioteca de patrocinadores');
  });

  it('con un identificador que no vale como nombre de archivo', async () => {
    const file = await libraryWith((content) => {
      (content.sponsors as { id: string }[])[0]!.id = '../x';
    });
    expect(await rejected(file)).toContain('no es una biblioteca de patrocinadores');
  });

  it('con un nombre vacío', async () => {
    const file = await libraryWith((content) => {
      (content.sponsors as { name: string }[])[0]!.name = ' ';
    });
    expect(await rejected(file)).toContain('nombre');
  });

  it('con un lema de más de 80 caracteres', async () => {
    const file = await libraryWith((content) => {
      (content.sponsors as { slogan: string }[])[0]!.slogan = 'a'.repeat(81);
    });
    expect(await rejected(file)).toContain('80');
  });

  it('con dos patrocinadores con el mismo identificador', async () => {
    const file = await libraryWith((content) => {
      content.sponsors = [...(content.sponsors as object[]), ...(content.sponsors as object[])];
    });
    expect(await rejected(file)).toContain('no es una biblioteca de patrocinadores');
  });

  it('con una lista que no es una lista', async () => {
    const file = await libraryWith((content) => (content.sponsors = 'muchos'));
    expect(await rejected(file)).toContain('no es una biblioteca de patrocinadores');
  });
});
