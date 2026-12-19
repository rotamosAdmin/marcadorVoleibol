import { element } from '../components/element';
import { numberInput, readNumber, segmented, segmentedRow } from '../components/field';
import type { PerTeam, PreviousSets, Score, Team, TeamId } from '../domain/project';
import { scoreKey } from './sets-check';

const TEAMS: readonly TeamId[] = ['A', 'B'];

export interface PreviousSetsFields {
  /** Elección de la forma, nombres de los equipos y filas; el título lo pone quien lo usa. */
  readonly nodes: HTMLElement[];
  /** Muestra las filas de `played` sets, o nada si no hay ninguno. */
  show(played: number): void;
  /** Lo que hay escrito: un campo vacío es `NaN`. Con un solo set por jugar no hay «sets ganados». */
  read(setNumber: number, played: number): PreviousSets;
}

/**
 * Los campos de los sets anteriores, comunes al estado inicial del primer set y a «Corregir los sets
 * anteriores» (D3): la forma de indicarlos, una fila por set o los sets ganados. Cada campo se
 * registra en `fields` con su clave, para marcar los que fallan; `name` distingue el grupo de opciones.
 */
export function createPreviousSetsFields(
  teams: PerTeam<Team>,
  previousSets: PreviousSets,
  fields: Map<string, HTMLInputElement>,
  name = 'previous',
): PreviousSetsFields {
  /** Una sola fila: la etiqueta y, a su derecha, los puntos de los dos equipos. */
  const scorePair = (label: string, group: string, value: Score | undefined) => {
    const inputs = {
      A: numberInput(value?.A, 0),
      B: numberInput(value?.B, 0),
    };
    for (const team of TEAMS) {
      fields.set(scoreKey(group, team), inputs[team]);
      inputs[team].ariaLabel = `${label}, ${teams[team].name}`;
    }
    return {
      node: element(
        'div',
        { className: 'ios-row' },
        element('span', { className: 'ios-row__label' }, label),
        element(
          'span',
          { className: 'score-pair' },
          inputs.A,
          element('span', { ariaHidden: 'true' }, '–'),
          inputs.B,
        ),
      ),
      read: (): Score => ({
        A: readNumber(inputs.A),
        B: readNumber(inputs.B),
      }),
    };
  };

  const kind = segmented(
    'Sets anteriores',
    name,
    [
      ['results', 'Con sus resultados'],
      ['won', 'Solo cuántos ganó cada equipo'],
    ],
    previousSets.kind,
  );
  // Una fila por set, creadas al hacer falta: en un amistoso puede haber hasta 98.
  const results: ReturnType<typeof scorePair>[] = [];
  const resultsHost = element('div', { className: 'sets-results' });
  const showResultRows = (count: number) => {
    while (results.length < count) {
      const index = results.length;
      const score = previousSets.kind === 'results' ? previousSets.results[index] : undefined;
      const result = scorePair(`Set ${index + 1}`, `results.${index}`, score);
      results.push(result);
      resultsHost.append(result.node);
    }
  };
  const won = scorePair('Sets ganados', 'won', previousSets.kind === 'won' ? previousSets.won : undefined);
  const nodes = [
    segmentedRow('Cómo se indican', kind),
    element('div', { className: 'ios-row score-caption', ariaHidden: 'true' }, `${teams.A.name} – ${teams.B.name}`),
    resultsHost,
    won.node,
  ];

  return {
    nodes,
    show: (played) => {
      showResultRows(played);
      nodes.forEach((node) => (node.hidden = played === 0));
      const asResults = kind.value === 'results';
      results.forEach((result, index) => (result.node.hidden = !asResults || index >= played));
      won.node.hidden = asResults;
    },
    read: (setNumber, played) =>
      kind.value === 'won' && setNumber > 1
        ? { kind: 'won', won: won.read() }
        : { kind: 'results', results: results.slice(0, played).map((result) => result.read()) },
  };
}
