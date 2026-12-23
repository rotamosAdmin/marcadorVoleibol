// Lectura segura de ZIP (D9): se accede a los archivos por su nombre, con un límite de tamaño y
// comprobando su integridad. El ZIP no se carga entero en memoria.
import { crc32 } from '../util/crc32';
import { PackageError } from './package-error';

export interface ZipReader {
  readonly names: readonly string[];
  /** `null` si no está. */
  read(name: string): Promise<Uint8Array<ArrayBuffer> | null>;
}

interface Entry {
  readonly flags: number;
  readonly method: number;
  readonly crc: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly offset: number;
}

const END_SIZE = 22;
const DIRECTORY_HEADER_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
const MAX_COMMENT = 0xffff;
const MAX_DIRECTORY = 16 * 1024 * 1024;
const STORED = 0;
const DEFLATED = 8;

const damaged = () => new PackageError('El archivo está dañado o incompleto.');

/** `maxBytes`: lo que puede ocupar, descomprimido, todo lo que se lea. */
export async function openZip(file: Blob, maxBytes: number): Promise<ZipReader> {
  const entries = await readDirectory(file);
  let available = maxBytes;
  return {
    names: [...entries.keys()],
    async read(name) {
      const entry = entries.get(name);
      if (!entry) return null;
      available -= entry.size;
      if (available < 0) {
        throw new PackageError('El contenido del archivo ocupa demasiado y no se puede importar.');
      }
      return readEntry(file, entry);
    },
  };
}

async function readDirectory(file: Blob): Promise<Map<string, Entry>> {
  const tail = await view(file, Math.max(0, file.size - END_SIZE - MAX_COMMENT), file.size);
  let end = tail.byteLength - END_SIZE;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) {
    // Un ZIP cortado conserva el principio, pero no el índice, que va al final.
    const isZip = file.size >= 4 && (await view(file, 0, 4)).getUint32(0, true) === 0x04034b50;
    throw isZip ? damaged() : new PackageError('El archivo no es un ZIP.');
  }

  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  if (size > MAX_DIRECTORY || start + size > file.size) throw damaged();

  const directory = await view(file, start, start + size);
  const entries = new Map<string, Entry>();
  let at = 0;
  for (let index = 0; index < count; index++) {
    const nameAt = at + DIRECTORY_HEADER_SIZE;
    if (nameAt > size || directory.getUint32(at, true) !== 0x02014b50) throw damaged();
    const nameLength = directory.getUint16(at + 28, true);
    const extraLength = directory.getUint16(at + 30, true);
    const commentLength = directory.getUint16(at + 32, true);
    const next = nameAt + nameLength + extraLength + commentLength;
    if (next > size) throw damaged();
    const name = new TextDecoder().decode(new Uint8Array(directory.buffer, nameAt, nameLength));
    // Con dos iguales, cada programa podría leer uno distinto.
    if (entries.has(name)) throw damaged();
    entries.set(name, {
      flags: directory.getUint16(at + 8, true),
      method: directory.getUint16(at + 10, true),
      crc: directory.getUint32(at + 16, true),
      compressedSize: directory.getUint32(at + 20, true),
      size: directory.getUint32(at + 24, true),
      offset: directory.getUint32(at + 42, true),
    });
    at = next;
  }
  return entries;
}

async function readEntry(file: Blob, entry: Entry): Promise<Uint8Array<ArrayBuffer>> {
  if (entry.flags & 1) throw new PackageError('El archivo está protegido con contraseña.');
  if (entry.method !== STORED && entry.method !== DEFLATED) throw damaged();

  const headerEnd = entry.offset + LOCAL_HEADER_SIZE;
  if (headerEnd > file.size) throw damaged();
  const header = await view(file, entry.offset, headerEnd);
  if (header.getUint32(0, true) !== 0x04034b50) throw damaged();
  const start = headerEnd + header.getUint16(26, true) + header.getUint16(28, true);
  const end = start + entry.compressedSize;
  if (end > file.size) throw damaged();

  const data = file.slice(start, end).stream();
  const bytes = await collect(
    entry.method === STORED ? data : data.pipeThrough(new DecompressionStream('deflate-raw')),
    entry.size,
  );
  if (crc32(bytes) !== entry.crc) throw damaged();
  return bytes;
}

/** El tamaño declarado puede ser falso: se deja de leer en cuanto se supera. */
async function collect(
  stream: ReadableStream<Uint8Array>,
  size: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw damaged();
    });
    if (done) break;
    length += value.length;
    if (length > size) {
      reader.cancel().catch(() => {});
      throw damaged();
    }
    chunks.push(value);
  }
  if (length !== size) throw damaged();

  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

async function view(file: Blob, start: number, end: number): Promise<DataView<ArrayBuffer>> {
  return new DataView(await file.slice(start, end).arrayBuffer());
}
