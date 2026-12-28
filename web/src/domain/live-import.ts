// Proyectos a partir de un partido anotado en directo (L7): el partido entero o un proyecto por set.
// Los eventos llegan sin tiempo de vídeo; se sitúan después en la cronología (L8). Funciones puras.
import { createProject } from './create-project';
import { toCloudMatch, type CloudMatch, type CloudMatchRecord } from './live-cloud';
import { liveLog, viewLiveMatch, type LiveMatch, type LiveTeam } from './live-match';
import { currentState, replay, type MatchStep } from './match-state';
import type { Project, Score, SetStartEvent, Team, TeamId } from './project';
import { readableTextColor } from './readable-color';
import type { SetResult } from './volleyball-rules';

/** Un set del partido, para elegir cuáles importar. */
export interface LiveSet {
  readonly setNumber: number;
  /** Marcador al acabar o, si está en juego, el último. */
  readonly score: Score;
  /** `null` si no ha terminado o, en un amistoso, si se cerró en empate. */
  readonly winner: TeamId | null;
  /** El set está cerrado: con `winner: null`, empatado. */
  readonly closed: boolean;
}

/** Lo que se muestra antes de importar. */
export interface LiveMatchOverview {
  readonly teams: { readonly A: LiveTeam; readonly B: LiveTeam };
  readonly setsWon: Score;
  readonly sets: readonly LiveSet[];
  /** Aún se está anotando: se importa lo anotado hasta ahora. */
  readonly inProgress: boolean;
}

/** El partido entero, o los sets elegidos (un proyecto por set). */
export type LiveImportChoice =
  | { readonly kind: 'match' }
  | { readonly kind: 'sets'; readonly setNumbers: readonly number[] };

export function overviewLiveMatch({ match }: CloudMatchRecord): LiveMatchOverview {
  const { phase, state } = viewLiveMatch(match);
  return {
    teams: match.teams,
    setsWon: state.setsWon,
    sets: splitSets(match).map(({ start, steps }) => {
      const last = steps.at(-1)!.state;
      return {
        setNumber: start.payload.setNumber,
        score: last.set!.score,
        winner: last.closed ? last.setWinner : null,
        closed: last.closed,
      };
    }),
    inProgress: phase !== 'finished',
  };
}

/** Proyectos nuevos, en el orden de los sets. Lanza un error si se elige un set que no existe. */
export function projectsFromLiveMatch(
  record: CloudMatchRecord,
  choice: LiveImportChoice,
  now = new Date(),
): Project[] {
  const { match, code } = record;
  const base = baseProject(record, now);
  if (choice.kind === 'match') {
    const { initialState, events } = liveLog(match);
    return [{ ...base, initialState, events, liveSource: { code, setNumber: null } }];
  }

  const { initialState } = liveLog(match);
  const sets = splitSets(match);
  return [...new Set(choice.setNumbers)]
    .sort((a, b) => a - b)
    .map((setNumber) => {
      const set = sets.find(({ start }) => start.payload.setNumber === setNumber);
      if (!set) throw new Error(`El partido no tiene set ${setNumber}.`);
      const { start, before, setsWonBefore, steps } = set;
      return {
        ...base,
        id: crypto.randomUUID(),
        match: { ...base.match, name: `${base.match.name} · Set ${setNumber}` },
        // El set en que se empezó a anotar conserva su tanteo y sus tiempos muertos.
        initialState:
          setNumber === initialState.setNumber
            ? initialState
            : {
                setNumber,
                // Si de alguno solo se sabe quién lo ganó, cuántos ganó cada equipo.
                previousSets:
                  before.length === setNumber - 1
                    ? { kind: 'results', results: before.map(({ score }) => score) }
                    : { kind: 'won', won: setsWonBefore },
                score: { A: 0, B: 0 },
                serving: start.payload.serving,
                timeouts: { A: 0, B: 0 },
              },
        events: steps.map(({ event }) => event),
        liveSource: { code, setNumber },
      } satisfies Project;
    });
}

/**
 * El partido guardado en el dispositivo, entero, como al importarlo por código. Sin código todavía,
 * va sin `liveSource`: uno vacío no pasaría la validación al importar.
 */
export function projectFromSavedMatch(match: LiveMatch, now = new Date()): Project {
  const { code } = match.cloud;
  const record = { code: code ?? '', match: toCloudMatch(match) };
  const [project] = projectsFromLiveMatch(record, { kind: 'match' }, now);
  if (code) return project!;
  const withoutSource: { -readonly [Key in keyof Project]: Project[Key] } = { ...project! };
  delete withoutSource.liveSource;
  return withoutSource;
}

/** El mismo partido y lo mismo de él: al importar de nuevo, se pregunta si reemplazarlo. */
export function sameLiveSource(a: Project, b: Project): boolean {
  return (
    a.liveSource !== undefined &&
    b.liveSource !== undefined &&
    a.liveSource.code === b.liveSource.code &&
    a.liveSource.setNumber === b.liveSource.setNumber
  );
}

/**
 * El proyecto procede de un partido en directo que aún no ha terminado: el partido entero sin
 * ganador, o el set importado sin cerrar. Es lo que dice la píldora «EN DIRECTO» del escenario; no
 * consulta la nube, así que no sabe si se ha seguido anotando después de importarlo.
 */
export function isStillLive(project: Project): boolean {
  const { liveSource } = project;
  if (!liveSource) return false;
  const state = currentState(project);
  return liveSource.setNumber === null ? !state.finished : !state.closed;
}

/** Nombre del partido: no lo tiene, así que se forma con los equipos. */
export function liveMatchName(teams: LiveMatchOverview['teams']): string {
  return `${teams.A.name} - ${teams.B.name}`;
}

/** Datos comunes: equipos sin escudos ni jugadoras, diseño por defecto, fecha y hora del partido. */
function baseProject({ match }: CloudMatchRecord, now: Date): Project {
  const started = new Date(match.events[0]?.recordedAt ?? match.createdAt);
  const project = createProject(
    { name: liveMatchName(match.teams), date: localDate(started), time: localTime(started) },
    now,
  );
  return {
    ...project,
    teams: { A: team(match.teams.A), B: team(match.teams.B) },
    rules: match.rules,
  };
}

function team({ name, color }: LiveTeam): Team {
  return {
    name,
    abbreviation: [...name.replace(/\s+/g, '')].slice(0, 3).join('').toUpperCase(),
    shortName: '',
    colors: { primary: color, secondary: color, text: readableTextColor(color) },
    logo: null,
    players: [],
  };
}

interface SplitSet {
  readonly start: SetStartEvent;
  /** Sets terminados antes de este, sin los que solo se sabe quién ganó. */
  readonly before: readonly SetResult[];
  /** Sets ganados antes de este, con los anteriores al punto de partida. */
  readonly setsWonBefore: Score;
  /** Sus eventos, empezando por el `set_start`, con el estado en que deja cada uno el partido. */
  readonly steps: MatchStep[];
}

/** Corta los eventos por sus `set_start`. El registro siempre empieza por uno. */
function splitSets(match: CloudMatch): SplitSet[] {
  const sets: SplitSet[] = [];
  for (const step of replay(liveLog(match))) {
    if (step.event.type === 'set_start') {
      const { resultsBefore: before, setsWonBefore } = step.state;
      sets.push({ start: step.event, before, setsWonBefore, steps: [] });
    }
    sets.at(-1)?.steps.push(step);
  }
  return sets;
}

/** `AAAA-MM-DD` en la hora local, la del partido. */
function localDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** «Set 2: 25-21», con «(en juego)» o «(empate)» si no ha terminado con ganador. */
export function setLabel({ setNumber, score, closed, winner }: LiveSet): string {
  const state = !closed ? ' (en juego)' : winner ? '' : ' (empate)';
  return `Set ${setNumber}: ${score.A}-${score.B}${state}`;
}

/** La pregunta al importar algo que ya se importó antes. */
export function conflictMessage(existing: readonly Project[]): string {
  const list = existing.map((project) => `«${project.match.name}»`).join(', ');
  const question =
    existing.length === 1
      ? `Ya importaste esto antes: ${list}. ¿Qué quieres hacer?`
      : `Ya importaste antes parte de esto: ${list}. ¿Qué quieres hacer con ellos?`;
  return `${question} Al reemplazar se pierden los cambios hechos en el escritorio.`;
}
