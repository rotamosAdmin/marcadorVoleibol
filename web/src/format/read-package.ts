// Lee y valida un paquete por completo, sin guardar nada. `overlay/` no se usa: se deriva del resto.
import {
  SCHEMA_VERSION,
  type CoverDesignFile,
  type ImageFile,
  type PresentationFile,
  type SponsorFile,
  type TeamFile,
} from '../domain/package-format';
import type { CoverDesign, Presentation, Project, Team, TeamLogo } from '../domain/project';
import type { Sponsor } from '../domain/sponsor';
import { COVER_IMAGE_MAX_SIDE, LOGO_MAX_SIDE, logoFileType } from '../domain/team-logo';
import { migrate, type RawPackage } from './migrations';
import { PackageError } from './package-error';
import { parseProjectFile, parseScoreboardFile } from './project-parser';
import { openZip, type ZipReader } from './zip-reader';

/** Descomprimidos, los archivos que se leen; de sobra para dos escudos y miles de eventos. */
const MAX_PACKAGE_BYTES = 50 * 1024 * 1024;

export type PackageResult =
  | { readonly ok: true; readonly project: Project }
  | { readonly ok: false; readonly error: string };

export async function readPackage(
  file: Blob,
  maxBytes = MAX_PACKAGE_BYTES,
): Promise<PackageResult> {
  try {
    return { ok: true, project: await read(await openZip(file, maxBytes)) };
  } catch (error) {
    if (error instanceof PackageError) return { ok: false, error: error.message };
    console.error('No se ha podido leer el paquete', error);
    return { ok: false, error: 'No se ha podido leer el archivo.' };
  }
}

async function read(zip: ZipReader): Promise<Project> {
  const file = (await readJson(zip, 'metadata/version.json')) as { schema_version?: unknown } | null;
  return buildProject(
    file?.schema_version,
    async () => ({
      project: await readJson(zip, 'project.json'),
      scoreboard: await readJson(zip, 'design/scoreboard.json'),
    }),
    (name) => readRequired(zip, name),
  );
}

export type ReadFile = (name: string) => Promise<Uint8Array<ArrayBuffer>>;

/** Migra y valida un proyecto, venga de un paquete o del disco. */
export async function buildProject(
  schemaVersion: unknown,
  readSources: () => Promise<RawPackage>,
  readFile: ReadFile,
): Promise<Project> {
  // Antes que nada: el resto de uno más nuevo puede ser irreconocible.
  const version = checkVersion(schemaVersion);
  const raw = migrate(await readSources(), version);
  const { teams, presentation, sponsors, ...project } = parseProjectFile(raw.project);
  const { designs } = parseScoreboardFile(raw.scoreboard, project.activeDesignId);
  return {
    ...project,
    teams: { A: await readTeam(readFile, teams.A), B: await readTeam(readFile, teams.B) },
    presentation: await readPresentation(readFile, presentation),
    designs,
    ...(sponsors && { sponsors: await readSponsorCopies(readFile, sponsors) }),
  };
}

function checkVersion(version: unknown): number {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new PackageError('El paquete no indica una versión válida.');
  }
  if (version > SCHEMA_VERSION) {
    throw new PackageError(
      'El paquete se creó con una versión posterior de Marcador y hace falta una ' +
        'aplicación más reciente.',
    );
  }
  return version;
}

async function readJson(zip: ZipReader, name: string): Promise<unknown> {
  const bytes = await readRequired(zip, name);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new PackageError(`El archivo ${name} del paquete está dañado.`);
  }
}

async function readRequired(zip: ZipReader, name: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await zip.read(name);
  if (!bytes) {
    throw new PackageError(
      `No es un proyecto de Marcador o está incompleto: falta el archivo ${name}.`,
    );
  }
  return bytes;
}

async function readTeam(readFile: ReadFile, team: TeamFile): Promise<Team> {
  const invalid = (file: string) => `El escudo ${file} del paquete no es válido.`;
  return { ...team, logo: team.logo && (await readPng(readFile, team.logo, LOGO_MAX_SIDE, invalid)) };
}

async function readSponsorCopies(readFile: ReadFile, sponsors: readonly SponsorFile[]): Promise<Sponsor[]> {
  const invalid = (file: string) => `El logo ${file} del paquete no es válido.`;
  const read: Sponsor[] = [];
  for (const { logo, ...sponsor } of sponsors) {
    read.push({ ...sponsor, logo: await readPng(readFile, logo, LOGO_MAX_SIDE, invalid) });
  }
  return read;
}

async function readPresentation(
  readFile: ReadFile,
  { cover, lineup }: PresentationFile,
): Promise<Presentation> {
  const { design, ...screen } = cover;
  if (!design) return { cover: screen, lineup };
  return { cover: { ...screen, design: await readCoverDesign(readFile, design) }, lineup };
}

async function readCoverDesign(readFile: ReadFile, design: CoverDesignFile): Promise<CoverDesign> {
  const invalid = (file: string) => `La imagen de la portada ${file} del paquete no es válida.`;
  const images: [string, TeamLogo][] = [];
  for (const [id, image] of Object.entries(design.images)) {
    images.push([id, await readPng(readFile, image, COVER_IMAGE_MAX_SIDE, invalid)]);
  }
  return { ...design, images: Object.fromEntries(images) };
}

export async function readPng(
  readFile: ReadFile,
  { file, width, height }: ImageFile,
  maxSide: number,
  invalid: (file: string) => string,
): Promise<TeamLogo> {
  const png = await readFile(file);
  // Las dimensiones de un PNG van tras la firma y la cabecera del primer bloque.
  const header = new DataView(png.buffer);
  const valid =
    logoFileType(png) === 'image/png' &&
    png.length >= 24 &&
    header.getUint32(16) === width &&
    header.getUint32(20) === height &&
    Math.max(width, height) <= maxSide;
  if (!valid) throw new PackageError(invalid(file));
  return { png, width, height };
}
