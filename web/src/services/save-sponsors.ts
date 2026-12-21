import type { Sponsor } from '../domain/sponsor';
import { exportSponsors, sponsorLibraryFileName } from '../export/export-sponsors';
import type { Desktop } from './desktop';
import { downloadBlob } from './share-files';

/** Guarda la biblioteca donde se elija o, en un navegador, la descarga. `null` si se cancela. */
export async function saveSponsorLibrary(
  sponsors: readonly Sponsor[],
  desktop: Desktop | null,
): Promise<string | null> {
  const zip = await exportSponsors(sponsors);
  const name = sponsorLibraryFileName();
  if (desktop) return desktop.saveFile(name, zip);
  downloadBlob(zip, name);
  return name;
}
