// Validación de los partidos en directo que llegan a la nube y de las piezas del partido que comparten
// con el paquete. La usan la API, el cliente de la nube y la importación (`AUD-API-010`).
import { defaultSetRules, withPlayAllSets } from '../domain/create-project';
import { validateLineup } from '../domain/court-rotation';
import type { CloudMatch } from '../domain/live-cloud';
import { MAX_NAME_LENGTH, MAX_PLAYER_NUMBER } from '../domain/presentation';
import { PAUSE_LIMITS, type LivePauses, type LiveTeam } from '../domain/live-match';
import type { BestOf, Lineup, MatchEvent, MatchRules, PointPayload, SetRules, Substitution } from '../domain/project';
import { MAX_TIMEOUTS, ruleCount } from '../domain/volleyball-rules';
import {
  color,
  flag,
  id,
  integer,
  invalid,
  list,
  listById,
  nullable,
  object,
  oneOf,
  optional,
  perTeam,
  score,
  string,
  teamId,
  timestamp,
  variant,
  withoutMissing,
  type Parser,
} from './parsers';

/**
 * Partido en directo tal como lo guarda la nube (`live-sharing`, «Datos publicados»): solo equipos
 * con nombre y color, reglas y cronología con la hora real, sin tiempos de vídeo.
 */
export function parseCloudMatch(value: unknown): CloudMatch {
  const { rules, pauses, ...match } = cloudMatch(value, 'partido');
  if (match.events[0]?.type !== 'set_start') throw invalid('partido → events → 1');
  if (match.events.some((event) => event.videoTimeMs !== null)) throw invalid('partido → events');
  // Los partidos guardados antes de poder cambiar las reglas no las traen: las de su formato (D2).
  if (rules && (rules.bestOf !== match.bestOf || rules.sets.length !== ruleCount(match.bestOf))) {
    throw invalid('partido → rules');
  }
  return {
    ...match,
    rules: rules ?? { bestOf: match.bestOf, sets: defaultSetRules(match.bestOf) },
    // Los partidos anteriores no las traen: sin ellas se leen igual que hoy (P2).
    ...(pauses && { pauses }),
  };
}

// --- Piezas del partido ---

const setRules = {
  targetPoints: integer(1),
  minLead: integer(1),
  maxTimeouts: integer(0, MAX_TIMEOUTS),
};

const bestOf = oneOf<BestOf>(3, 5, 'friendly');
const matchRulesFields = withoutMissing(
  object<MatchRules>({
    bestOf,
    sets: list(object<SetRules>(setRules)),
    playAllSets: optional<boolean | undefined>(flag, undefined),
  }),
);
/** «Jugar todos los sets» no existe en un amistoso; desactivado, falta, como en el modelo (T1). */
export const matchRules: Parser<MatchRules> = (value, path) => {
  const rules = matchRulesFields(value, path);
  if (rules.playAllSets && rules.bestOf === 'friendly') throw invalid(`${path} → playAllSets`);
  return withPlayAllSets(rules, rules.playAllSets === true);
};

type EventOf<Type extends MatchEvent['type']> = Extract<MatchEvent, { type: Type }>;

const eventBase = {
  id,
  // Puede ser negativo: el paquete sirve de copia y la cronología lo señala.
  videoTimeMs: nullable(integer(Number.MIN_SAFE_INTEGER)),
  recordedAt: timestamp,
};
const shirtNumber = integer(0, MAX_PLAYER_NUMBER);
const lineupFields = object<Lineup>({
  positions: list(shirtNumber),
  libero: nullable(shirtNumber),
  liberoFor: list(shirtNumber),
});
const lineup: Parser<Lineup> = (value, path) => {
  const fields = lineupFields(value, path);
  if (validateLineup(fields).length > 0) throw invalid(path);
  return fields;
};
const noPayload = object<EventOf<'timeout'>['payload']>({});

export const event = variant<MatchEvent>('type', {
  set_start: object<EventOf<'set_start'>>({
    ...eventBase,
    type: oneOf('set_start'),
    payload: object<EventOf<'set_start'>['payload']>({
      ...setRules,
      setNumber: integer(1),
      score,
      serving: teamId,
      timeouts: score,
    }),
  }),
  point: object<EventOf<'point'>>({
    ...eventBase,
    type: oneOf('point'),
    team: teamId,
    payload: withoutMissing(
      object<PointPayload>({ serviceError: optional<true | undefined>(oneOf(true), undefined) }),
    ),
  }),
  timeout: object<EventOf<'timeout'>>({
    ...eventBase,
    type: oneOf('timeout'),
    team: teamId,
    payload: noPayload,
  }),
  serve_change: object<EventOf<'serve_change'>>({
    ...eventBase,
    type: oneOf('serve_change'),
    team: teamId,
    payload: noPayload,
  }),
  score_correction: object<EventOf<'score_correction'>>({
    ...eventBase,
    type: oneOf('score_correction'),
    payload: object<EventOf<'score_correction'>['payload']>({ score }),
  }),
  lineup: object<EventOf<'lineup'>>({
    ...eventBase,
    type: oneOf('lineup'),
    team: teamId,
    payload: lineup,
  }),
  // Que quien sale esté en el campo depende del resto del registro: lo señala `replay`.
  substitution: object<EventOf<'substitution'>>({
    ...eventBase,
    type: oneOf('substitution'),
    team: teamId,
    payload: object<Substitution>({ out: shirtNumber, in: shirtNumber }),
  }),
  set_end: object<EventOf<'set_end'>>({ ...eventBase, type: oneOf('set_end'), payload: noPayload }),
  match_end: object<EventOf<'match_end'>>({ ...eventBase, type: oneOf('match_end'), payload: noPayload }),
});

// --- Partido en directo ---

const cloudMatch = object<
  Omit<CloudMatch, 'rules' | 'pauses'> & {
    readonly rules: MatchRules | undefined;
    readonly pauses: LivePauses | undefined;
  }
>({
  createdAt: timestamp,
  updatedAt: timestamp,
  teams: perTeam(
    object<LiveTeam>({
      name: string((value) => value.trim() !== '' && value.length <= MAX_NAME_LENGTH),
      color,
    }),
  ),
  bestOf,
  rules: optional<MatchRules | undefined>(matchRules, undefined),
  pauses: optional<LivePauses | undefined>(
    object<LivePauses>({
      timeoutMs: integer(PAUSE_LIMITS.timeoutMs.min, PAUSE_LIMITS.timeoutMs.max),
      setBreakMs: integer(PAUSE_LIMITS.setBreakMs.min, PAUSE_LIMITS.setBreakMs.max),
    }),
    undefined,
  ),
  firstServe: teamId,
  events: listById(event),
  revision: integer(0),
});
