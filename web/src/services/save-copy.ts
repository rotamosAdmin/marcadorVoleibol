import type { Project } from '../domain/project';
import { exportFileName, exportProject } from '../format/export-project';
import type { Desktop } from './desktop';
import { withLogoIn, withScoreboardLogos } from './scoreboard-logos';
import { downloadBlob } from './share-files';
import { loadTextMeasurer } from './text-measurer';

/** El proyecto completo, en ZIP. */
export async function createPackage(project: Project): Promise<Blob> {
  return exportProject(project, {
    measure: await loadTextMeasurer(),
    reduceLogos: withScoreboardLogos,
    reduceLogo: withLogoIn,
  });
}

/** Guarda la copia donde se elija o, en un navegador, la descarga. `null` si se cancela. */
export async function saveCopy(project: Project, desktop: Desktop | null): Promise<string | null> {
  const zip = await createPackage(project);
  const name = exportFileName(project);
  if (desktop) return desktop.saveFile(name, zip);
  downloadBlob(zip, name);
  return name;
}
