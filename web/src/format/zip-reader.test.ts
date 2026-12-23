import { describe, expect, it } from 'vitest';
import { createZip } from './zip-writer';
import { crc32 } from '../util/crc32';
import { openZip } from './zip-reader';

const bytes = (text: string) => new TextEncoder().encode(text);
const zip = (contents: Record<string, string>) =>
  createZip(Object.entries(contents).map(([name, text]) => ({ name, bytes: bytes(text) })));
const read = async (file: Blob, name: string, max = 1e6) => (await openZip(file, max)).read(name);

/** Copia del archivo con algunos cambios. */
async function edit(file: Blob, change: (view: DataView<ArrayBuffer>) => void): Promise<Blob> {
  const buffer = await file.arrayBuffer();
  change(new DataView(buffer));
  return new Blob([buffer]);
}

function find(view: DataView, signature: number): number {
  for (let at = 0; at <= view.byteLength - 4; at++) {
    if (view.getUint32(at, true) === signature) return at;
  }
  throw new Error('No está.');
}
const DIRECTORY = 0x02014b50;
const END = 0x06054b50;
/** Cabecera y nombre de una letra. */
const CONTENT_START = 31;

it('suma de comprobación conocida', () => {
  expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
});

it('ida y vuelta', async () => {
  const large = 'á'.repeat(300_000);
  const reader = await openZip(await zip({ 'a.txt': 'hola', 'b/c.txt': large, vacio: '' }), 1e6);
  expect(reader.names).toEqual(['a.txt', 'b/c.txt', 'vacio']);
  expect(await reader.read('a.txt')).toEqual(bytes('hola'));
  expect(new TextDecoder().decode((await reader.read('b/c.txt'))!)).toBe(large);
  expect(await reader.read('vacio')).toEqual(bytes(''));
  expect(await reader.read('no')).toBeNull();
});

it('lee archivos sin comprimir y con comentario al final', async () => {
  const original = await zip({ a: 'hola' });
  const directory = find(new DataView(await original.arrayBuffer()), DIRECTORY);
  const rebuilt = new Blob([
    original.slice(0, CONTENT_START),
    'hola',
    original.slice(directory),
    'nota',
  ]);
  const file = await edit(rebuilt, (view) => {
    const at = find(view, DIRECTORY);
    view.setUint16(at + 10, 0, true);
    view.setUint32(at + 20, 4, true);
    const end = find(view, END);
    view.setUint32(end + 16, at, true);
    view.setUint16(end + 20, 4, true);
  });
  expect(await read(file, 'a')).toEqual(bytes('hola'));
});

describe('rechaza', () => {
  it.each([
    ['vacío', ''],
    ['otro formato', 'Esto no es un ZIP, aunque sea bastante largo.'],
  ])('%s', async (_, content) => {
    await expect(openZip(new Blob([content]), 1e6)).rejects.toThrow('no es un ZIP');
  });

  it('un ZIP cortado por cualquier sitio', async () => {
    const file = await zip({ a: 'hola', b: 'adiós' });
    for (let size = 4; size < file.size; size++) {
      await expect(openZip(file.slice(0, size), 1e6)).rejects.toThrow('dañado');
    }
  });

  it('cualquier byte cambiado en el contenido', async () => {
    const file = await zip({ a: 'hola, hola, hola' });
    const end = find(new DataView(await file.arrayBuffer()), DIRECTORY);
    for (let at = CONTENT_START; at < end; at++) {
      const changed = await edit(file, (view) => view.setUint8(at, view.getUint8(at) ^ 0xff));
      await expect(read(changed, 'a')).rejects.toThrow('dañado');
    }
  });

  it('lo que supera el límite, también sumando varios archivos', async () => {
    const file = await zip({ a: 'x'.repeat(600), b: 'x'.repeat(600) });
    await expect(read(file, 'a', 500)).rejects.toThrow('ocupa demasiado');
    const reader = await openZip(file, 1000);
    await reader.read('a');
    await expect(reader.read('b')).rejects.toThrow('ocupa demasiado');
  });

  it('lo que ocupa más de lo que declara', async () => {
    const file = await edit(await zip({ a: 'x'.repeat(1e6) }), (view) =>
      view.setUint32(find(view, DIRECTORY) + 24, 10, true),
    );
    await expect(read(file, 'a', 100)).rejects.toThrow('dañado');
  });

  it('nombres repetidos', async () => {
    const twice = ['1', '2'].map((text) => ({ name: 'a', bytes: bytes(text) }));
    await expect(openZip(await createZip(twice), 1e6)).rejects.toThrow('dañado');
  });

  it('archivos cifrados', async () => {
    const file = await edit(await zip({ a: 'hola' }), (view) =>
      view.setUint16(find(view, DIRECTORY) + 8, 1, true),
    );
    await expect(read(file, 'a')).rejects.toThrow('contraseña');
  });
});
