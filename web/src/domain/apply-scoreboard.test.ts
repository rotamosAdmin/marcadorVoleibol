import { describe, expect, it } from 'vitest';
import { applyScoreboard, hasDefaultTeamNames } from './apply-scoreboard';
import { createProject } from './create-project';
import { correction, LINEUP, lineup, points, serve, serviceError, setEnd, setStart, s, substitution, timeout } from './match-log.testing';
import { currentState, replay } from './match-state';
import type { Project } from './project';

const logo = { png: new Uint8Array([1]), width: 1, height: 1 };

/** Con todo lo que se prepara antes de anotar. */
function prepared(): Project {
  const project = createProject(
    { name: 'Final', date: '2026-12-09', venue: 'Polideportivo' },
    new Date('2026-12-01'),
  );
  const team = (name: string, base: Project['teams']['A']) => ({
    ...base,
    name,
    logo,
    players: [{ number: 1, name: 'Ane', libero: false, captain: true }],
  });
  return {
    ...project,
    teams: { A: team('Leonas', project.teams.A), B: team('Tigres', project.teams.B) },
    match: { ...project.match, videoDurationMs: 90_000 },
    liveSource: { code: 'ZZZ222', setNumber: null },
  };
}

/** Empieza en el set 2 tras un 25-21, con tiempo muerto, corrección, cambio de saque y dos sets. */
function annotated(): Project {
  const project = createProject({ name: 'Peñón - Ugao' });
  return {
    ...project,
    teams: {
      A: { ...project.teams.A, name: 'Peñón', abbreviation: 'PEÑ', shortName: 'Peñ' },
      B: { ...project.teams.B, name: 'Ugao', abbreviation: 'UGA' },
    },
    rules: { ...project.rules, bestOf: 5 },
    initialState: {
      setNumber: 2,
      previousSets: { kind: 'results', results: [s(25, 21)] },
      score: s(0, 0),
      serving: 'B',
      timeouts: s(1, 0),
    },
    events: [
      setStart({ setNumber: 2, serving: 'B', timeouts: s(1, 0), score: s(0, 0) }),
      ...points('AAB'),
      timeout('B'),
      serve('A'),
      correction(24, 10),
      ...points('A'),
      setEnd(),
      setStart({ setNumber: 3, serving: 'A' }),
      ...points('BBA'),
    ],
  };
}

const keep = { swapTeams: false, useTeamNames: false };

describe('aplicar un marcador al proyecto', () => {
  it('toma la anotación y conserva diseño, escudos, alineaciones y datos del partido', () => {
    const project = prepared();
    const imported = annotated();
    const result = applyScoreboard(project, imported, keep, new Date('2026-12-10'));

    expect(result.events).toBe(imported.events);
    expect(result.initialState).toBe(imported.initialState);
    expect(result.rules).toBe(imported.rules);
    expect(result.id).toBe(project.id);
    expect(result.updatedAt).toBe('2026-12-10T00:00:00.000Z');
    for (const key of ['match', 'teams', 'designs', 'activeDesignId', 'presentation', 'overlay'] as const) {
      expect(result[key]).toEqual(project[key]);
    }
    // El importado no viene de la nube: el proyecto deja de estarlo.
    expect(result).not.toHaveProperty('liveSource');
  });

  it('copia de qué partido en directo viene', () => {
    const liveSource = { code: 'ABC234', setNumber: 2 };
    const result = applyScoreboard(prepared(), { ...annotated(), liveSource }, keep);
    expect(result.liveSource).toEqual(liveSource);
  });

  it('con los nombres y colores, conserva escudos y alineaciones', () => {
    const project = prepared();
    const imported = annotated();
    const { teams } = applyScoreboard(project, imported, { ...keep, useTeamNames: true });
    expect(teams.A).toEqual({
      ...project.teams.A,
      name: 'Peñón',
      abbreviation: 'PEÑ',
      shortName: 'Peñ',
      colors: imported.teams.A.colors,
    });
    expect(teams.B.name).toBe('Ugao');
    expect(teams.B.logo).toBe(logo);
  });

  it('al intercambiar los equipos cuadran los puntos, saques, tiempos muertos y cada set', () => {
    const imported = annotated();
    const result = applyScoreboard(prepared(), imported, { swapTeams: true, useTeamNames: true });

    expect(result.teams.A.name).toBe('Ugao');
    expect(result.teams.B.name).toBe('Peñón');
    expect(result.teams.A.logo).toBe(logo);

    const swapped = ({ A, B }: { A: number; B: number }) => ({ A: B, B: A });
    const before = replay(imported);
    const after = replay(result);
    expect(after).toHaveLength(before.length);
    after.forEach(({ state }, index) => {
      const original = before[index]!.state;
      expect(state.setsWon).toEqual(swapped(original.setsWon));
      expect(state.resultsBefore).toEqual(
        original.resultsBefore.map(({ score, winner }) => ({
          score: swapped(score),
          winner: winner === 'A' ? 'B' : 'A',
        })),
      );
      expect(state.set?.score).toEqual(original.set && swapped(original.set.score));
      expect(state.set?.timeouts).toEqual(original.set && swapped(original.set.timeouts));
      expect(state.set?.serving).toBe(
        original.set && (original.set.serving === 'A' ? 'B' : 'A'),
      );
    });
    expect(currentState(result).setsWon).toEqual(s(0, 2));
  });

  it('al intercambiar los equipos, los dorsales, los cambios y los fallos de saque pasan al otro', () => {
    const events = [setStart({ serving: 'B' }), lineup('A'), substitution('A', 7, 5), serviceError('A')];
    const imported = { ...annotated(), events };
    const { set } = currentState(applyScoreboard(prepared(), imported, { ...keep, swapTeams: true }));
    expect(set).toMatchObject({ score: s(0, 1), serving: 'B' });
    expect(set!.lineups).toEqual({ B: { ...LINEUP, positions: [5, 12, 10, 9, 3, 14] } });
    const { events: swapped } = applyScoreboard(prepared(), imported, { ...keep, swapTeams: true });
    expect(swapped.at(-1)).toMatchObject({ type: 'point', team: 'B', payload: { serviceError: true } });
  });

  it('intercambiar dos veces deja el partido como estaba', () => {
    const imported = annotated();
    const options = { swapTeams: true, useTeamNames: true };
    const once = applyScoreboard(prepared(), imported, options);
    const twice = applyScoreboard(prepared(), once, options);
    expect(twice.events).toEqual(imported.events);
    expect(twice.initialState).toEqual(imported.initialState);
  });

  it('propone los nombres importados solo si los equipos no se han llamado de otra forma', () => {
    expect(hasDefaultTeamNames(createProject({ name: 'Nuevo' }))).toBe(true);
    expect(hasDefaultTeamNames(prepared())).toBe(false);
  });
});
