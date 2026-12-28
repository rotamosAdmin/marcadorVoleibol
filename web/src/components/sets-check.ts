import { previousSetsProblem, type MatchLog } from '../domain/match-state';
import type { BestOf, InitialState, MatchRules, PreviousSets, Score, TeamId } from '../domain/project';
import {
  canCloseSet,
  isFriendly,
  isValidScore,
  MAX_FRIENDLY_SETS,
  setRules,
  validateInitialState,
  validateSetRules,
  validateSetStart,
} from '../domain/volleyball-rules';

export const EMPTY_FIELDS = 'Completa con números todos los campos.';
export const MISSING_RESULTS = 'Indica los puntos de los sets anteriores o solo cuántos ganó cada equipo.';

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
 * Lo que falla en el punto de partida de un partido en directo, con todos los campos que lo causan (D2 de
 * `empezar-partido-ya-comenzado`). Las reglas tienen que valer.
 */
export function checkStart(rules: MatchRules, initialState: InitialState): Problems {
  const { start } = checkSets({ rules, initialState });
  if (start.messages.length === 0) return start;
  // Primero, un set que no existe: de él depende qué más hay que rellenar.
  const lastSet = isFriendly(rules.bestOf) ? MAX_FRIENDLY_SETS : rules.bestOf;
  const { setNumber } = initialState;
  if (!Number.isNaN(setNumber) && !(Number.isInteger(setNumber) && setNumber >= 1 && setNumber <= lastSet)) {
    return { messages: [`El número de set debe estar entre 1 y ${lastSet}.`], fields: [SET_NUMBER_KEY] };
  }
  if (start.fields.length === 0) return { ...start, fields: failingStartFields(rules, initialState) };
  // Faltan números. Si solo son los de los sets anteriores, hay otra forma de indicarlos.
  return start.fields.every((key) => key.startsWith('results.')) ? { ...start, messages: [MISSING_RESULTS] } : start;
}

function failingStartFields(rules: MatchRules, initialState: InitialState): string[] {
  const { setNumber, previousSets, score, timeouts } = initialState;
  const rulesOfSet = setRules(rules, setNumber)!;

  const none: Score = { A: 0, B: 0 };
  const both = (group: string) => TEAMS.map((team) => scoreKey(group, team));
  /** Los que no son enteros desde 0 y, si todos lo son, los dos. */
  const wrong = (group: string, value: Score) => {
    const invalid = TEAMS.filter((team) => !isValidScore({ ...none, [team]: value[team] }));
    return invalid.length > 0 ? invalid.map((team) => scoreKey(group, team)) : both(group);
  };

  const scoreFails =
    validateSetStart({ ...rulesOfSet, setNumber, score, timeouts: none, serving: initialState.serving }).length > 0;
  const overTimeouts = TEAMS.filter(
    (team) => !isValidScore({ ...none, [team]: timeouts[team] }) || timeouts[team] > rulesOfSet.maxTimeouts,
  );
  return [
    ...(scoreFails ? wrong('score', score) : []),
    ...overTimeouts.map((team) => scoreKey('timeouts', team)),
    ...(validateInitialState(rules, { ...initialState, score: none, timeouts: none }).length > 0
      ? failingPreviousSets(rules, previousSets, wrong)
      : []),
  ];
}

/** Los resultados que no son de un set terminado; si todos lo son, no cuadra el conjunto. */
function failingPreviousSets(
  rules: MatchRules,
  previousSets: PreviousSets,
  wrong: (group: string, value: Score) => string[],
): string[] {
  if (previousSets.kind === 'won') return wrong('won', previousSets.won);
  const all = previousSets.results.map((result, index) => ({ result, index }));
  const unfinished = all.filter(({ result, index }) => {
    const rulesOfSet = setRules(rules, index + 1);
    return rulesOfSet && !(isValidScore(result) && canCloseSet(result, rulesOfSet, rules.bestOf));
  });
  return (unfinished.length > 0 ? unfinished : all).flatMap(({ result, index }) => wrong(`results.${index}`, result));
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
