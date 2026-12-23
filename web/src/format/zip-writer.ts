// Escritura de ZIP con la compresión del navegador. Los nombres deben ser ASCII.
import { crc32 } from '../util/crc32';

export interface ZipFile {
  readonly name: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

const VERSION = 20;
const DEFLATE = 8;
/** 1 de enero de 1980: el formato exige una fecha; la de verdad está en `metadata/version.json`. */
const DATE = 0x21;
/** Sin la extensión ZIP64. */
const MAX_SIZE = 0xffffffff;
const MAX_FILES = 0xffff;

export async function createZip(files: readonly ZipFile[]): Promise<Blob> {
  const contents: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const { name, bytes } of files) {
    const nameBytes = new TextEncoder().encode(name);
    const compressed = await deflate(bytes);
    // Lo que comparten las dos cabeceras.
    const common = [
      ...u16(VERSION),
      ...u16(0), // opciones
      ...u16(DEFLATE),
      ...u16(0), // hora
      ...u16(DATE),
      ...u32(crc32(bytes)),
      ...u32(compressed.size),
      ...u32(bytes.length),
      ...u16(nameBytes.length),
      ...u16(0), // datos extra
    ];
    const localHeader = Uint8Array.from([...u32(0x04034b50), ...common, ...nameBytes]);
    const directoryHeader = Uint8Array.from([
      ...u32(0x02014b50),
      ...u16(VERSION),
      ...common,
      ...u16(0), // comentario
      ...u16(0), // disco
      ...u16(0), // atributos internos
      ...u32(0), // atributos externos
      ...u32(offset),
      ...nameBytes,
    ]);
    contents.push(localHeader, compressed);
    directory.push(directoryHeader);
    offset += localHeader.length + compressed.size;
    directorySize += directoryHeader.length;
  }

  if (files.length >= MAX_FILES || offset + directorySize >= MAX_SIZE) {
    throw new Error('El paquete es demasiado grande.');
  }
  const end = Uint8Array.from([
    ...u32(0x06054b50),
    ...u16(0), // disco
    ...u16(0), // disco del índice
    ...u16(files.length),
    ...u16(files.length),
    ...u32(directorySize),
    ...u32(offset),
    ...u16(0), // comentario
  ]);
  return new Blob([...contents, ...directory, end], { type: 'application/zip' });
}

function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Blob> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Response(stream).blob();
}

/** En el orden de bytes del formato: del menos al más significativo. */
function u16(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff];
}

function u32(value: number): number[] {
  return [...u16(value), ...u16(value >>> 16)];
}
