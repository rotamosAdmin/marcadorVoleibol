// Archivo de la biblioteca de patrocinadores (S1): `*.patrocinadores.zip` con `sponsors.json` y
// `logos/<id>.png`. Documentado en docs/formato-proyecto.md.
import { APP_NAME } from '../domain/app-info';
import { sortSponsors, type Sponsor } from '../domain/sponsor';
import { createZip, type ZipFile } from './zip-writer';

export const SPONSOR_LIBRARY_FORMAT = 'volleyscore-sponsors';
export const SPONSOR_LIBRARY_VERSION = 1;

interface SponsorLibraryFile {
  readonly format: typeof SPONSOR_LIBRARY_FORMAT;
  readonly version: number;
  readonly application: string;
  readonly createdAt: string;
  readonly sponsors: readonly SponsorEntry[];
}

interface SponsorEntry {
  readonly id: string;
  readonly name: string;
  readonly slogan: string;
  readonly updatedAt: string;
  readonly logo: { readonly file: string; readonly width: number; readonly height: number };
}

const SPONSOR_LIBRARY_EXTENSION = '.patrocinadores.zip';

export function sponsorLogoFile(id: string): string {
  return `logos/${id}.png`;
}

export function sponsorLibraryFileName(now = new Date()): string {
  return `Patrocinadores ${now.toISOString().slice(0, 10)}${SPONSOR_LIBRARY_EXTENSION}`;
}

export async function exportSponsors(
  sponsors: readonly Sponsor[],
  now = new Date(),
): Promise<Blob> {
  const content: SponsorLibraryFile = {
    format: SPONSOR_LIBRARY_FORMAT,
    version: SPONSOR_LIBRARY_VERSION,
    application: APP_NAME,
    createdAt: now.toISOString(),
    sponsors: sortSponsors(sponsors).map(({ id, name, slogan, updatedAt, logo }) => ({
      id,
      name,
      slogan,
      updatedAt,
      logo: { file: sponsorLogoFile(id), width: logo.width, height: logo.height },
    })),
  };
  const files: ZipFile[] = [
    { name: 'sponsors.json', bytes: new TextEncoder().encode(`${JSON.stringify(content, null, 2)}\n`) },
    ...sponsors.map(({ id, logo }) => ({ name: sponsorLogoFile(id), bytes: logo.png })),
  ];
  return createZip(files);
}
