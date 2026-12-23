import { describe, expect, it } from 'vitest';
import type { ScoreboardFile } from '../domain/package-format';
import { DEFAULT_PRESENTATION } from '../domain/presentation';
import { placeScoreboard } from '../domain/scoreboard-placement';
import { migrate, migrateStored } from './migrations';
import { expectedProjectV1, packageV1 } from './package-v1.testing';
import { readPackage } from './read-package';

it('paquete de la versión 1', async () => {
  expect(await readPackage(await packageV1())).toEqual({ ok: true, project: expectedProjectV1() });
});

it('la versión 1 queda sin presentación', async () => {
  const result = await readPackage(await packageV1());
  if (!result.ok) throw new Error(result.error);
  expect(result.project.presentation).toEqual(DEFAULT_PRESENTATION);
  expect(result.project.match).toMatchObject({ time: '', venue: '', note: '' });
  expect(result.project.teams.A.players).toEqual([]);
});

it('de la versión 3 a la última no cambia nada', () => {
  const raw = { project: { a: 1 }, scoreboard: { designs: [] } };
  expect(migrate(raw, 3)).toBe(raw);
});

it('los márgenes ya no forman parte del diseño', async () => {
  const result = await readPackage(await packageV1());
  expect(JSON.stringify(result)).not.toContain('margin');
});

describe('aspecto conservado', () => {
  const migrateDesign = (design: object, shortNames: readonly [string, string] = ['', '']) => {
    const [A, B] = shortNames.map((shortName) => ({ shortName }));
    const { scoreboard } = migrate({ project: { teams: { A, B } }, scoreboard: { designs: [design] } }, 1);
    return (scoreboard as ScoreboardFile).designs[0]!;
  };

  it.each([
    ['horizontal', ['', ''], 'short'],
    ['horizontal', ['Uno', 'Dos'], 'short'],
    ['compact', ['', ''], 'abbreviation'],
    ['compact', ['Uno', 'Dos'], 'short'],
    ['compact', ['', 'Dos'], 'short'],
    ['compact', ['Uno', ''], 'short'],
  ] as const)('nombre en %s con nombres cortos %j: %s', (layout, shortNames, expected) => {
    expect(migrateDesign({ layout }, shortNames).nameStyle).toBe(expected);
  });

  it.each([720, 1080, 2160])('mismo sitio a %i líneas', (height) => {
    const video = { width: (height * 16) / 9, height };
    const unit = height / 1080;
    for (const margin of [0, 3, 41, 300, 486]) {
      const migrated = migrateDesign({
        position: { anchor: 'top-left', marginX: margin, marginY: margin },
      });
      const size = { width: 300, height: 90 };
      const placed = placeScoreboard(size, { ...migrated, scale: 1 }, video);
      expect(placed).toMatchObject({ x: Math.round(margin * unit), y: Math.round(margin * unit) });
    }
  });

  it('un margen excesivo sigue limitado al 45 %', () => {
    const { position } = migrateDesign({ position: { anchor: 'top-left', marginX: 9999, marginY: 500 } });
    expect(position).toEqual({ anchor: 'top-left', offsetX: 45, offsetY: 45 });
  });
});

it.each([null, 3, [], {}, { rules: 1, events: [null, { type: 'set_start' }], teams: { A: 1 } }])(
  'no falla con datos incorrectos: %j',
  (value) => {
    migrate({ project: value, scoreboard: { designs: [value, { position: value }] } }, 1);
    migrate({ project: value, scoreboard: value }, 1);
    migrateStored(value, 1);
  },
);
