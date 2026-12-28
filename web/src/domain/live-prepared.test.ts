import { expect, it } from 'vitest';
import { newEditKey, toCloudMatch } from './live-cloud';
import { createLiveMatch, hasUnsentChanges, loseControl, scorePoint, startPreparedMatch } from './live-match';

const input = {
  teams: { A: { name: 'CV Marea', color: '#16a34a' }, B: { name: 'CV Norte', color: '#facc15' } },
  bestOf: 5,
  firstServe: 'A',
} as const;
const ID = '11111111-1111-4111-8111-111111111111';
const key = newEditKey();

it('conserva id, secreto y código, sube la revisión y queda por enviar', () => {
  const record = { code: 'K7M4QX', match: toCloudMatch(createLiveMatch(input)) };
  const match = startPreparedMatch(ID, key, record, { ...input, bestOf: 3, firstServe: 'B' });
  expect(match).toMatchObject({
    id: ID,
    bestOf: 3,
    firstServe: 'B',
    revision: record.match.revision + 1,
    cloud: { editKey: key, code: 'K7M4QX', lost: null },
  });
  expect(match.events).toHaveLength(1);
  expect(match.events[0]).toMatchObject({ id: record.match.events[0]!.id, payload: { serving: 'B' } });
  expect(hasUnsentChanges(match)).toBe(true);
  // El primer evento es el de la nube: perder el control no lo descarta.
  expect(loseControl(match).events).toEqual(match.events);
});

it('con algo ya anotado sigue desde la nube y no tiene en cuenta el formulario', () => {
  const record = { code: 'K7M4QX', match: toCloudMatch(scorePoint(createLiveMatch(input), 'A')) };
  const match = startPreparedMatch(ID, key, record, { ...input, firstServe: 'B' });
  expect(match.events).toEqual(record.match.events);
  expect(match.revision).toBe(record.match.revision);
  expect(hasUnsentChanges(match)).toBe(false);
});
