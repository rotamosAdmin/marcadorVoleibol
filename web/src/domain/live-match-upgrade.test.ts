import { describe, expect, it } from 'vitest';
import { createLiveMatch, scorePoint, undoLast, type LiveMatch } from './live-match';
import { upgradeStoredMatch } from './live-match-upgrade';

const match = (): LiveMatch =>
  scorePoint(
    createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
    }),
    'B',
  );

/** Como lo guardó una versión anterior: sin las propiedades indicadas. */
function older(current: LiveMatch, ...missing: (keyof LiveMatch)[]) {
  const stored: Record<string, unknown> = { ...current };
  for (const key of missing) delete stored[key];
  return stored as Parameters<typeof upgradeStoredMatch>[0];
}

describe('partidos guardados con versiones anteriores', () => {
  it('uno actual queda igual', () => {
    const current = { ...undoLast(match()), swapped: true };
    expect(upgradeStoredMatch(current)).toEqual(current);
  });

  it('sin reglas, rehacer ni intercambio recibe los valores de antes', () => {
    const current = match();
    const upgraded = upgradeStoredMatch(older(current, 'rules', 'redo', 'swapped'));
    expect(upgraded).toEqual(current);
    expect(upgraded.rules.bestOf).toBe(5);
    expect(upgraded.rules.sets.at(-1)!.targetPoints).toBe(15);
  });

  it('sin credenciales recibe un secreto de edición nuevo y ningún código', () => {
    const upgraded = upgradeStoredMatch(older(match(), 'cloud'));
    expect(upgraded.cloud).toMatchObject({ code: null, lost: null });
    expect(upgraded.cloud.editKey).toMatch(/^[\w-]{22}$/);
  });
});
