import { defaultSetRules, withPlayAllSets } from '../domain/create-project';
import { currentState, playAllSetsProblem, type MatchLog } from '../domain/match-state';
import type { BestOf, MatchRules, SetRules } from '../domain/project';
import { isFriendly, MAX_TIMEOUTS, validateInitialState } from '../domain/volleyball-rules';
import { EMPTY_FIELDS } from '../components/sets-check';

/** Lo que se escribe en el recuadro «Formato» al desmarcar «Según reglas oficiales». Vacío es `NaN`. */
export interface FormatFields {
  /** «Puntos set normal»: todos los sets salvo el decisivo; en un amistoso, todos. */
  readonly normalPoints: number;
  /** «Puntos último set»: el decisivo. No se usa en un amistoso. */
  readonly lastPoints: number;
  /** «Diferencia puntos para ganar set», la misma en todos. */
  readonly minLead: number;
  /** «Número tiempos muertos», los mismos en todos. */
  readonly maxTimeouts: number;
  /** «Jugar todos los sets». Nunca en un amistoso. */
  readonly playAllSets: boolean;
}

export type FormatField = Exclude<keyof FormatFields, 'playAllSets'>;

/** Las reglas oficiales del formato: sin «Jugar todos los sets». */
function officialRules(bestOf: BestOf): MatchRules {
  return { bestOf, sets: defaultSetRules(bestOf) };
}

/** Si el partido usa las reglas oficiales de su formato (D2). */
export function isOfficialRules(rules: MatchRules): boolean {
  const official = defaultSetRules(rules.bestOf);
  return (
    rules.playAllSets !== true &&
    rules.sets.length === official.length &&
    rules.sets.every((set, index) => sameRules(set, official[index]!))
  );
}

/** Los campos de unas reglas: los del set 1 y, de puntos del último, los del decisivo (D2). */
export function fieldsFromRules(rules: MatchRules): FormatFields {
  const official = defaultSetRules(rules.bestOf);
  const first = rules.sets[0] ?? official[0]!;
  // Un amistoso no tiene decisivo: si pasa a 3 o 5, el último set sale a 15.
  const last = isFriendly(rules.bestOf) ? defaultSetRules(3).at(-1)! : (rules.sets.at(-1) ?? official.at(-1)!);
  return {
    normalPoints: first.targetPoints,
    lastPoints: last.targetPoints,
    minLead: first.minLead,
    maxTimeouts: first.maxTimeouts,
    playAllSets: rules.playAllSets === true,
  };
}

/** Las reglas de los campos: todos los sets normales iguales, el decisivo con sus puntos (D2). */
export function rulesFromFields(bestOf: BestOf, fields: FormatFields): MatchRules {
  const { normalPoints, lastPoints, minLead, maxTimeouts } = fields;
  const normal: SetRules = { targetPoints: normalPoints, minLead, maxTimeouts };
  if (isFriendly(bestOf)) return { bestOf, sets: [normal] };
  const sets = Array.from({ length: bestOf }, (_, index) =>
    index === bestOf - 1 ? { ...normal, targetPoints: lastPoints } : normal,
  );
  return withPlayAllSets({ bestOf, sets }, fields.playAllSets);
}

/** Lo que falla en los campos: los avisos y los campos que hay que marcar. */
export function formatFieldProblems(
  bestOf: BestOf,
  fields: FormatFields,
): { messages: string[]; fields: FormatField[] } {
  const used: FormatField[] = isFriendly(bestOf)
    ? ['normalPoints', 'minLead', 'maxTimeouts']
    : ['normalPoints', 'lastPoints', 'minLead', 'maxTimeouts'];
  const empty = used.filter((key) => Number.isNaN(fields[key]));
  if (empty.length > 0) return { messages: [EMPTY_FIELDS], fields: empty };

  const problems: [FormatField, string][] = [];
  const atLeastOne = (key: FormatField, label: string) => {
    if (!isPositiveInteger(fields[key])) problems.push([key, `${label} debe ser un número entero mayor o igual que 1.`]);
  };
  atLeastOne('normalPoints', isFriendly(bestOf) ? 'Los puntos de cada set' : 'Los puntos de un set normal');
  if (!isFriendly(bestOf)) atLeastOne('lastPoints', 'Los puntos del último set');
  atLeastOne('minLead', 'La diferencia de puntos');
  const { maxTimeouts } = fields;
  if (!Number.isInteger(maxTimeouts) || maxTimeouts < 0 || maxTimeouts > MAX_TIMEOUTS) {
    problems.push(['maxTimeouts', `Los tiempos muertos deben ser un número entero entre 0 y ${MAX_TIMEOUTS}.`]);
  }
  return { messages: problems.map(([, message]) => message), fields: problems.map(([key]) => key) };
}

/** Lo que resulta de un cambio en el recuadro: las reglas que guardar o por qué no se guarda. */
export type FormatChange =
  | { readonly rules: MatchRules }
  | { readonly messages: string[]; readonly fields: FormatField[] };

/**
 * Marcar «Según reglas oficiales»: restablece las del formato y quita «Jugar todos los sets», salvo
 * que el partido ya no lo permita (`playAllSetsProblem`) o el estado inicial no valga con ellas.
 */
export function markOfficial(log: MatchLog): FormatChange {
  const { rules } = log;
  const problem = rules.playAllSets ? playAllSetsProblem(currentState(log), rules, false) : null;
  if (problem) return { messages: [problem], fields: [] };
  return withInitialState(log, officialRules(rules.bestOf));
}

/**
 * Lo escrito en los campos. «Jugar todos los sets» se comprueba al cambiarlo con
 * `playAllSetsProblem`; aquí, los números y que el estado inicial siga valiendo.
 */
export function changeFields(log: MatchLog, fields: FormatFields): FormatChange {
  const { bestOf } = log.rules;
  const problems = formatFieldProblems(bestOf, fields);
  if (problems.messages.length > 0) return problems;
  return withInitialState(log, rulesFromFields(bestOf, fields));
}

function withInitialState(log: MatchLog, rules: MatchRules): FormatChange {
  const [reason] = validateInitialState(rules, log.initialState);
  return reason ? { messages: [`${reason} Ajústalo antes en Sets.`], fields: [] } : { rules };
}

function sameRules(a: SetRules, b: SetRules): boolean {
  return a.targetPoints === b.targetPoints && a.minLead === b.minLead && a.maxTimeouts === b.maxTimeouts;
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}
