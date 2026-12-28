import { describe, expect, it } from 'vitest';
import { newEditKey, toCloudMatch } from './live-cloud';
import {
  closeSet,
  createLiveMatch,
  fromCloudRecord,
  redoLast,
  scorePoint,
  startNextSet,
  undoLast,
  viewLiveMatch,
  type LiveMatch,
  type NewLiveMatch,
} from './live-match';
import {
  benchNumbers,
  correctRotation,
  currentLineup,
  makeSubstitution,
  proposedLineup,
  putLineup,
  rotationTeam,
  setRotationTeam,
} from './live-rotation';
import { LINEUP } from './match-log.testing';

const start = (over: Partial<NewLiveMatch> = {}): LiveMatch =>
  createLiveMatch({
    teams: { A: { name: 'Marea', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
    rotation: { team: 'A' },
    ...over,
  });
const positions = (match: LiveMatch) => currentLineup(match, 'A')?.positions;
const winSet = (match: LiveMatch, team: 'A' | 'B' = 'A'): LiveMatch => {
  let won = match;
  for (let point = 0; point < 25; point++) won = scorePoint(won, team);
  return closeSet(won);
};

describe('de qué equipo se lleva la rotación', () => {
  it('se elige al crear el partido y no se envía a la nube', () => {
    const match = start({ rotation: { team: 'B' } });
    expect(rotationTeam(match)).toBe('B');
    expect(toCloudMatch(match)).not.toHaveProperty('rotation');
  });

  it('un partido de antes no la lleva y se puede activar sin subir la revisión', () => {
    const { rotation, ...older } = start();
    expect(rotation).toEqual({ team: 'A' });
    expect(rotationTeam(older)).toBeNull();
    const active = setRotationTeam(older, 'B');
    expect(rotationTeam(active)).toBe('B');
    expect(active.revision).toBe(older.revision);
    expect(setRotationTeam(active, null)).toEqual(older);
    expect(setRotationTeam(active, 'B')).toBe(active);
  });

  it('quitarla o cambiar de equipo conserva lo registrado', () => {
    const match = putLineup(start(), 'A', LINEUP);
    expect(currentLineup(setRotationTeam(match, null), 'A')).toEqual(LINEUP);
    expect(currentLineup(setRotationTeam(match, 'B'), 'A')).toEqual(LINEUP);
  });

  it('al tomar el control es la del equipo de los últimos dorsales, en el punto en que estaba', () => {
    const taken = (match: LiveMatch) =>
      fromCloudRecord(match.id, newEditKey(), { code: 'K7M4QX', match: toCloudMatch(match) });
    expect(rotationTeam(taken(start()))).toBeNull();
    const match = scorePoint(scorePoint(putLineup(start({ rotation: { team: 'B' } }), 'B', LINEUP), 'B'), 'A');
    expect(rotationTeam(taken(match))).toBe('B');
    expect(currentLineup(taken(match), 'B')?.positions).toEqual([7, 12, 10, 9, 3, 14]);
  });
});

describe('poner los dorsales', () => {
  it('en el set 1 no lo empiezan otra vez, y deshacerlos no quita su inicio', () => {
    const match = start();
    const put = putLineup(match, 'A', LINEUP);
    expect(put.events).toHaveLength(2);
    expect(undoLast(put).events).toEqual(match.events);
  });

  it('no guarda unos dorsales no válidos', () => {
    const match = start();
    expect(putLineup(match, 'A', { ...LINEUP, positions: [7, 7, 12, 10, 9, 3] })).toBe(match);
  });

  it('entre sets empieza el siguiente con el saque de quien le toca, y se deshace y rehace de una vez', () => {
    const between = winSet(putLineup(start(), 'A', LINEUP));
    const started = putLineup(between, 'A', LINEUP);
    const { phase, state } = viewLiveMatch(started);
    expect(phase).toBe('playing');
    expect(state.set).toMatchObject({ setNumber: 2, serving: 'B', score: { A: 0, B: 0 } });
    expect(positions(started)).toEqual(LINEUP.positions);
    const undone = undoLast(started);
    expect(undone.events).toEqual(between.events);
    expect(redoLast(undone).events).toEqual(started.events);
    // Un punto después: solo se quita el punto.
    expect(undoLast(scorePoint(started, 'A')).events).toEqual(started.events);
  });

  it('también en un amistoso', () => {
    const between = closeSet(scorePoint(putLineup(start({ bestOf: 'friendly' }), 'A', LINEUP), 'A'));
    expect(viewLiveMatch(putLineup(between, 'A', LINEUP)).state.set?.setNumber).toBe(2);
  });

  it('con el set empezado cuentan desde ahí', () => {
    let match = scorePoint(scorePoint(start(), 'A'), 'B');
    match = scorePoint(putLineup(match, 'A', LINEUP), 'A');
    expect(viewLiveMatch(match).state.set?.score).toEqual({ A: 2, B: 1 });
    expect(positions(match)).toEqual([7, 12, 10, 9, 3, 14]);
  });

  it('con el set ganado o el partido terminado no se ponen', () => {
    const finished = winSet(startNextSet(winSet(start()), 'A'));
    expect(viewLiveMatch(finished).phase).toBe('finished');
    expect(putLineup(finished, 'A', LINEUP)).toBe(finished);
  });
});

describe('dorsales propuestos', () => {
  it('ninguno en el primer set', () => {
    expect(proposedLineup(start(), 'A')).toBeNull();
    expect(proposedLineup(putLineup(start(), 'A', LINEUP), 'A')).toBeNull();
  });

  it('los del inicio del set anterior, aunque después haya rotado y cambiado', () => {
    let match = scorePoint(scorePoint(putLineup(start(), 'A', LINEUP), 'B'), 'A');
    match = makeSubstitution(match, 'A', { out: 7, in: 5 });
    expect(proposedLineup(winSet(match), 'A')).toEqual(LINEUP);
    expect(proposedLineup(winSet(match), 'B')).toBeNull();
  });

  it('con lo corregido antes del primer punto', () => {
    const match = correctRotation(putLineup(start(), 'A', LINEUP), 'A', 'forward');
    expect(proposedLineup(winSet(match), 'A')?.positions).toEqual([7, 12, 10, 9, 3, 14]);
  });

  it('como se pusieron si fue a mitad de set, y siguen con el siguiente ya empezado', () => {
    const between = winSet(putLineup(scorePoint(start(), 'A'), 'A', LINEUP));
    expect(proposedLineup(between, 'A')).toEqual(LINEUP);
    expect(proposedLineup(scorePoint(between, 'A'), 'A')).toEqual(LINEUP);
  });
});

describe('cambios y correcciones', () => {
  it('«Rotar» y «Atrás» mueven una posición sin tocar el marcador ni el saque', () => {
    const match = scorePoint(putLineup(start(), 'A', LINEUP), 'A');
    const forward = correctRotation(match, 'A', 'forward');
    expect(positions(forward)).toEqual([7, 12, 10, 9, 3, 14]);
    expect(viewLiveMatch(forward).state.set).toMatchObject({ score: { A: 1, B: 0 }, serving: 'A' });
    expect(positions(correctRotation(forward, 'A', 'back'))).toEqual(LINEUP.positions);
    expect(undoLast(forward).events).toEqual(match.events);
  });

  it('sin dorsales no hay nada que corregir ni que cambiar', () => {
    const match = start();
    expect(correctRotation(match, 'A', 'forward')).toBe(match);
    expect(makeSubstitution(match, 'A', { out: 7, in: 5 })).toBe(match);
  });

  it('un cambio se registra y se deshace, y el líbero pasa a entrar por quien entra', () => {
    const match = putLineup(start(), 'A', LINEUP);
    const changed = makeSubstitution(match, 'A', { out: 3, in: 8 });
    expect(currentLineup(changed, 'A')).toEqual({ positions: [14, 7, 12, 10, 9, 8], libero: 1, liberoFor: [12, 8] });
    expect(undoLast(changed).events).toEqual(match.events);
    expect(makeSubstitution(match, 'A', { out: 3, in: 7 })).toBe(match);
    expect(makeSubstitution(match, 'A', { out: 3, in: 1 })).toBe(match);
  });

  it('se ofrecen los dorsales ya usados que no están en el campo ni son el líbero', () => {
    let match = putLineup(start(), 'A', LINEUP);
    expect(benchNumbers(match, 'A')).toEqual([]);
    match = makeSubstitution(match, 'A', { out: 7, in: 5 });
    match = makeSubstitution(match, 'A', { out: 14, in: 2 });
    expect(benchNumbers(match, 'A')).toEqual([7, 14]);
    match = putLineup(winSet(match), 'A', { ...LINEUP, positions: [20, 7, 12, 10, 9, 3] });
    expect(benchNumbers(match, 'A')).toEqual([2, 5, 14]);
    expect(benchNumbers(match, 'B')).toEqual([]);
  });
});
