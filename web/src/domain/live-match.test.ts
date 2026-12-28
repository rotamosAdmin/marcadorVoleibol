import { describe, expect, it } from 'vitest';
import {
  addTimeout,
  applySettings,
  canChangeBestOf,
  canRedo,
  changeRules,
  closeSet,
  correctServe,
  createLiveMatch,
  formatCountdown,
  fromCloudRecord,
  hasUnsentChanges,
  loseControl,
  matchPauses,
  pausesProblem,
  markSent,
  recolorTeam,
  redoLast,
  renameTeam,
  rulesForBestOf,
  rulesOvershoot,
  scorePoint,
  serviceFault,
  servingTeam,
  setBreakCountdown,
  startNextSet,
  timeoutCountdown,
  timeoutNeedsConfirmation,
  toggleSwap,
  undoLast,
  unsentChanges,
  viewLiveMatch,
  withReadCode,
  type LiveMatch,
  type LivePauses,
  type NewLiveMatch,
} from './live-match';
import { isEditKey, toCloudMatch } from './live-cloud';
import { withBestOf } from './create-project';
import type { MatchRules, SetRules, TeamId } from './project';

const input = (over: Partial<NewLiveMatch> = {}): NewLiveMatch => ({
  teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
  bestOf: 5,
  firstServe: 'A',
  ...over,
});

const at = (time: string) => new Date(`2026-12-09T${time}Z`);
const start = (over: Partial<NewLiveMatch> = {}) => createLiveMatch(input(over), at('18:00:00.000'));

/** Un punto por letra. */
const play = (match: LiveMatch, teams: string) =>
  [...teams].reduce((current, team) => scorePoint(current, team as TeamId), match);
/** Lleva el set al marcador indicado, alternando y terminando con el ganador. */
const winSet = (match: LiveMatch, team: TeamId, points = 25) => {
  const other: TeamId = team === 'A' ? 'B' : 'A';
  return play(match, team.repeat(points - 1) + other.repeat(points - 2) + team);
};

const view = viewLiveMatch;
const score = (match: LiveMatch) => view(match).state.set!.score;
const serving = (match: LiveMatch) => view(match).state.set!.serving;

describe('crear', () => {
  it('con lo mínimo empieza el set 1 con 0-0, a 25 y el quinto a 15', () => {
    const match = start();
    expect(match.events).toHaveLength(1);
    expect(match.events[0]).toMatchObject({
      type: 'set_start',
      videoTimeMs: null,
      recordedAt: '2026-12-09T18:00:00.000Z',
      payload: { setNumber: 1, score: { A: 0, B: 0 }, serving: 'A', targetPoints: 25, minLead: 2 },
    });
    expect(view(match).phase).toBe('playing');
    expect(match.revision).toBe(1);
    expect(match.sent).toBeNull();
  });

  it('sin nombre, el equipo se llama «Local» o «Visitante»', () => {
    const teams = { A: { name: '  ', color: '#000000' }, B: { name: '', color: '#ffffff' } };
    const match = createLiveMatch(input({ teams }));
    expect(match.teams.A.name).toBe('Local');
    expect(match.teams.B.name).toBe('Visitante');
  });

  it('quita los espacios de los nombres', () => {
    const teams = { A: { name: ' Peñón ', color: '#000000' }, B: { name: 'Ugao', color: '#ffffff' } };
    expect(createLiveMatch(input({ teams })).teams.A.name).toBe('Peñón');
  });
});

describe('puntos y saque', () => {
  it('registra la hora real del toque', () => {
    const match = scorePoint(start(), 'B', at('18:32:05.120'));
    expect(match.events.at(-1)).toMatchObject({
      type: 'point',
      team: 'B',
      videoTimeMs: null,
      recordedAt: '2026-12-09T18:32:05.120Z',
    });
    expect(match.updatedAt).toBe('2026-12-09T18:32:05.120Z');
  });

  it('deduce el saque: si gana quien recibe, pasa a sacar', () => {
    const match = start();
    expect(serving(match)).toBe('A');
    expect(serving(scorePoint(match, 'A'))).toBe('A');
    expect(serving(scorePoint(match, 'B'))).toBe('B');
  });

  it('corrige el saque y los puntos siguientes parten de él', () => {
    const corrected = correctServe(start(), 'B');
    expect(corrected.events.at(-1)).toMatchObject({ type: 'serve_change', team: 'B' });
    expect(serving(corrected)).toBe('B');
    expect(serving(scorePoint(corrected, 'A'))).toBe('A');
    // Indicar el que ya saca no registra nada.
    expect(correctServe(corrected, 'B')).toBe(corrected);
  });

  it('cada cambio sube la revisión', () => {
    const match = play(start(), 'AAB');
    expect(match.revision).toBe(4);
    expect(score(match)).toEqual({ A: 2, B: 1 });
  });
});

describe('tiempos muertos', () => {
  it('pide confirmación por encima del límite y, confirmado, lo registra sin contarlo', () => {
    let match = start();
    expect(timeoutNeedsConfirmation(match, 'A')).toBe(false);
    match = addTimeout(addTimeout(match, 'A'), 'A');
    expect(view(match).state.set!.timeouts).toEqual({ A: 2, B: 0 });
    expect(timeoutNeedsConfirmation(match, 'A')).toBe(true);
    expect(timeoutNeedsConfirmation(match, 'B')).toBe(false);

    const third = addTimeout(match, 'A');
    expect(third.events.at(-1)).toMatchObject({ type: 'timeout', team: 'A' });
    expect(view(third).state.set!.timeouts).toEqual({ A: 2, B: 0 });
  });

  it('se cuentan por set', () => {
    let match = addTimeout(addTimeout(start(), 'A'), 'A');
    match = startNextSet(closeSet(winSet(match, 'A')), 'B');
    expect(timeoutNeedsConfirmation(match, 'A')).toBe(false);
    expect(view(match).state.set!.timeouts).toEqual({ A: 0, B: 0 });
  });
});

describe('deshacer', () => {
  it('devuelve marcador y saque a como estaban, repetidamente', () => {
    const before = play(start(), 'AB');
    const after = play(before, 'AA');
    expect(serving(after)).toBe('A');

    const once = undoLast(after);
    expect(score(once)).toEqual({ A: 2, B: 1 });
    const twice = undoLast(once);
    expect(score(twice)).toEqual(score(before));
    expect(serving(twice)).toBe('B');
    expect(twice.events).toEqual(before.events);
    expect(twice.revision).toBe(after.revision + 2);
  });

  it('no deshace el inicio del set 1', () => {
    const match = start();
    expect(view(match).canUndo).toBe(false);
    expect(undoLast(match)).toBe(match);
  });

  it('deshace un cambio de saque y un tiempo muerto', () => {
    const match = start();
    expect(serving(undoLast(correctServe(match, 'B')))).toBe('A');
    expect(view(undoLast(addTimeout(match, 'B'))).state.set!.timeouts).toEqual({ A: 0, B: 0 });
  });
});

describe('final de set', () => {
  it('no lo cierra sin confirmación y no deja sumar más puntos', () => {
    const won = winSet(start(), 'A');
    expect(score(won)).toEqual({ A: 25, B: 23 });
    expect(view(won).phase).toBe('set_won');
    expect(won.events.at(-1)?.type).toBe('point');
    expect(view(won).state.setsWon).toEqual({ A: 1, B: 0 });
    expect(scorePoint(won, 'B')).toBe(won);
    expect(addTimeout(won, 'B')).toBe(won);
    expect(startNextSet(won, 'B')).toBe(won);
  });

  it('sin confirmar se puede deshacer el punto y seguir anotando', () => {
    const won = winSet(start(), 'A');
    const undone = undoLast(won);
    expect(view(undone).phase).toBe('playing');
    expect(score(scorePoint(undone, 'B'))).toEqual({ A: 24, B: 24 });
  });

  it('al confirmarlo se suma a sus sets y el siguiente empieza con el saque elegido', () => {
    const closed = closeSet(winSet(start(), 'A'));
    expect(closed.events.at(-1)?.type).toBe('set_end');
    expect(view(closed)).toMatchObject({ phase: 'between_sets', nextSet: 2 });
    expect(view(closed).results).toEqual([{ score: { A: 25, B: 23 }, winner: 'A' }]);

    const second = startNextSet(closed, 'B');
    expect(second.events.at(-1)).toMatchObject({
      type: 'set_start',
      payload: { setNumber: 2, score: { A: 0, B: 0 }, serving: 'B', targetPoints: 25 },
    });
    expect(view(second).phase).toBe('playing');
    expect(view(second).state.setsWon).toEqual({ A: 1, B: 0 });
  });

  it('el indicador de saque: en juego quien saca, entre sets quien toca por turno', () => {
    const playing = play(start(), 'AB');
    expect(servingTeam(playing)).toBe('B');
    const won = winSet(start(), 'A');
    expect(servingTeam(won)).toBeNull();
    // El set 1 lo empezó sacando el local: el 2 le toca al visitante, gane quien gane.
    const closed = closeSet(won);
    expect(servingTeam(closed)).toBe('B');
    expect(servingTeam(startNextSet(closed, 'A'))).toBe('A');
  });

  it('deshacer el inicio del set vuelve a preguntar quién saca', () => {
    const closed = closeSet(winSet(start(), 'A'));
    expect(view(undoLast(startNextSet(closed, 'B'))).phase).toBe('between_sets');
    expect(view(undoLast(closed)).phase).toBe('set_won');
  });
});

describe('fin del partido', () => {
  const playSet = (match: LiveMatch, team: TeamId, points?: number) =>
    closeSet(winSet(match, team, points));

  it('al cerrar el set que decide, termina y no ofrece más sets', () => {
    let match = start({ bestOf: 3 });
    match = startNextSet(playSet(match, 'A'), 'B');
    match = startNextSet(playSet(match, 'B'), 'A');
    // El decisivo de un partido al mejor de 3 es a 15.
    expect(match.events.at(-1)).toMatchObject({ payload: { setNumber: 3, targetPoints: 15 } });
    match = playSet(match, 'A', 15);

    const result = view(match);
    expect(result).toMatchObject({ phase: 'finished', nextSet: null });
    expect(result.state.matchWinner).toBe('A');
    expect(result.results.map((set) => set.score)).toEqual([
      { A: 25, B: 23 },
      { A: 23, B: 25 },
      { A: 15, B: 13 },
    ]);
    expect(startNextSet(match, 'A')).toBe(match);
    expect(scorePoint(match, 'A')).toBe(match);
  });

  it('al mejor de 5 hacen falta tres sets', () => {
    let match = start();
    match = startNextSet(playSet(match, 'B'), 'A');
    match = startNextSet(playSet(match, 'B'), 'A');
    expect(view(match).phase).toBe('playing');
    match = playSet(match, 'B');
    expect(view(match)).toMatchObject({ phase: 'finished' });
    expect(view(match).state.setsWon).toEqual({ A: 0, B: 3 });
  });
});

describe('estado de envío', () => {
  it('cuenta lo registrado y lo deshecho desde el último envío confirmado', () => {
    const match = play(start(), 'AAB');
    expect(unsentChanges(match)).toBe(4);

    const sent = markSent(match, match);
    expect(sent.sent).toEqual({ revision: 4, eventIds: match.events.map((e) => e.id) });
    expect(unsentChanges(sent)).toBe(0);
    expect(unsentChanges(play(sent, 'BBB'))).toBe(3);
    expect(unsentChanges(undoLast(sent))).toBe(1);
  });

  it('una confirmación antigua no pisa a otra más nueva', () => {
    const old = play(start(), 'A');
    const newer = play(old, 'B');
    const sent = markSent(newer, newer);
    expect(markSent(sent, old)).toBe(sent);
    // Lo confirmado puede ser anterior a lo que ya hay.
    expect(unsentChanges(markSent(newer, old))).toBe(1);
  });
});

describe('nube y relevo', () => {
  it('nace con un secreto de edición propio, sin código y con el control', () => {
    const match = start();
    expect(isEditKey(match.cloud.editKey)).toBe(true);
    expect(start().cloud.editKey).not.toBe(match.cloud.editKey);
    expect(match.cloud).toMatchObject({ code: null, lost: null });
    expect(hasUnsentChanges(match)).toBe(true);
  });

  it('el secreto y el control no se envían a la nube', () => {
    const cloud = toCloudMatch(withReadCode(start(), 'K7M2QX'));
    expect(cloud).not.toHaveProperty('cloud');
    expect(JSON.stringify(cloud)).not.toContain('K7M2QX');
  });

  it('guardar el código no cambia la revisión ni lo pendiente', () => {
    const match = start();
    const coded = withReadCode(match, 'K7M2QX');
    expect(coded.cloud.code).toBe('K7M2QX');
    expect(coded.revision).toBe(match.revision);
    expect(withReadCode(coded, 'K7M2QX')).toBe(coded);
  });

  it('al perder el control cuenta lo que se descarta', () => {
    const played = play(start(), 'AB');
    const match = markSent(played, played);
    const discarding = loseControl(play(match, 'AA'));
    expect(discarding.cloud.lost).toEqual({ discarded: 2 });
    expect(discarding.events).toEqual(match.events);
    expect(score(discarding)).toEqual({ A: 1, B: 1 });
    expect(loseControl(undoLast(match)).cloud.lost).toEqual({ discarded: 1 });
    const lost = loseControl(match);
    expect(lost.cloud.lost).toEqual({ discarded: 0 });
    expect(loseControl(lost)).toBe(lost);
  });

  it('al tomar el control se sigue desde la nube, con todo enviado', () => {
    const cloudMatch = play(start(), 'ABA');
    const match = fromCloudRecord(cloudMatch.id, cloudMatch.cloud.editKey, {
      code: 'K7M2QX',
      match: toCloudMatch(cloudMatch),
    });
    expect(match.events).toEqual(cloudMatch.events);
    expect(match.revision).toBe(cloudMatch.revision);
    expect(match.cloud).toEqual({ editKey: cloudMatch.cloud.editKey, code: 'K7M2QX', lost: null });
    expect(hasUnsentChanges(match)).toBe(false);
    expect(score(scorePoint(match, 'B'))).toEqual({ A: 2, B: 2 });
    expect(hasUnsentChanges(scorePoint(match, 'B'))).toBe(true);
  });

  it('al tomar el control se conservan las pausas del partido', () => {
    const pauses = { timeoutMs: 60_000, setBreakMs: 300_000 };
    const cloudMatch = { ...start(), pauses };
    const match = fromCloudRecord(cloudMatch.id, cloudMatch.cloud.editKey, {
      code: 'K7M2QX',
      match: toCloudMatch(cloudMatch),
    });
    expect(matchPauses(match)).toEqual(pauses);
  });
});

describe('primer punto del siguiente set', () => {
  const closed = () => closeSet(winSet(start(), 'A'), at('18:20:00.000'));

  it('lo empieza, sin elegir saque, con la misma hora', () => {
    const match = scorePoint(closed(), 'A', at('18:23:00.000'));
    expect(match.events.at(-2)).toMatchObject({
      type: 'set_start',
      recordedAt: '2026-12-09T18:23:00.000Z',
      // Por turno, el contrario al que sacó primero en el set anterior.
      payload: { setNumber: 2, serving: 'B' },
    });
    expect(score(match)).toEqual({ A: 1, B: 0 });
    expect(serving(match)).toBe('A');
  });

  it('se deshace con un solo toque', () => {
    const before = closed();
    const undone = undoLast(scorePoint(before, 'B', at('18:23:00.000')));
    expect(undone.events).toEqual(before.events);
    expect(view(undone).phase).toBe('between_sets');
  });

  it('si se ha elegido el saque antes, deshacer solo quita el punto', () => {
    const started = startNextSet(closed(), 'A', at('18:22:00.000'));
    const undone = undoLast(scorePoint(started, 'B', at('18:23:00.000')));
    expect(undone.events).toEqual(started.events);
  });
});

describe('cuentas atrás', () => {
  it('cuenta 30 segundos desde el tiempo muerto, hasta que se anota un punto', () => {
    const match = addTimeout(start(), 'B', at('18:10:00.000'));
    expect(timeoutCountdown(match)).toMatchObject({
      team: 'B',
      endsAt: at('18:10:30.000').getTime(),
    });
    expect(timeoutCountdown(scorePoint(match, 'A'))).toBeNull();
    expect(timeoutCountdown(undoLast(match))).toBeNull();
  });

  it('cuenta 3 minutos al cerrar un set, hasta que empieza el siguiente', () => {
    const closed = closeSet(winSet(start(), 'A'), at('18:20:00.000'));
    expect(setBreakCountdown(closed)?.endsAt).toBe(at('18:23:00.000').getTime());
    expect(setBreakCountdown(startNextSet(closed, 'B'))).toBeNull();
    expect(setBreakCountdown(scorePoint(closed, 'A'))).toBeNull();
    expect(setBreakCountdown(start())).toBeNull();
  });

  it('no hay descanso al terminar el partido', () => {
    let match = start({ bestOf: 3 });
    match = closeSet(winSet(match, 'A'));
    match = closeSet(winSet(startNextSet(match, 'B'), 'A'));
    expect(view(match).phase).toBe('finished');
    expect(setBreakCountdown(match)).toBeNull();
  });

  it('un partido sin pausas usa 30 segundos y 3 minutos', () => {
    expect(start()).not.toHaveProperty('pauses');
    expect(matchPauses(start())).toEqual({ timeoutMs: 30_000, setBreakMs: 180_000 });
  });

  it('usa las duraciones del partido', () => {
    const pauses = { timeoutMs: 60_000, setBreakMs: 300_000 };
    const timeout = addTimeout({ ...start(), pauses }, 'B', at('18:10:00.000'));
    expect(timeoutCountdown(timeout)).toMatchObject({ durationMs: 60_000, endsAt: at('18:11:00.000').getTime() });
    const closed = closeSet(winSet({ ...start(), pauses }, 'A'), at('18:20:00.000'));
    expect(setBreakCountdown(closed)).toMatchObject({ durationMs: 300_000, endsAt: at('18:25:00.000').getTime() });
  });

  it('cambiar la duración con una cuenta en marcha la acorta o la alarga', () => {
    const match = addTimeout(start(), 'A', at('18:10:00.000'));
    const changed = applySettings(match, {
      teams: match.teams,
      rules: match.rules,
      pauses: { timeoutMs: 60_000, setBreakMs: 180_000 },
    });
    // Diez segundos después de pedirlo: con 30 s quedaban 20 y con 60 s quedan 50.
    const now = at('18:10:10.000').getTime();
    expect(timeoutCountdown(match)!.endsAt - now).toBe(20_000);
    expect(timeoutCountdown(changed)!.endsAt - now).toBe(50_000);
  });

  it('valida los límites de las pausas', () => {
    expect(pausesProblem({ timeoutMs: 10_000, setBreakMs: 60_000 })).toBeNull();
    expect(pausesProblem({ timeoutMs: 300_000, setBreakMs: 900_000 })).toBeNull();
    expect(pausesProblem({ timeoutMs: 5_000, setBreakMs: 180_000 })).toMatch(/tiempo muerto/);
    expect(pausesProblem({ timeoutMs: 300_001, setBreakMs: 180_000 })).toMatch(/tiempo muerto/);
    expect(pausesProblem({ timeoutMs: 30_000, setBreakMs: 0 })).toMatch(/descanso/);
    expect(pausesProblem({ timeoutMs: 30_000, setBreakMs: 960_000 })).toMatch(/descanso/);
    expect(pausesProblem({ timeoutMs: NaN, setBreakMs: 180_000 })).toMatch(/tiempo muerto/);
  });

  it('se escribe como mm:ss', () => {
    expect(formatCountdown(30_000)).toBe('00:30');
    expect(formatCountdown(29_001)).toBe('00:30');
    expect(formatCountdown(180_000)).toBe('03:00');
    expect(formatCountdown(-5)).toBe('00:00');
  });
});

describe('rehacer', () => {
  it('recién anotado se puede deshacer y no rehacer', () => {
    const match = play(start(), 'A');
    expect(view(match).canUndo).toBe(true);
    expect(view(match).canRedo).toBe(false);
    expect(canRedo(match)).toBe(false);
  });

  it('devuelve el punto deshecho con su hora original', () => {
    const scored = scorePoint(start(), 'A', at('18:32:05.000'));
    const undone = undoLast(scored, at('18:32:10.000'));
    expect(view(undone).canRedo).toBe(true);
    const redone = redoLast(undone, at('18:32:20.000'));
    expect(score(redone)).toEqual({ A: 1, B: 0 });
    expect(redone.events).toEqual(scored.events);
    expect(redone.events.at(-1)!.recordedAt).toBe('2026-12-09T18:32:05.000Z');
    expect(view(redone).canRedo).toBe(false);
    expect(redone.revision).toBe(undone.revision + 1);
  });

  it('rehace uno a uno y en orden', () => {
    const played = play(start(), 'ABA');
    const undone = undoLast(undoLast(undoLast(played)));
    const twice = redoLast(redoLast(undone));
    expect(twice.events).toEqual(played.events.slice(0, -1));
    expect(view(twice).canUndo).toBe(true);
    expect(view(twice).canRedo).toBe(true);
    expect(redoLast(twice).events).toEqual(played.events);
  });

  it('un evento nuevo descarta lo que quedaba por rehacer', () => {
    const match = scorePoint(undoLast(play(start(), 'A')), 'B');
    expect(view(match).canRedo).toBe(false);
    expect(redoLast(match)).toBe(match);
    expect(score(match)).toEqual({ A: 0, B: 1 });
  });

  it('el primer punto de un set se rehace con el inicio que se llevó', () => {
    const closed = closeSet(winSet(start(), 'A'));
    const scored = scorePoint(closed, 'B', at('18:40:00.000'));
    const undone = undoLast(scored);
    expect(view(undone).phase).toBe('between_sets');
    const redone = redoLast(undone);
    expect(redone.events).toEqual(scored.events);
    expect(view(redone).state.set!.setNumber).toBe(2);
    expect(score(redone)).toEqual({ A: 0, B: 1 });
  });

  it('se rehace un tiempo muerto y un cambio de saque', () => {
    const match = correctServe(addTimeout(play(start(), 'A'), 'B'), 'B');
    const redone = redoLast(redoLast(undoLast(undoLast(match))));
    expect(redone.events).toEqual(match.events);
  });

  it('perder el control descarta lo que se podía rehacer', () => {
    const sent = play(start(), 'AB');
    const undone = undoLast(markSent(sent, sent));
    expect(view(loseControl(undone)).canRedo).toBe(false);
  });

  it('no se envía a la nube', () => {
    const undone = undoLast(play(start(), 'A'));
    expect(toCloudMatch(undone)).not.toHaveProperty('redo');
  });
});

describe('editar equipos', () => {
  it('cambia el nombre sin tocar el marcador y sube la revisión', () => {
    const match = play(start(), 'AB');
    const renamed = renameTeam(match, 'A', '  Ibaiondo ', at('18:10:00.000'));
    expect(renamed.teams.A).toEqual({ name: 'Ibaiondo', color: '#1d4ed8' });
    expect(renamed.events).toBe(match.events);
    expect(renamed.revision).toBe(match.revision + 1);
    expect(renamed.updatedAt).toBe('2026-12-09T18:10:00.000Z');
    expect(toCloudMatch(renamed).teams.A.name).toBe('Ibaiondo');
  });

  it('un nombre vacío vuelve a «Local» o «Visitante»', () => {
    expect(renameTeam(start(), 'B', '   ').teams.B.name).toBe('Visitante');
    expect(renameTeam(start(), 'A', '').teams.A.name).toBe('Local');
  });

  it('el mismo nombre o el mismo color no cambian nada', () => {
    const match = start();
    expect(renameTeam(match, 'A', 'Peñón')).toBe(match);
    expect(recolorTeam(match, 'B', '#b91c1c')).toBe(match);
  });

  it('cambia el color', () => {
    const match = recolorTeam(start(), 'B', '#16a34a');
    expect(match.teams.B).toEqual({ name: 'Ugao', color: '#16a34a' });
    expect(match.revision).toBe(start().revision + 1);
  });

  it('no descarta lo que se puede rehacer', () => {
    const undone = undoLast(play(start(), 'A'));
    expect(view(renameTeam(recolorTeam(undone, 'A', '#000000'), 'A', 'X')).canRedo).toBe(true);
  });
});

describe('intercambiar posiciones', () => {
  it('se recuerda sin subir la revisión ni enviarse, y los puntos van al mismo equipo', () => {
    const match = start();
    const swapped = toggleSwap(match);
    expect(swapped.swapped).toBe(true);
    expect(swapped.revision).toBe(match.revision);
    expect(swapped.updatedAt).toBe(match.updatedAt);
    expect(hasUnsentChanges(markSent(swapped, match))).toBe(false);
    expect(toCloudMatch(swapped)).not.toHaveProperty('swapped');
    expect(score(scorePoint(swapped, 'A'))).toEqual({ A: 1, B: 0 });
    expect(toggleSwap(swapped).swapped).toBe(false);
  });
});

describe('ajustes del partido', () => {
  const setRules = (match: LiveMatch, setNumber: number, over: Partial<SetRules>): MatchRules => ({
    ...match.rules,
    sets: match.rules.sets.map((rules, index) => (index === setNumber - 1 ? { ...rules, ...over } : rules)),
  });
  /** Set 1 ganado por el local y el set 2 con ese marcador. */
  const secondSet = (points: string) => play(startNextSet(closeSet(winSet(start(), 'A')), 'A'), points);
  const currentStart = (match: LiveMatch) =>
    [...match.events].reverse().find((event) => event.type === 'set_start')!;

  it('un partido recién creado al mejor de 5 tiene las reglas por defecto', () => {
    expect(start().rules).toEqual({
      bestOf: 5,
      sets: [
        ...Array.from({ length: 4 }, () => ({ targetPoints: 25, minLead: 2, maxTimeouts: 2 })),
        { targetPoints: 15, minLead: 2, maxTimeouts: 2 },
      ],
    });
  });

  it('a 21 con 20-18 el set sigue y se ofrece cerrarlo al llegar a 21-18', () => {
    const match = secondSet('A'.repeat(20) + 'B'.repeat(18));
    const changed = changeRules(match, setRules(match, 2, { targetPoints: 21 }), 'correct', at('18:50:00.000'));
    expect(score(changed)).toEqual({ A: 20, B: 18 });
    expect(view(changed).phase).toBe('playing');
    expect(view(changed).state.set!.rules.targetPoints).toBe(21);
    const start2 = currentStart(changed);
    const before = currentStart(match);
    expect(start2).toEqual({ ...before, payload: { ...before.payload, targetPoints: 21 } });
    expect(changed.revision).toBe(match.revision + 1);
    expect(view(play(changed, 'A')).phase).toBe('set_won');
  });

  it('a 21 con 20-18 no hay nada que preguntar', () => {
    const match = secondSet('A'.repeat(20) + 'B'.repeat(18));
    expect(rulesOvershoot(match, setRules(match, 2, { targetPoints: 21 }))).toBeNull();
  });

  describe('a 21 con 22-18', () => {
    /** El visitante anota el último: 21-17, 22-17 y 22-18. */
    const at22 = () => secondSet('B'.repeat(17) + 'A'.repeat(21) + 'AB');
    const to21 = (match: LiveMatch) => setRules(match, 2, { targetPoints: 21 });

    it('se pregunta: anotado 22-18, con la meta nueva 21-17', () => {
      const match = at22();
      expect(rulesOvershoot(match, to21(match))).toEqual({
        played: { A: 22, B: 18 },
        atRules: { A: 21, B: 17 },
      });
    });

    it('mantener lo anotado ofrece cerrar el set con 22-18', () => {
      const match = at22();
      const kept = changeRules(match, to21(match), 'keep', at('18:55:00.000'));
      expect(score(kept)).toEqual({ A: 22, B: 18 });
      expect(view(kept).phase).toBe('set_won');
      expect(kept.events.at(-1)).toMatchObject({
        type: 'score_correction',
        recordedAt: '2026-12-09T18:55:00.000Z',
        payload: { score: { A: 22, B: 18 } },
      });
      expect(view(closeSet(kept)).results.at(-1)).toEqual({ score: { A: 22, B: 18 }, winner: 'A' });
    });

    it('corregir ofrece cerrar el set con 21-17 y quita lo anotado después', () => {
      const match = at22();
      const corrected = changeRules(match, to21(match), 'correct');
      expect(score(corrected)).toEqual({ A: 21, B: 17 });
      expect(view(corrected).phase).toBe('set_won');
      expect(corrected.events).toHaveLength(match.events.length - 2);
      expect(view(closeSet(corrected)).results.at(-1)).toEqual({ score: { A: 21, B: 17 }, winner: 'A' });
    });
  });

  it('no cambia los sets cerrados', () => {
    const match = secondSet('AB');
    const set1 = match.events[0];
    const changed = changeRules(match, setRules(match, 1, { targetPoints: 21 }));
    expect(changed.events[0]).toBe(set1);
    expect(view(changed).results).toEqual(view(match).results);
  });

  it('entre sets no reescribe nada: lo usa el set siguiente', () => {
    const closed = closeSet(winSet(start(), 'A'));
    const changed = changeRules(closed, setRules(closed, 2, { targetPoints: 21, maxTimeouts: 3 }));
    expect(changed.events).toEqual(closed.events);
    const next = startNextSet(changed, 'B');
    expect(view(next).state.set!.rules).toEqual({ targetPoints: 21, minLead: 2, maxTimeouts: 3 });
  });

  it('cambia los tiempos muertos del set en curso', () => {
    const match = play(start(), 'A');
    const changed = changeRules(match, setRules(match, 1, { maxTimeouts: 3 }));
    const timeouts = addTimeout(addTimeout(addTimeout(changed, 'B'), 'B'), 'B');
    expect(view(timeouts).state.set!.timeouts).toEqual({ A: 0, B: 3 });
  });

  it('con 2-0 al mejor de 5 no se puede pasar al mejor de 3; con 1-1, sí', () => {
    let twoNil = closeSet(winSet(start(), 'A'));
    twoNil = closeSet(winSet(startNextSet(twoNil, 'B'), 'A'));
    expect(canChangeBestOf(twoNil, 3)).toBe(false);
    expect(changeRules(twoNil, withBestOf(twoNil.rules, 3))).toBe(twoNil);

    let oneAll = closeSet(winSet(start(), 'A'));
    oneAll = closeSet(winSet(startNextSet(oneAll, 'B'), 'B'));
    expect(canChangeBestOf(oneAll, 3)).toBe(true);
    const changed = changeRules(oneAll, withBestOf(oneAll.rules, 3));
    expect(changed.bestOf).toBe(3);
    expect(changed.rules.bestOf).toBe(3);
    expect(toCloudMatch(changed)).toMatchObject({ bestOf: 3, rules: { bestOf: 3 } });
  });

  it('con el set 3 en juego, al pasar al mejor de 3 se juega a 15 y lo decide', () => {
    let match = closeSet(winSet(start(), 'A'));
    match = closeSet(winSet(startNextSet(match, 'B'), 'B'));
    match = play(startNextSet(match, 'A'), 'A'.repeat(14) + 'B'.repeat(10));
    const changed = changeRules(match, withBestOf(match.rules, 3));
    expect(currentStart(changed).payload).toMatchObject({ setNumber: 3, targetPoints: 15 });
    expect(view(changed).phase).toBe('playing');
    const won = closeSet(play(changed, 'A'));
    expect(view(won).phase).toBe('finished');
    expect(view(won).state.matchWinner).toBe('A');
  });

  it('vacía lo que quedaba por rehacer', () => {
    const undone = undoLast(play(start(), 'A'));
    const changed = changeRules(undone, setRules(undone, 1, { targetPoints: 21 }));
    expect(view(changed).canRedo).toBe(false);
  });

  it('rechaza reglas que no son válidas', () => {
    const match = start();
    expect(changeRules(match, setRules(match, 1, { minLead: 0 }))).toBe(match);
    expect(changeRules(match, { bestOf: 3, sets: match.rules.sets })).toBe(match);
  });
});

describe('ajustes del partido', () => {
  const settings = (
    match: LiveMatch,
    over: { name?: string; color?: string; rules?: MatchRules; pauses?: LivePauses } = {},
  ) => ({
    teams: {
      A: match.teams.A,
      B: { name: over.name ?? match.teams.B.name, color: over.color ?? match.teams.B.color },
    },
    rules: over.rules ?? { bestOf: match.rules.bestOf, sets: match.rules.sets.map((set) => ({ ...set })) },
    pauses: over.pauses ?? matchPauses(match),
  });

  it('al subir la meta vuelve a contar un punto que no contaba, sin preguntar', () => {
    const rules = (match: LiveMatch, targetPoints: number) => ({
      bestOf: match.rules.bestOf,
      sets: match.rules.sets.map((set) => ({ ...set, targetPoints })),
    });
    let match = play(start(), 'AB'.repeat(18) + 'AAAA');
    match = changeRules(match, rules(match, 21), 'keep');
    match = undoLast(match);
    expect(score(match)).toEqual({ A: 21, B: 18 });
    expect(rulesOvershoot(match, rules(match, 25))).toBeNull();
    expect(score(changeRules(match, rules(match, 25)))).toEqual({ A: 22, B: 18 });
  });

  it('sin cambios devuelve el mismo partido', () => {
    const match = play(start(), 'A');
    expect(applySettings(match, settings(match))).toBe(match);
  });

  it('todos los cambios suben una sola revisión', () => {
    const match = play(start(), 'A');
    const sets = match.rules.sets.map((set) => ({ ...set, targetPoints: 21 }));
    const changed = applySettings(
      match,
      settings(match, { name: 'Ibaiondo', color: '#15803d', rules: { bestOf: 5, sets } }),
    );
    expect(changed.revision).toBe(match.revision + 1);
    expect(changed.teams.B).toEqual({ name: 'Ibaiondo', color: '#15803d' });
    expect(view(changed).state.set!.rules.targetPoints).toBe(21);
  });

  it('nombres y colores no vacían lo que queda por rehacer; las reglas sí', () => {
    const match = undoLast(play(start(), 'A'));
    expect(view(applySettings(match, settings(match, { name: '' }))).canRedo).toBe(true);
    const sets = match.rules.sets.map((set) => ({ ...set, maxTimeouts: 3 }));
    expect(view(applySettings(match, settings(match, { rules: { bestOf: 5, sets } }))).canRedo).toBe(false);
  });

  it('las pausas suben una sola revisión y no vacían lo que queda por rehacer', () => {
    const match = undoLast(play(start(), 'A'));
    const pauses = { timeoutMs: 60_000, setBreakMs: 300_000 };
    const changed = applySettings(match, settings(match, { pauses }));
    expect(changed.pauses).toEqual(pauses);
    expect(changed.revision).toBe(match.revision + 1);
    expect(view(changed).canRedo).toBe(true);
    expect(changed.events).toEqual(match.events);
  });

  it('no guarda las pausas si son las de por defecto', () => {
    const match = start();
    expect(applySettings(match, settings(match, { pauses: { timeoutMs: 30_000, setBreakMs: 180_000 } }))).toBe(match);
    const changed = applySettings(match, settings(match, { pauses: { timeoutMs: 60_000, setBreakMs: 180_000 } }));
    const restored = applySettings(changed, settings(changed, { pauses: { timeoutMs: 30_000, setBreakMs: 180_000 } }));
    expect(restored).not.toHaveProperty('pauses');
    expect(restored.revision).toBe(changed.revision + 1);
  });

  it('al cambiar de formato, los sets cerrados conservan sus reglas', () => {
    let match = start({ bestOf: 3 });
    match = closeSet(winSet(match, 'A'));
    match = closeSet(winSet(startNextSet(match, 'B'), 'B'));
    match = closeSet(winSet(startNextSet(match, 'A'), 'A', 15));
    expect(rulesForBestOf(match, match.rules, 5).sets.map((set) => set.targetPoints)).toEqual([
      25, 25, 15, 25, 15,
    ]);
  });
});


describe('fallo de saque', () => {
  const start = () =>
    createLiveMatch({
      teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    });
  const score = (match: ReturnType<typeof start>) => viewLiveMatch(match).state.set!.score;

  it('suma el punto al rival, que pasa a sacar, con la marca y la hora', () => {
    const now = new Date('2026-12-28T18:00:00.000Z');
    const match = serviceFault(start(), 'A', now);
    expect(score(match)).toEqual({ A: 0, B: 1 });
    expect(viewLiveMatch(match).state.set!.serving).toBe('B');
    expect(match.events.at(-1)).toMatchObject({
      type: 'point',
      team: 'B',
      recordedAt: now.toISOString(),
      payload: { serviceError: true },
    });
  });

  it('sin el saque o sin juego no hace nada', () => {
    const match = start();
    expect(serviceFault(match, 'B')).toBe(match);
    let won = match;
    for (let point = 0; point < 25; point++) won = scorePoint(won, 'A');
    expect(serviceFault(won, 'A')).toBe(won);
    const closed = closeSet(won);
    expect(serviceFault(closed, 'A')).toBe(closed);
    expect(serviceFault(closed, 'B')).toBe(closed);
  });

  it('se deshace de una vez y se rehace igual', () => {
    const match = start();
    const failed = serviceFault(match, 'A');
    const undone = undoLast(failed);
    expect(undone.events).toEqual(match.events);
    expect(viewLiveMatch(undone).state.set!.serving).toBe('A');
    expect(redoLast(undone).events).toEqual(failed.events);
  });

  it('en punto de set deja el set ganado, como cualquier punto', () => {
    let match = start();
    for (let point = 0; point < 24; point++) match = scorePoint(match, 'B');
    match = scorePoint(match, 'A');
    match = serviceFault(match, 'A');
    expect(score(match)).toEqual({ A: 1, B: 25 });
    expect(viewLiveMatch(match)).toMatchObject({ phase: 'set_won', canCloseSet: true });
  });
});
