import { describe, expect, it } from 'vitest';
import { createLiveMatch, loseControl, markGone, withReadCode, type LiveMatch } from '../domain/live-match';
import type { DeleteResult, SummaryResult } from './live-cloud-client';
import { removeLiveMatch } from './live-match-remover';

const match = (code: string | null = 'ABC234'): LiveMatch => {
  const created = createLiveMatch({
    teams: { A: { name: 'Peñón', color: '#1d4ed8' }, B: { name: 'Ugao', color: '#b91c1c' } },
    bestOf: 3,
    firstServe: 'A',
  });
  return code === null ? created : withReadCode(created, code);
};

interface Setup {
  readonly deleted?: DeleteResult['kind'];
  readonly summary?: SummaryResult['kind'];
  readonly answers?: boolean[];
  readonly online?: boolean;
}

function run(item: LiveMatch, { deleted = 'deleted', summary = 'summary', answers = [true], online = true }: Setup = {}) {
  const calls = { cloudDeletes: [] as string[], localDeletes: [] as string[], questions: [] as string[] };
  const pending = [...answers];
  const outcome = removeLiveMatch(item, {
    live: { delete: async (id) => void calls.localDeletes.push(id) },
    cloud: {
      deleteMatch: async (id, editKey, deviceId) => {
        calls.cloudDeletes.push(`${id} ${editKey} ${deviceId}`);
        return { kind: deleted };
      },
      readSummary: async () => ({ kind: summary }) as SummaryResult,
    },
    deviceId: 'dispositivo',
    confirm: async (message) => {
      calls.questions.push(message);
      return pending.shift() ?? false;
    },
    online: () => online,
  });
  return { outcome, calls };
}

describe('eliminar un partido anterior', () => {
  it('borra de la nube y luego del dispositivo, tras confirmar', async () => {
    const item = match();
    const { outcome, calls } = run(item);
    expect(await outcome).toEqual({ kind: 'removed' });
    expect(calls.questions).toEqual([
      '¿Eliminar «Peñón – Ugao»? Dejará de verse con su enlace y se borrará de este dispositivo.',
    ]);
    expect(calls.cloudDeletes).toEqual([`${item.id} ${item.cloud.editKey} dispositivo`]);
    expect(calls.localDeletes).toEqual([item.id]);
  });

  it('cancelar no borra nada', async () => {
    const { outcome, calls } = run(match(), { answers: [false] });
    expect(await outcome).toEqual({ kind: 'cancelled' });
    expect(calls.cloudDeletes).toEqual([]);
    expect(calls.localDeletes).toEqual([]);
  });

  it('sin conexión avisa y no borra nada, sin preguntar', async () => {
    const { outcome, calls } = run(match(), { online: false });
    expect(await outcome).toEqual({ kind: 'failed', message: 'Hace falta conexión para eliminar «Peñón – Ugao».' });
    expect(calls.questions).toEqual([]);
    expect(calls.localDeletes).toEqual([]);
  });

  it.each([
    ['offline', 'Hace falta conexión para eliminar «Peñón – Ugao».'],
    ['unavailable', 'No se ha podido eliminar «Peñón – Ugao». Inténtalo más tarde.'],
  ] as const)('si la nube no responde (%s), no lo borra del dispositivo', async (deleted, message) => {
    const { outcome, calls } = run(match(), { deleted });
    expect(await outcome).toEqual({ kind: 'failed', message });
    expect(calls.localDeletes).toEqual([]);
  });

  it('sin el control, lo dice y solo lo borra del dispositivo', async () => {
    const item = loseControl(match());
    const { outcome, calls } = run(item, { online: false });
    expect(await outcome).toEqual({ kind: 'removed' });
    expect(calls.questions).toEqual([
      'Lo anota otro dispositivo: «Peñón – Ugao» se borrará solo de este y seguirá viéndose con su enlace. ¿Eliminarlo?',
    ]);
    expect(calls.cloudDeletes).toEqual([]);
    expect(calls.localDeletes).toEqual([item.id]);
  });

  it('si la nube lo rechaza porque ha tomado el control otro dispositivo, vuelve a preguntar', async () => {
    const item = match();
    const { outcome, calls } = run(item, { deleted: 'forbidden', summary: 'summary', answers: [true, true] });
    expect(await outcome).toEqual({ kind: 'removed' });
    expect(calls.questions[1]).toMatch(/^Lo anota otro dispositivo/);
    expect(calls.localDeletes).toEqual([item.id]);
  });

  it('si al volver a preguntar se cancela, sigue en el dispositivo', async () => {
    const { outcome, calls } = run(match(), { deleted: 'forbidden', summary: 'summary', answers: [true, false] });
    expect(await outcome).toEqual({ kind: 'cancelled' });
    expect(calls.localDeletes).toEqual([]);
  });

  it('si la nube lo rechaza porque ya no lo tiene, lo borra del dispositivo', async () => {
    const item = match();
    const { outcome, calls } = run(item, { deleted: 'forbidden', summary: 'missing' });
    expect(await outcome).toEqual({ kind: 'removed' });
    expect(calls.questions).toHaveLength(1);
    expect(calls.localDeletes).toEqual([item.id]);
  });

  it('un partido que nunca llegó a la nube se borra del dispositivo', async () => {
    const item = match(null);
    const { outcome, calls } = run(item, { deleted: 'forbidden' });
    expect(await outcome).toEqual({ kind: 'removed' });
    expect(calls.localDeletes).toEqual([item.id]);
  });
});

describe('eliminar un partido del histórico', () => {
  it('lo borra solo del dispositivo, sin conexión y tras confirmar', async () => {
    const item = markGone(match());
    const { outcome, calls } = run(item, { online: false });
    expect(await outcome).toEqual({ kind: 'removed' });
    expect(calls.questions).toEqual(['¿Eliminar «Peñón – Ugao» de este dispositivo? Ya no está en la nube.']);
    expect(calls.cloudDeletes).toEqual([]);
    expect(calls.localDeletes).toEqual([item.id]);
  });

  it('cancelar lo deja en el histórico', async () => {
    const { outcome, calls } = run(markGone(match()), { answers: [false], online: false });
    expect(await outcome).toEqual({ kind: 'cancelled' });
    expect(calls.localDeletes).toEqual([]);
  });
});
