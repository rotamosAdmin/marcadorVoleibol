import { describe, expect, it } from 'vitest';
import { defaultSetRules, withBestOf } from '../domain/create-project';
import { logOf, point, s, setEnd, setStart } from '../domain/match-log.testing';
import type { MatchLog } from '../domain/match-state';
import type { BestOf, MatchEvent, MatchRules, TeamId } from '../domain/project';
import {
  changeFields,
  fieldsFromRules,
  formatFieldProblems,
  isOfficialRules,
  markOfficial,
  rulesFromFields,
  type FormatFields,
} from './format-rules';
import { EMPTY_FIELDS } from '../components/sets-check';

const official = (bestOf: BestOf): MatchRules => ({ bestOf, sets: defaultSetRules(bestOf) });
const set = (targetPoints: number, minLead = 2, maxTimeouts = 2) => ({ targetPoints, minLead, maxTimeouts });
const fields = (over: Partial<FormatFields> = {}): FormatFields => ({
  normalPoints: 25,
  lastPoints: 15,
  minLead: 2,
  maxTimeouts: 2,
  playAllSets: false,
  ...over,
});
const logWith = (rules: MatchRules, events: MatchEvent[] = []): MatchLog => ({ ...logOf(events), rules });

/** Sets ganados por cada letra, cerrados, en un partido al mejor de 3. */
const won = (winners: string): MatchEvent[] =>
  [...winners].flatMap((team, index) => {
    const score = team === 'A' ? s(24, 10) : s(10, 24);
    return [setStart({ setNumber: index + 1, score }), point(team as TeamId), setEnd()];
  });

describe('reglas oficiales', () => {
  it('un proyecto nuevo, al mejor de 3 o 5 y amistoso, las usa', () => {
    expect(isOfficialRules(official(5))).toBe(true);
    expect(isOfficialRules(official(3))).toBe(true);
    expect(isOfficialRules(official('friendly'))).toBe(true);
  });

  it('el último set a 25 o jugar todos los sets ya no son las oficiales', () => {
    expect(isOfficialRules({ bestOf: 3, sets: [set(25), set(25), set(25)] })).toBe(false);
    expect(isOfficialRules({ ...official(3), playAllSets: true })).toBe(false);
  });

  it('al cambiar de formato se conservan', () => {
    expect(isOfficialRules(withBestOf(official(5), 3))).toBe(true);
    expect(isOfficialRules(withBestOf(official(3), 'friendly'))).toBe(true);
    expect(isOfficialRules(withBestOf(official('friendly'), 5))).toBe(true);
  });
});

describe('de las reglas a los campos', () => {
  it('desmarcar en un partido al mejor de 3 muestra 25, 15, 2 y 2 sin jugar todos los sets', () => {
    expect(fieldsFromRules(official(3))).toEqual(fields());
  });

  it('un amistoso muestra su regla común', () => {
    expect(fieldsFromRules({ bestOf: 'friendly', sets: [set(21, 1, 3)] })).toMatchObject({
      normalPoints: 21,
      minLead: 1,
      maxTimeouts: 3,
      playAllSets: false,
    });
  });

  it('con sets normales distintos se muestra el del set 1', () => {
    const rules: MatchRules = { bestOf: 5, sets: [set(21), set(23), set(25), set(25), set(11)] };
    expect(fieldsFromRules(rules)).toMatchObject({ normalPoints: 21, lastPoints: 11 });
  });
});

describe('de los campos a las reglas', () => {
  it('las oficiales dan las reglas oficiales', () => {
    expect(rulesFromFields(5, fields())).toEqual(official(5));
    expect(rulesFromFields('friendly', fields())).toEqual(official('friendly'));
  });

  it('21 y 11 al mejor de 5: sets 1 a 4 a 21 y el 5.º a 11, con la misma diferencia y tiempos muertos', () => {
    const rules = rulesFromFields(5, fields({ normalPoints: 21, lastPoints: 11, minLead: 3, maxTimeouts: 1 }));
    expect(rules).toEqual({ bestOf: 5, sets: [set(21, 3, 1), set(21, 3, 1), set(21, 3, 1), set(21, 3, 1), set(11, 3, 1)] });
  });

  it('un amistoso usa una sola regla y nunca juega todos los sets', () => {
    expect(rulesFromFields('friendly', fields({ normalPoints: 21, lastPoints: 9, playAllSets: true }))).toEqual({
      bestOf: 'friendly',
      sets: [set(21)],
    });
  });

  it('jugar todos los sets se guarda al mejor de 3', () => {
    expect(rulesFromFields(3, fields({ playAllSets: true }))).toEqual({ ...official(3), playAllSets: true });
  });

  it('sets normales distintos se unifican al guardar un cambio', () => {
    const rules: MatchRules = { bestOf: 5, sets: [set(21), set(23), set(25), set(25), set(15)] };
    const change = changeFields(logWith(rules), { ...fieldsFromRules(rules), minLead: 3 });
    expect(change).toEqual({ rules: { bestOf: 5, sets: [...Array(4).fill(set(21, 3)), set(15, 3)] } });
  });
});

describe('valores no válidos', () => {
  it('un 0 en la diferencia se rechaza y marca su campo', () => {
    const change = changeFields(logWith(official(5)), fields({ minLead: 0 }));
    expect(change).toEqual({
      messages: ['La diferencia de puntos debe ser un número entero mayor o igual que 1.'],
      fields: ['minLead'],
    });
  });

  it('un campo vacío pide completarlo', () => {
    expect(formatFieldProblems(3, fields({ lastPoints: NaN }))).toEqual({
      messages: [EMPTY_FIELDS],
      fields: ['lastPoints'],
    });
  });

  it('en un amistoso no se mira el último set', () => {
    expect(formatFieldProblems('friendly', fields({ lastPoints: NaN })).messages).toEqual([]);
  });

  it('más de 5 tiempos muertos se rechaza', () => {
    expect(formatFieldProblems(5, fields({ maxTimeouts: 6 })).fields).toEqual(['maxTimeouts']);
  });

  it('unas reglas con las que el estado inicial no vale no se guardan', () => {
    const log: MatchLog = {
      ...logOf([], { setNumber: 2, score: s(20, 18), previousSets: { kind: 'won', won: s(1, 0) } }),
      rules: official(3),
    };
    const change = changeFields(log, fields({ normalPoints: 20 }));
    expect(change).toMatchObject({ fields: [] });
    expect('messages' in change && change.messages[0]).toMatch(/Ajústalo antes en Sets\.$/);
  });
});

describe('volver a las reglas oficiales', () => {
  it('tras 21 puntos y jugar todos los sets, vuelven las oficiales sin jugar todos los sets', () => {
    const rules = rulesFromFields(3, fields({ normalPoints: 21, playAllSets: true }));
    expect(markOfficial(logWith(rules))).toEqual({ rules: official(3) });
  });

  it('se rechaza si el partido ya tiene ganador y juega todos los sets', () => {
    const rules: MatchRules = { ...official(3), playAllSets: true };
    const change = markOfficial(logWith(rules, won('AA')));
    expect(change).toMatchObject({ fields: [] });
    expect('messages' in change && change.messages[0]).toContain('ya tiene ganador');
  });

  it('sin jugar todos los sets, se puede aunque haya ganador', () => {
    const rules: MatchRules = { bestOf: 3, sets: [set(21), set(21), set(15)] };
    expect(markOfficial(logWith(rules, won('AA')))).toEqual({ rules: official(3) });
  });
});
