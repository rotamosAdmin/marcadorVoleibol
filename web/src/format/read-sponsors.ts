// Lee y valida por completo un archivo de la biblioteca de patrocinadores, sin guardar nada.
import {
  SPONSOR_LIBRARY_FORMAT,
  SPONSOR_LIBRARY_VERSION,
  sponsorLogoFile,
} from './export-sponsors';
import { checkSponsorText, isSponsorId, type Sponsor } from '../domain/sponsor';
import { LOGO_MAX_SIDE } from '../domain/team-logo';
import { PackageError } from './package-error';
import { readPng } from './read-package';
import { openZip } from './zip-reader';

/** Descomprimido: de sobra para cientos de logos de 1024 px. */
const MAX_SPONSOR_FILE_BYTES = 100 * 1024 * 1024;
const MAX_SPONSORS_IN_FILE = 200;

const NOT_A_LIBRARY = 'El archivo no es una biblioteca de patrocinadores.';

export type SponsorFileResult =
  | { readonly ok: true; readonly sponsors: Sponsor[] }
  | { readonly ok: false; readonly error: string };

export async function readSponsors(
  file: Blob,
  maxBytes = MAX_SPONSOR_FILE_BYTES,
): Promise<SponsorFileResult> {
  try {
    const zip = await openZip(file, maxBytes);
    const bytes = await zip.read('sponsors.json');
    if (!bytes) throw new PackageError(NOT_A_LIBRARY);
    const sponsors: Sponsor[] = [];
    for (const entry of listOf(parseJson(bytes))) sponsors.push(await readSponsor(entry, zip.read));
    return { ok: true, sponsors };
  } catch (error) {
    if (error instanceof PackageError) return { ok: false, error: error.message };
    console.error('No se ha podido leer la biblioteca de patrocinadores', error);
    return { ok: false, error: 'No se ha podido leer el archivo.' };
  }
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new PackageError(NOT_A_LIBRARY);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Las entradas, comprobada la cabecera y la versión. */
function listOf(content: unknown): unknown[] {
  if (!isObject(content) || content.format !== SPONSOR_LIBRARY_FORMAT) {
    throw new PackageError(NOT_A_LIBRARY);
  }
  const { version, sponsors } = content;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new PackageError(NOT_A_LIBRARY);
  }
  if (version > SPONSOR_LIBRARY_VERSION) {
    throw new PackageError(
      'El archivo se creó con una versión posterior de Marcador y hace falta una aplicación más reciente.',
    );
  }
  if (!Array.isArray(sponsors)) throw new PackageError(NOT_A_LIBRARY);
  if (sponsors.length > MAX_SPONSORS_IN_FILE) {
    throw new PackageError(`El archivo tiene más de ${MAX_SPONSORS_IN_FILE} patrocinadores.`);
  }
  const ids = new Set<unknown>();
  for (const entry of sponsors) {
    const id = isObject(entry) ? entry.id : undefined;
    // Con dos iguales, el logo de uno pisaría al del otro.
    if (ids.has(id)) throw new PackageError(NOT_A_LIBRARY);
    ids.add(id);
  }
  return sponsors;
}

async function readSponsor(
  entry: unknown,
  read: (name: string) => Promise<Uint8Array<ArrayBuffer> | null>,
): Promise<Sponsor> {
  const logo = isObject(entry) ? entry.logo : undefined;
  if (
    !isObject(entry) ||
    !isSponsorId(entry.id) ||
    typeof entry.name !== 'string' ||
    typeof entry.slogan !== 'string' ||
    typeof entry.updatedAt !== 'string' ||
    Number.isNaN(Date.parse(entry.updatedAt)) ||
    !isObject(logo) ||
    logo.file !== sponsorLogoFile(entry.id) ||
    !Number.isInteger(logo.width) ||
    !Number.isInteger(logo.height)
  ) {
    throw new PackageError(NOT_A_LIBRARY);
  }
  const text = checkSponsorText(entry.name, entry.slogan);
  if (!text.ok) throw new PackageError(`Un patrocinador del archivo no es válido: ${text.error}`);

  const invalid = (file: string) => `El logo ${file} del archivo no es válido.`;
  const image = await readPng(
    async (name) => {
      const bytes = await read(name);
      if (!bytes) throw new PackageError(`Falta el logo ${name} del archivo.`);
      return bytes;
    },
    { file: logo.file, width: logo.width as number, height: logo.height as number },
    LOGO_MAX_SIDE,
    invalid,
  );
  return { id: entry.id, name: text.name, slogan: text.slogan, logo: image, updatedAt: entry.updatedAt };
}
