// Estadísticas de un proyecto del estudio (`estadisticas-en-el-estudio`): de un set o del partido
// entero, combinadas con los proyectos de los sets anteriores. Funciones puras: no tocan los proyectos.
import { collectSets, recordedClock, videoClock, type Clock, type CollectedSets, type MatchStats, type SetStats } from './match-stats';
import type { MatchShare } from './match-share';
import { currentState, replay } from './match-state';
import type { Project, Score } from './project';
import { addSetResult, closedSetWinner, setRules } from './volleyball-rules';

/** Lo que se ve en la pantalla de estadísticas. */
export interface StudioStats {
  readonly stats: MatchStats;
  /** Las cifras grandes de la cabecera: los sets ganados o, de un set, su tanteo. */
  readonly result: Score;
}

/** Lo que ofrece el botón «Estadísticas». */
export interface StatsOptions {
  /** Sets con algún punto, en orden. */
  readonly sets: readonly number[];
  /** Con el proyecto termina el partido. */
  readonly wholeMatch: boolean;
  /** El set que se abre sin preguntar, si es la única opción. */
  readonly direct: number | null;
}

/** Un proyecto guardado que tiene un set anterior terminado (D7). */
export interface SetCandidate {
  readonly project: Project;
  /** Cómo acabó ese set en él. */
  readonly score: Score;
}

/**
 * Los sets del proyecto. Cada duración se mide en el vídeo; si a algún extremo le falta y el proyecto
 * viene de la nube, con la hora real a la que se anotó; si no, no tiene (D3).
 */
export function projectSetStats(project: Project): CollectedSets {
  return collectSets(replay(project), clocksOf(project));
}

export function statsOptions(project: Project): StatsOptions {
  const sets = [...new Set(projectSetStats(project).sets.filter(hasPoints).map(({ number }) => number))];
  const wholeMatch = sets.length > 0 && currentState(project).finished;
  return { sets, wholeMatch, direct: sets.length === 1 && !wholeMatch ? sets[0]! : null };
}

/** Las de un set del proyecto; `null` si no lo tiene o no tiene puntos. */
export function singleSetStats(project: Project, number: number): StudioStats | null {
  const set = projectSetStats(project).sets.find((candidate) => candidate.number === number && hasPoints(candidate));
  if (!set?.score) return null;
  return { stats: { startedAt: null, durationMs: set.durationMs, sets: [set] }, result: set.score };
}

/**
 * Las del partido entero (D2): por cada set anterior al proyecto, el de su proyecto elegido en `picks`
 * (el del set 1 primero) o, si no hay, uno sin datos (D4); detrás, los del proyecto. La duración total
 * va del primer punto al final si todo está en el proyecto, y si no, es la suma de los sets (D6); sin la
 * de algún set, no hay.
 */
export function combineStats(main: Project, picks: readonly (Project | null)[]): StudioStats {
  const own = projectSetStats(main);
  const { setNumber, previousSets } = main.initialState;
  const previous = Array.from(
    { length: setNumber - 1 },
    (_, index) => pickedSet(picks[index] ?? null, index + 1) ?? missingSet(main, index + 1),
  );
  const sets = [...previous, ...own.sets];
  const result =
    previousSets.kind === 'won' ? countWinners(previousSets.won, own.sets) : countWinners({ A: 0, B: 0 }, sets);
  const complete = sets.every((set) => !set.missing && (set.durationMs !== null || !hasPoints(set)));
  const total = setNumber === 1 ? own.durationMs : sets.reduce((sum, set) => sum + (set.durationMs ?? 0), 0);
  return { stats: { startedAt: null, durationMs: complete ? total : null, sets }, result };
}

/** Los demás proyectos con el set `number` terminado, del más reciente al más antiguo (D7). */
export function setCandidates(main: Project, projects: readonly Project[], number: number): SetCandidate[] {
  return projects
    .filter(({ id }) => id !== main.id)
    .flatMap((project) => {
      const set = pickedSet(project, number);
      return set?.score ? [{ project, score: set.score }] : [];
    })
    .sort((a, b) => b.project.updatedAt.localeCompare(a.project.updatedAt));
}

/**
 * El candidato que se propone: el único con los mismos equipos y, si el estado inicial lo guarda, el
 * mismo resultado en ese set; `null` si hay varios o ninguno.
 */
export function proposedCandidate(main: Project, candidates: readonly SetCandidate[], number: number): Project | null {
  const expected = expectedScore(main, number);
  const matching = candidates.filter(
    ({ project, score }) =>
      sameName(project.teams.A.name, main.teams.A.name) &&
      sameName(project.teams.B.name, main.teams.B.name) &&
      (main.initialState.previousSets.kind === 'won' || (expected !== null && sameScore(score, expected))),
  );
  return matching.length === 1 ? matching[0]!.project : null;
}

/** «Acabó 25-19, no 25-21», si el set elegido no acabó como guarda el estado inicial. */
export function resultMismatch(main: Project, number: number, score: Score): string | null {
  const expected = expectedScore(main, number);
  if (!expected || sameScore(score, expected)) return null;
  return `Acabó ${score.A}-${score.B}, no ${expected.A}-${expected.B}`;
}

function clocksOf(project: Project): readonly Clock[] {
  return project.liveSource ? [videoClock, recordedClock] : [videoClock];
}

function hasPoints(set: SetStats): boolean {
  return set.columns.some(({ kind }) => kind === 'point');
}

/** El set `number` del proyecto, si está cerrado o ganado. */
function pickedSet(project: Project | null, number: number): SetStats | null {
  if (!project) return null;
  const { sets, ended } = projectSetStats(project);
  return sets.find((set, index) => set.number === number && ended[index]) ?? null;
}

function missingSet(main: Project, number: number): SetStats {
  const score = expectedScore(main, number);
  const rules = setRules(main.rules, number);
  return {
    number,
    score,
    winner: score && rules ? closedSetWinner(score, rules, main.rules.bestOf) : null,
    durationMs: null,
    columns: [],
    missing: true,
  };
}

function expectedScore({ initialState: { previousSets } }: Project, number: number): Score | null {
  return previousSets.kind === 'results' ? (previousSets.results[number - 1] ?? null) : null;
}

function countWinners(from: Score, sets: readonly SetStats[]): Score {
  return sets.reduce((setsWon, { winner }) => addSetResult(setsWon, winner), from);
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es');
}

function sameScore(a: Score, b: Score): boolean {
  return a.A === b.A && a.B === b.B;
}

/**
 * Lo que se ve y se comparte (D5, D9): la cabecera es la de «Partido» del proyecto, sin fecha ni hora
 * si están vacías, y los equipos llevan su color principal. Solo el partido entero puede ser empate.
 */
export function projectShare(main: Project, { stats, result }: StudioStats, wholeMatch: boolean): MatchShare {
  const { date, time } = main.match;
  const team = ({ name, colors }: Project['teams']['A']) => ({ name, color: colors.primary });
  const names = ({ players }: Project['teams']['A']) => new Map(players.map(({ number, name }) => [number, name]));
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  return {
    teams: { A: team(main.teams.A), B: team(main.teams.B) },
    setsWon: result,
    playerNames: { A: names(main.teams.A), B: names(main.teams.B) },
    draw: wholeMatch && currentState(main).finished && result.A === result.B,
    stats,
    date: day && day.split('-').reverse().join('/'),
    time: time || null,
    day,
  };
}

/**
 * El aviso de los sets sin datos (D4): «Solo el set 4 tendrá su cronología; los sets 1, 2 y 3, solo su
 * resultado.» `null` si todos tienen datos.
 */
export function missingSetsWarning(sets: readonly SetStats[]): string | null {
  const missing = sets.filter((set) => set.missing).map(({ number }) => number);
  if (missing.length === 0) return null;
  const timed = sets.filter((set) => !set.missing).map(({ number }) => number);
  const verb = timed.length === 1 ? 'tendrá' : 'tendrán';
  return `Solo ${setList(timed)} ${verb} su cronología; ${setList(missing)}, solo su resultado.`;
}

/** «el set 4», «los sets 1 y 2», «los sets 1, 2 y 3». */
function setList(numbers: readonly number[]): string {
  if (numbers.length === 1) return `el set ${numbers[0]}`;
  return `los sets ${numbers.slice(0, -1).join(', ')} y ${numbers.at(-1)}`;
}
