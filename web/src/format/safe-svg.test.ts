// Lo que se dibuja para el vídeo solo usa lo que el renderer acepta (D8): si no, el `.exe` rechazaría
// el paquete. La lista se lee de `safe_svg.py` para que no haya dos copias que puedan diferir.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDesign } from '../domain/create-project';
import { templateElements } from '../domain/cover';
import { drawCover, drawLineup } from '../domain/presentation-svg';
import type { Finish, ScoreboardDesign, Team } from '../domain/project';
import { drawScoreboard, type ScoreboardState } from '../domain/scoreboard-svg';
import { packageFiles } from './export-project';
import {
  customCoverProject,
  presentationProject,
  SAMPLE_OPTIONS,
  sponsorsProject,
} from './sample-project.testing';

// Las pruebas se ejecutan desde `web/`.
const SAFE_SVG = readFileSync('../renderer/src/volleyscore_renderer/safe_svg.py', 'utf8');

function pythonSet(name: string): Set<string> {
  const body = new RegExp(`^${name} = \\{([^}]*)\\}`, 'm').exec(SAFE_SVG)?.[1];
  if (!body) throw new Error(`No se encuentra ${name} en safe_svg.py`);
  return new Set([...body.matchAll(/"([^"]+)"/g)].map(([, value = '']) => value));
}

const ELEMENTS = pythonSet('_ELEMENTS');
const ATTRIBUTES = pythonSet('_ATTRIBUTES');
const PNG_MAX_SIDE = Number(/^_PNG_MAX_SIDE = (\d+)/m.exec(SAFE_SVG)?.[1]);
const PNG_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/;
const GRADIENT_URL = /^url\(#([\w-]+)\)$/;
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

const TAG = /<(\/?)([^\s/>]+)((?:\s+[^\s=/>]+="[^"]*")*)\s*(\/?)>/g;
const ATTRIBUTE = /([^\s=]+)="([^"]*)"/g;

const unescape = (text: string) =>
  text.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

/** Lo mismo que `check_svg` de `safe_svg.py`; devuelve lo que no admitiría. */
function rejections(svg: string): string[] {
  const problems: string[] = [];
  if (svg.includes('<!') || svg.includes('<?')) problems.push('declaraciones');
  if (svg.replace(TAG, '').includes('<')) problems.push('etiquetas mal formadas');
  const tags = [...svg.matchAll(TAG)].filter(([, closing]) => !closing);
  const gradients = new Set(
    tags
      .filter(([, , name]) => name === 'linearGradient')
      .map(([, , , attributes = '']) => / id="([^"]*)"/.exec(attributes)?.[1]),
  );
  tags.forEach(([, , name = '', attributes = ''], index) => {
    if (!ELEMENTS.has(name)) problems.push(`elemento ${name}`);
    for (const [, key = '', raw = ''] of attributes.matchAll(ATTRIBUTE)) {
      const value = unescape(raw);
      if (key === 'xmlns' && index === 0 && value === SVG_NAMESPACE) continue;
      if (key === 'href' && name === 'image') {
        problems.push(...imageProblems(value));
      } else if (!ATTRIBUTES.has(key)) {
        problems.push(`atributo ${key} en ${name}`);
      } else if (value.toLowerCase().includes('url(')) {
        // Solo el relleno de un rectángulo con un degradado del mismo dibujo.
        const gradient = GRADIENT_URL.exec(value)?.[1];
        if (name !== 'rect' || key !== 'fill' || !gradients.has(gradient)) problems.push(`url( en ${key}`);
      }
    }
  });
  const root = tags[0];
  if (root?.[2] !== 'svg' || !root[3]?.includes(`xmlns="${SVG_NAMESPACE}"`)) problems.push('raíz');
  // El renderer compara el tamaño como texto con el entero esperado.
  for (const key of ['width', 'height']) {
    const value = new RegExp(` ${key}="([^"]*)"`).exec(root?.[3] ?? '')?.[1];
    if (!value || !/^\d+$/.test(value)) problems.push(`${key} de la raíz`);
  }
  return problems;
}

function imageProblems(url: string): string[] {
  const data = PNG_URL.exec(url)?.[1];
  if (!data) return ['imagen externa'];
  const header = Uint8Array.from(atob(data.slice(0, 32)), (char) => char.charCodeAt(0));
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (header.length < 24 || signature.some((byte, index) => header[index] !== byte)) {
    return ['imagen no válida'];
  }
  const view = new DataView(header.buffer);
  return Math.max(view.getUint32(16), view.getUint32(20)) > PNG_MAX_SIDE ? ['imagen grande'] : [];
}

const measure = (text: string) => text.length * 0.5;

/** PNG de esas medidas; basta con la cabecera. */
function pngOf(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}
const project = presentationProject();
const teams = project.teams;
const FINISHES: readonly Finish[] = ['flat', 'broadcast'];
const LAYOUTS = ['horizontal', 'compact'] as const;

/** Cada elemento que puede ocultarse, a la vista o no: todas las combinaciones. */
const FLAGS = [
  'nameA',
  'nameB',
  'logoA',
  'logoB',
  'score',
  'setsWon',
  'serve',
  'timeouts',
  'timeoutNotice',
  'previousSets',
] as const;

function visibleOf(mask: number): ScoreboardDesign['visible'] {
  const on = (flag: (typeof FLAGS)[number]) => (mask & (1 << FLAGS.indexOf(flag))) !== 0;
  return {
    name: { A: on('nameA'), B: on('nameB') },
    logo: { A: on('logoA'), B: on('logoB') },
    score: on('score'),
    setsWon: on('setsWon'),
    serve: on('serve'),
    timeouts: on('timeouts'),
    timeoutNotice: on('timeoutNotice'),
    previousSets: on('previousSets'),
  };
}

const playing: ScoreboardState = {
  score: { A: 21, B: 19 },
  setsWon: { A: 1, B: 1 },
  serving: 'B',
  timeouts: { A: 1, B: 0 },
  maxTimeouts: 2,
  timeoutNotice: 'A',
  resultsBefore: [
    { score: { A: 25, B: 20 }, winner: 'A' },
    { score: { A: 23, B: 25 }, winner: 'B' },
  ],
  matchEnd: null,
};
const ended: ScoreboardState = { ...playing, setsWon: { A: 1, B: 3 }, timeoutNotice: null, matchEnd: 'B' };
const SLOTS = { marks: 2, results: 2, matchEnd: true };

function scoreboard(design: ScoreboardDesign, state: ScoreboardState, shown: { A: Team; B: Team } = teams) {
  return drawScoreboard(design, shown, state, measure, SLOTS).svg;
}

describe('dibujo admitido por el renderer', () => {
  it('la lista se lee de safe_svg.py', () => {
    expect(ELEMENTS).toEqual(
      new Set(['svg', 'g', 'rect', 'text', 'image', 'defs', 'linearGradient', 'stop']),
    );
    expect(ATTRIBUTES).toContain('stroke-width');
    expect(PNG_MAX_SIDE).toBeGreaterThan(0);
  });

  describe.each(LAYOUTS)('marcador %s', (layout) => {
    it.each(FINISHES)('con acabado %s y todos los elementos visibles y ocultos', (finish) => {
      const problems = new Set<string>();
      for (let mask = 0; mask < 1 << FLAGS.length; mask++) {
        const design = { ...createDesign('x'), layout, finish, visible: visibleOf(mask) };
        for (const state of [playing, ended]) {
          for (const problem of rejections(scoreboard(design, state))) problems.add(problem);
        }
      }
      expect([...problems]).toEqual([]);
    });

    it.each(FINISHES)('con acabado %s, sin escudos y con radios y bordes extremos', (finish) => {
      const all = visibleOf((1 << FLAGS.length) - 1);
      const noLogos = { A: { ...teams.A, logo: null }, B: { ...teams.B, logo: null } };
      for (const box of [
        { radius: 0, gap: 0, border: { width: 0, color: '#ffffff' } },
        { radius: 100, gap: 0, border: { width: 20, color: '#ff0000' } },
        { radius: 30, gap: 60, border: { width: 1, color: '#000000' }, opacity: 0.5 },
      ]) {
        const design = { ...createDesign('x'), layout, finish, visible: all, ...box };
        for (const state of [playing, ended]) {
          expect(rejections(scoreboard(design, state))).toEqual([]);
          expect(rejections(scoreboard(design, state, noLogos))).toEqual([]);
        }
      }
    });
  });

  describe.each(FINISHES)('con acabado %s', (finish) => {
    const design = { ...createDesign('x'), finish };
    const source = { match: project.match, teams, design };
    const noLogos = { ...source, teams: { A: { ...teams.A, logo: null }, B: { ...teams.B, logo: null } } };

    it('portada', () => {
      expect(rejections(drawCover(source, measure))).toEqual([]);
      expect(rejections(drawCover(noLogos, measure))).toEqual([]);
    });

    it('alineación', () => {
      expect(rejections(drawLineup(source, measure))).toEqual([]);
      expect(rejections(drawLineup(noLogos, measure))).toEqual([]);
    });

    it('portada personalizada, con cada plantilla, fondo y elemento', () => {
      const custom = customCoverProject().presentation.cover.design!;
      const big = { ...custom.images.cartel!, png: pngOf(1920, 1080), width: 1920, height: 1080 };
      const backgrounds = [
        { kind: 'color' },
        { kind: 'color', color: '#abcdef' },
        { kind: 'gradient', from: '#000000', to: '#ffffff', angle: 45 },
        { kind: 'image', image: 'pabellon', fit: 'cover' },
        { kind: 'image', image: 'pabellon', fit: 'contain' },
        { kind: 'transparent' },
      ] as const;
      for (const template of ['classic', 'versus', 'lower-third'] as const) {
        for (const background of backgrounds) {
          const added = custom.elements.filter(({ kind }) => kind === 'text' || kind === 'image');
          const elements = [...templateElements(template, source), ...added].map((element) => ({
            ...element,
            style: { opacity: 0.5, align: 'end', fontFamily: 'Oswald', color: '#123456' } as const,
          }));
          const cover = { ...custom, background, elements, images: { ...custom.images, cartel: big } };
          expect(rejections(drawCover({ ...source, cover }, measure))).toEqual([]);
          expect(rejections(drawCover({ ...noLogos, cover }, measure))).toEqual([]);
        }
      }
    });
  });

  it('todas las piezas de patrocinio, la tira de la barra y la pantalla final', async () => {
    const files = await packageFiles(sponsorsProject(), SAMPLE_OPTIONS);
    const drawn = files.filter(({ name }) => name.startsWith('overlay/sponsors/'));
    expect(drawn).toHaveLength(8);
    for (const { name, bytes } of drawn) {
      expect(rejections(new TextDecoder().decode(bytes)), name).toEqual([]);
    }
  });

  it('una imagen de más de 1920 no se admitiría', () => {
    const png = `data:image/png;base64,${btoa(String.fromCharCode(...pngOf(1921, 1)))}`;
    const svg = `<svg xmlns="${SVG_NAMESPACE}" width="10" height="10"><image href="${png}"/></svg>`;
    expect(rejections(svg)).toEqual(['imagen grande']);
  });

  it.each([
    ['una referencia sin degradado', '<rect x="0" y="0" width="1" height="1" fill="url(#g)"/>'],
    [
      'una referencia fuera del relleno de un rectángulo',
      '<defs><linearGradient id="g"/></defs><text x="0" y="0" fill="url(#g)">A</text>',
    ],
    ['un atributo de más', '<text x="0" y="0" letter-spacing="2">A</text>'],
    ['una imagen externa', '<image href="https://example.com/a.png" width="1" height="1"/>'],
  ])('la comprobación rechaza %s', (_, content) => {
    const svg = `<svg xmlns="${SVG_NAMESPACE}" width="10" height="10">${content}</svg>`;
    expect(rejections(svg)).not.toEqual([]);
  });
});
