import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { DEFAULT_PRESENTATION } from '../domain/presentation';
import { readPackage } from './read-package';

// Exportado el 2026-12-08 por la web publicada, que ya no cambia (G8). No se regenera: hay que poder
// importarlo siempre.
it('importa un partido de la web publicada', async () => {
  const result = await readPackage(new Blob([await readFile('../fixtures/match-web.zip')]));
  if (!result.ok) throw new Error(result.error);
  const { match, teams, events, designs } = result.project;
  expect(match).toMatchObject({ name: 'Final', date: '2026-12-07' });
  expect([teams.A.logo?.width, teams.B.logo?.width]).toEqual([16, 12]);
  expect(designs).toHaveLength(2);
  // Esquema 2: sin datos de la presentación, que queda desactivada.
  expect(match).toMatchObject({ time: '', venue: '', note: '' });
  expect([teams.A.players, teams.B.players]).toEqual([[], []]);
  expect(result.project.presentation).toEqual(DEFAULT_PRESENTATION);
  expect(events.map(({ type, videoTimeMs }) => `${type} ${videoTimeMs}`)).toMatchInlineSnapshot(`
    [
      "set_start 2000",
      "point 10000",
      "point 18500",
      "point 25033",
      "point 25033",
      "serve_change 30000",
      "score_correction 35000",
      "point 40000",
      "set_end 40000",
      "set_start 45000",
      "serve_change 47000",
      "serve_change 48000",
      "serve_change 50000",
      "point 58000",
    ]
  `);
});
