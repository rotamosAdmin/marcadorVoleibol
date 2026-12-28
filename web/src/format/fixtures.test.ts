// Paquetes de `fixtures/`, que también leen las pruebas del renderer: son el contrato entre las dos
// aplicaciones. Si cambian a propósito, se regeneran con `npm run fixtures`.
import { readFile, writeFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import type { Project } from '../domain/project';
import { readPackage } from './read-package';
import { openZip } from './zip-reader';
import { packageFiles } from './export-project';
import {
  allSetsProject,
  coverOverProject,
  friendlyProject,
  incompleteProject,
  lastSetProject,
  presentationProject,
  rotationProject,
  SAMPLE_OPTIONS,
  sampleProject,
  sponsorsProject,
} from './sample-project.testing';
import { createZip } from './zip-writer';

const regenerate = import.meta.env.MODE === 'fixtures';

it.each<[string, Project]>([
  ['match.zip', sampleProject()],
  ['incomplete.zip', incompleteProject()],
  ['last-set.zip', lastSetProject()],
  ['presentation.zip', presentationProject()],
  ['friendly.zip', friendlyProject()],
  ['cover-over.zip', coverOverProject()],
  ['sponsors.zip', sponsorsProject()],
  ['all-sets.zip', allSetsProject()],
  ['rotation.zip', rotationProject()],
])('%s', async (name, project) => {
  // Las pruebas se ejecutan desde `web/`.
  const path = `../fixtures/${name}`;
  const files = await packageFiles(project, SAMPLE_OPTIONS);
  if (regenerate) {
    const zip = await createZip(files);
    await writeFile(path, new Uint8Array(await zip.arrayBuffer()));
  }

  // Se compara el contenido: los bytes comprimidos pueden depender de la versión de Node.
  const blob = new Blob([await readFile(path)]);
  const zip = await openZip(blob, Infinity);
  expect(zip.names).toEqual(files.map((file) => file.name));
  const decode = (bytes: Uint8Array | null) => bytes && new TextDecoder('latin1').decode(bytes);
  for (const file of files) {
    expect(decode(await zip.read(file.name)), file.name).toBe(decode(file.bytes));
  }
  expect(await readPackage(blob)).toEqual({ ok: true, project });
});
