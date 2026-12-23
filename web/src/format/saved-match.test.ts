// El archivo que se descarga o comparte desde «Partidos anteriores».
import { describe, expect, it } from 'vitest';
import { toCloudMatch } from '../domain/live-cloud';
import { projectFromSavedMatch, projectsFromLiveMatch } from '../domain/live-import';
import {
  closeSet,
  createLiveMatch,
  scorePoint,
  startNextSet,
  withReadCode,
  type LiveMatch,
} from '../domain/live-match';
import type { Project } from '../domain/project';
import { exportProject } from './export-project';
import { SAMPLE_OPTIONS } from './sample-project.testing';
import { readPackage } from './read-package';

const NOW = new Date('2026-12-09T20:00:00.000Z');

const start = () =>
  createLiveMatch(
    {
      teams: { A: { name: 'Peñón', color: '#facc15' }, B: { name: 'Ugao Miraballes', color: '#1d4ed8' } },
      bestOf: 3,
      firstServe: 'B',
    },
    new Date('2026-12-09T18:00:00.000Z'),
  );

const winSet = (match: LiveMatch) =>
  closeSet(Array.from({ length: 25 }).reduce<LiveMatch>((current) => scorePoint(current, 'A'), match));

const unfinished = () => scorePoint(startNextSet(winSet(start()), 'B'), 'B');
const finished = () => winSet(startNextSet(winSet(start()), 'B'));

/** Sin los identificadores, que son nuevos cada vez. */
const comparable = (project: Project) => ({
  ...project,
  id: '',
  activeDesignId: '',
  designs: project.designs.map((design) => ({ ...design, id: '' })),
});

const imported = (match: LiveMatch) =>
  projectsFromLiveMatch({ code: 'ABC234', match: toCloudMatch(match) }, { kind: 'match' }, NOW)[0]!;

describe('partido guardado en el dispositivo', () => {
  it.each([
    ['terminado', finished()],
    ['a medias', unfinished()],
  ])('uno %s da el mismo proyecto que al importarlo por código', (_, match) => {
    const saved = projectFromSavedMatch(withReadCode(match, 'ABC234'), NOW);
    expect(comparable(saved)).toEqual(comparable(imported(match)));
  });

  it('sin código también se convierte, sin origen en directo', () => {
    const match = finished();
    const saved = projectFromSavedMatch(match, NOW);
    expect(saved).not.toHaveProperty('liveSource');
    expect(saved.events).toEqual(imported(match).events);
  });

  it.each([
    ['con', withReadCode(finished(), 'ABC234')],
    ['sin', finished()],
  ])('el ZIP de uno %s código se puede importar', async (_, match) => {
    const project = projectFromSavedMatch(match, NOW);
    const result = await readPackage(await exportProject(project, SAMPLE_OPTIONS));
    expect(result).toEqual({ ok: true, project });
  });
});
