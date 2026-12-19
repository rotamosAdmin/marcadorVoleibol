import { previousSetsProblem, type MatchLog } from '../domain/match-state';
import type { BestOf, InitialState, MatchRules, PreviousSets, Score, TeamId } from '../domain/project';
import { validateInitialState, validateSetRules } from '../domain/volleyball-rules';

export const EMPTY_FIELDS = 'Completa con números todos los campos.';

const TEAMS: readonly TeamId[] = ['A', 'B'];
const RULE_FIELDS = ['targetPoints', 'minLead', 'maxTimeouts'] as const;

/** Qué falla en las reglas o en el estado inicial: los avisos y los campos que los causan. */
export interface Problems {
  messages: string[];
  /** Claves de campo (`ruleKey`, `scoreKey`) que hay que marcar. */
  fields: string[];
}

export interface SetsProblems {
  /** Las reglas, en el recuadro «Formato» de «Partido». */
  rules: Problems;
  /** El estado inicial, en la tarjeta del primer set de «Marcador». */
  start: Problems;
}

export const ruleKey = (set: number, field: (typeof RULE_FIELDS)[number]) => `rules.${set}.${field}`;
/** El número del set en que empieza el vídeo, cuando se escribe (amistoso). */
export const SET_NUMBER_KEY = 'setNumber';
export const scoreKey = (group: string, team: TeamId) => `${group}.${team}`;

/**
 * Lo que impide guardar lo escrito, repartido entre las reglas y el estado inicial. Un campo vacío es `NaN`.
 * Si las reglas no valen, el estado inicial no se comprueba: depende de ellas.
 */
export function checkSets(setup: { rules: MatchRules; initialState: InitialState }): SetsProblems {
  const { rules, initialState } = setup;

  const emptyRules = rules.sets.flatMap((set, index) =>
    RULE_FIELDS.filter((field) => Number.isNaN(set[field])).map((field) => ruleKey(index, field)),
  );
  const ruleErrors = rules.sets.flatMap((set, index) =>
    validateSetRules(set).map((message) => ({ index, message: `Set ${index + 1}: ${message}` })),
  );
  const rulesProblems: Problems =
    emptyRules.length > 0
      ? { messages: [EMPTY_FIELDS], fields: emptyRules }
      : {
          messages: ruleErrors.map(({ message }) => message),
          fields: [...new Set(ruleErrors.flatMap(({ index }) => RULE_FIELDS.map((f) => ruleKey(index, f))))],
        };

  const { previousSets } = initialState;
  const scores: [string, Score][] = [
    ['score', initialState.score],
    ['timeouts', initialState.timeouts],
    ...(previousSets.kind === 'won'
      ? [['won', previousSets.won] as [string, Score]]
      : previousSets.results.map((result, index) => [`results.${index}`, result] as [string, Score])),
  ];
  const emptyStart = [
    ...(Number.isNaN(initialState.setNumber) ? [SET_NUMBER_KEY] : []),
    ...scores.flatMap(([group, score]) =>
      TEAMS.filter((team) => Number.isNaN(score[team])).map((team) => scoreKey(group, team)),
    ),
  ];

  if (emptyStart.length > 0) {
    return { rules: rulesProblems, start: { messages: [EMPTY_FIELDS], fields: emptyStart } };
  }
  const startMessages =
    rulesProblems.messages.length > 0 ? [] : validateInitialState(rules, initialState);
  return { rules: rulesProblems, start: { messages: startMessages, fields: [] } };
}

/**
 * Por qué no se pueden guardar esos sets anteriores con la anotación empezada (D4): primero lo mismo que
 * antes del primer set y, si vale, que no termine el partido antes de un set ya anotado.
 */
export function checkPreviousSetsCorrection(log: MatchLog, previousSets: PreviousSets): Problems {
  const { start } = checkSets({ rules: log.rules, initialState: { ...log.initialState, previousSets } });
  if (start.messages.length > 0) return start;
  const problem = previousSetsProblem(log, previousSets);
  return { messages: problem ? [problem] : [], fields: [] };
}

/** El texto discreto bajo «Según reglas oficiales» (D3). */
export function officialRulesText(bestOf: BestOf): string {
  return bestOf === 'friendly'
    ? 'Sets a 25 puntos con diferencia de 2; el partido termina cuando se indique. Dos tiempos muertos por set y equipo.'
    : 'Sets a 25 puntos, salvo el último, a 15, siempre con diferencia de 2. Dos tiempos muertos por set y equipo.';
}
