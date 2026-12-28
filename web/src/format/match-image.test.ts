import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeSet, createLiveMatch, scorePoint } from '../domain/live-match';
import { matchShare } from '../domain/match-share';
import type { TeamId } from '../domain/project';
import { matchImage, type ImageTheme } from './match-image';

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 11, 11, 0, 0) + seconds * 1000);

const share = () => {
  let match = createLiveMatch(
    {
      teams: { A: { name: 'Local', color: '#1d4ed8' }, B: { name: 'Visitante', color: '#b91c1c' } },
      bestOf: 3,
      firstServe: 'A',
    },
    at(0),
  );
  for (let i = 1; i <= 25; i++) match = scorePoint(match, 'A' as TeamId, at(i * 30));
  return matchShare(closeSet(match, at(1000)));
};

/** Un `<canvas>` falso que apunta los colores con los que se rellena cada rectángulo. */
function fakeCanvas() {
  const fills: { color: string; w: number; h: number }[] = [];
  const written: string[] = [];
  const context = new Proxy(
    { fillStyle: '' as string },
    {
      get(target, key) {
        if (key === 'fillStyle') return target.fillStyle;
        if (key === 'fillRect')
          return (_x: number, _y: number, w: number, h: number) => fills.push({ color: target.fillStyle, w, h });
        if (key === 'fillText') return (text: string) => written.push(text);
        if (key === 'measureText') return (text: string) => ({ width: text.length * 10 });
        return () => undefined;
      },
      set(target, key, value) {
        (target as Record<string | symbol, unknown>)[key] = value;
        return true;
      },
    },
  );
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (done: (blob: Blob) => void) => done(new Blob(['png'], { type: 'image/png' })),
  };
  vi.stubGlobal('document', { createElement: () => canvas });
  vi.stubGlobal('Path2D', class {});
  return { canvas, fills, written };
}

async function draw(theme: ImageTheme) {
  const { canvas, fills } = fakeCanvas();
  await matchImage(share(), null, theme);
  // El primer relleno es el fondo, de lado a lado.
  return { background: fills[0]!, canvas };
}

afterEach(() => vi.unstubAllGlobals());

describe('imagen del partido', () => {
  it.each([
    { previous: { kind: 'results', results: [{ A: 25, B: 21 }] }, score: { A: 8, B: 5 }, note: ['Empezado en 8-5'], times: [] },
    { previous: { kind: 'won', won: { A: 1, B: 0 } }, score: { A: 0, B: 0 }, note: [], times: ['00:00'] },
  ] as const)('de un partido ya comenzado ($previous.kind) dice «Sin datos» y no da hora', async ({ previous, score, note, times }) => {
    const started = createLiveMatch(
      {
        teams: { A: { name: 'Local', color: '#1d4ed8' }, B: { name: 'Visitante', color: '#b91c1c' } },
        bestOf: 3,
        firstServe: 'A',
        initialState: { setNumber: 2, previousSets: previous, score, serving: 'A', timeouts: { A: 0, B: 0 } },
      },
      at(0),
    );
    const match = scorePoint(started, 'A', at(30));
    const { written } = fakeCanvas();
    await matchImage(matchShare(match), null, 'light');
    expect(written).toEqual(expect.arrayContaining(['Set 1', 'Sin datos', 'Set 2']));
    expect(written.filter((text) => text.startsWith('Empezado'))).toEqual(note);
    // Ni hora de inicio ni duración total; solo la del set que empezó a 0-0.
    expect(written.filter((text) => /\d:\d/.test(text))).toEqual(times);
  });

  it('en oscuro, el fondo es negro', async () => {
    const { background, canvas } = await draw('dark');
    expect(background.color).toBe('#000000');
    expect(background.w).toBe(canvas.width);
    expect(background.h).toBe(canvas.height);
  });

  it('en claro, el fondo es el gris claro de la web', async () => {
    const { background, canvas } = await draw('light');
    expect(background.color).toBe('#f2f2f7');
    expect(background.w).toBe(canvas.width);
    expect(background.h).toBe(canvas.height);
  });

  it('mide lo mismo en los dos temas', async () => {
    const light = await draw('light');
    const dark = await draw('dark');
    expect([light.canvas.width, light.canvas.height]).toEqual([dark.canvas.width, dark.canvas.height]);
  });
});
