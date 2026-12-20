import { describe, expect, it } from 'vitest';
import { createDesign, createProject } from './create-project';
import {
  correction,
  friendlyLogOf,
  logOf,
  matchEnd,
  points,
  s,
  setEnd,
  setStart,
  timeout,
} from './match-log.testing';
import { currentState } from './match-state';
import type { Anchor, Finish, InitialState, MatchEvent, ScoreboardDesign, Team, TeamLogo } from './project';
import {
  drawScoreboard,
  mostTimeouts,
  scoreboardSlots,
  scoreboardState,
  type ScoreboardState,
} from './scoreboard-svg';

const measure = (text: string) => text.length * 0.5;
const logo: TeamLogo = { png: new Uint8Array([1, 2, 3]), width: 10, height: 20 };
const base = createProject({ name: 'Prueba' }).teams;
const teams = {
  A: { ...base.A, name: 'Alfa', abbreviation: 'ALF', logo },
  B: { ...base.B, name: 'Beta', abbreviation: 'BET', logo },
};
const state: ScoreboardState = {
  score: s(21, 19),
  setsWon: s(2, 1),
  serving: 'A',
  timeouts: s(0, 0),
  maxTimeouts: 2,
  timeoutNotice: null,
  resultsBefore: [],
  matchEnd: null,
};

interface Options {
  design?: Partial<ScoreboardDesign>;
  visible?: Partial<ScoreboardDesign['visible']>;
  A?: Partial<Team>;
  B?: Partial<Team>;
  state?: Partial<ScoreboardState>;
  /** El mayor máximo de tiempos muertos del proyecto. */
  slots?: number;
  /** Los sets anteriores a los que se deja sitio. */
  resultSlots?: number;
  /** El partido llega a terminar. */
  ends?: boolean;
}

/** Plano salvo que se pida otro: es el dibujo de antes de existir el acabado. */
function draw(options: Options = {}) {
  const design = { ...createDesign('x'), nameStyle: 'short' as const, finish: 'flat' as const, ...options.design };
  return drawScoreboard(
    { ...design, visible: { ...design.visible, ...options.visible } },
    { A: { ...teams.A, ...options.A }, B: { ...teams.B, ...options.B } },
    { ...state, ...options.state },
    measure,
    { marks: options.slots ?? 2, results: options.resultSlots ?? 0, matchEnd: options.ends ?? false },
  );
}

const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((match) => match[1]);
const count = (svg: string, name: string) => svg.split(`<${name} `).length - 1;

const rects = (svg: string) =>
  [...svg.matchAll(/<rect ([^>]*)>/g)].map(([, attributes = '']) => {
    const get = (key: string) => Number(new RegExp(`(?:^| )${key}="([^"]*)"`).exec(attributes)?.[1]);
    return {
      x: get('x'),
      y: get('y'),
      width: get('width'),
      height: get('height'),
      lit: !attributes.includes('opacity='),
      square: !attributes.includes('rx='),
    };
  });
/** Las marcas de tiempos muertos: los únicos rectángulos sin esquinas redondeadas. */
const marks = (svg: string) => rects(svg).filter(({ square }) => square);

/** Lo que ocupa cada texto, imagen y marca de saque. */
function contentBoxes(svg: string) {
  return [...svg.matchAll(/<(text|image|rect)([^>]*?)\/?>([^<]*)/g)].flatMap((match) => {
    const [name = '', attributes = '', text = ''] = match.slice(1);
    const get = (key: string) => Number(new RegExp(` ${key}="([^"]*)"`).exec(attributes)?.[1]);
    const x = get('x');
    const y = get('y');
    if (name === 'text') {
      const size = get('font-size');
      const width = measure(text) * size;
      const left = x - (attributes.includes('"middle"') ? width / 2 : 0);
      return [{ left, right: left + width, top: y - size * 0.7, bottom: y }];
    }
    const isServe = get('width') === get('height') && get('rx') === get('width') / 2;
    if (name === 'rect' && !isServe) return [];
    return [{ left: x, right: x + get('width'), top: y, bottom: y + get('height') }];
  });
}

describe.each(['horizontal', 'compact'] as const)('marcador %s', (layout) => {
  const inLayout = (options: Options = {}) =>
    draw({ ...options, design: { layout, ...options.design } });

  it('muestra nombres, escudos, puntos, sets y saque', () => {
    const { svg } = inLayout();
    expect(texts(svg)).toEqual(
      layout === 'horizontal'
        ? ['Alfa', '2', '21', '19', '1', 'Beta']
        : ['Alfa', '2', '21', 'Beta', '1', '19'],
    );
    expect(count(svg, 'image')).toBe(2);
    expect(contentBoxes(svg)).toHaveLength(9);
  });

  it('solo usa elementos que el navegador y resvg dibujan igual', () => {
    const names = new Set([...inLayout().svg.matchAll(/<(\w+)/g)].map((match) => match[1]));
    expect([...names].sort()).toEqual(['g', 'image', 'rect', 'svg', 'text']);
  });

  it.each([
    ['sets', 7, { setsWon: false }],
    ['puntos', 7, { score: false }],
    ['saque', 8, { serve: false }],
    ['nombres', 7, { name: { A: false, B: false } }],
    ['escudos', 7, { logo: { A: false, B: false } }],
  ])('sin %s se estrecha', (_, elements, visible) => {
    const drawing = inLayout({ visible });
    expect(drawing.width).toBeLessThan(inLayout().width);
    expect(contentBoxes(drawing.svg)).toHaveLength(elements);
  });

  it('oculta por separado lo de cada equipo', () => {
    const { svg } = inLayout({
      visible: { name: { A: false, B: true }, logo: { A: true, B: false } },
    });
    expect(texts(svg)).toHaveLength(5);
    expect(count(svg, 'image')).toBe(1);
  });

  it('con todo oculto es una imagen vacía pero válida', () => {
    const none = { A: false, B: false };
    const drawing = inLayout({
      visible: { name: none, logo: none, score: false, setsWon: false, serve: false, timeouts: false, timeoutNotice: false },
    });
    expect(drawing).toMatchObject({ width: 1, height: 1 });
    expect(count(drawing.svg, 'rect')).toBe(0);
  });

  it('sin escudo no deja hueco ni imagen', () => {
    const without = inLayout({ A: { logo: null }, B: { logo: null } });
    expect(without).toEqual(inLayout({ visible: { logo: { A: false, B: false } } }));
    expect(count(without.svg, 'image')).toBe(0);
  });

  it('reduce un nombre largo hasta que cabe, sin cortarlo ni solaparlo', () => {
    const shortName = 'Nombre larguísimo '.repeat(5).trim();
    const { svg, width, height } = inLayout({ A: { shortName } });
    expect(texts(svg)).toContain(shortName);
    expect(width).toBeLessThan(1500);
    const boxes = contentBoxes(svg);
    for (const [index, a] of boxes.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.right).toBeLessThanOrEqual(width);
      expect(a.top).toBeGreaterThanOrEqual(0);
      expect(a.bottom).toBeLessThanOrEqual(height);
      for (const b of boxes.slice(index + 1)) {
        expect(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        ).toBe(true);
      }
    }
  });

  it('mide igual en todos los estados', () => {
    const { width, height } = inLayout();
    for (const score of [s(0, 0), s(111, 109)]) {
      const drawing = inLayout({ state: { score, serving: 'B', setsWon: s(0, 0) } });
      expect(drawing).toMatchObject({ width, height });
    }
  });

  it.each([
    ['full', 'Alfa'],
    ['short', 'Corto'],
    ['abbreviation', 'ALF'],
  ] as const)('muestra el nombre elegido: %s', (nameStyle, expected) => {
    const { svg } = inLayout({ design: { nameStyle }, A: { shortName: 'Corto' } });
    expect(texts(svg)[0]).toBe(expected);
  });

  it.each(['', ' \u0000 '])('si el elegido está vacío (%j), muestra el completo', (empty) => {
    for (const nameStyle of ['short', 'abbreviation'] as const) {
      const { svg } = inLayout({ design: { nameStyle }, A: { shortName: empty, abbreviation: empty } });
      expect(texts(svg)[0]).toBe('Alfa');
    }
  });

  it('con la abreviatura es más estrecho', () => {
    const { width } = inLayout({ design: { nameStyle: 'abbreviation' } });
    expect(width).toBeLessThan(inLayout({ design: { nameStyle: 'full' } }).width);
  });

  it('usa los colores de equipo o los generales', () => {
    const own = { primary: '#111111', secondary: '#222222', text: '#333333' };
    const colors = {
      primary: '#444444',
      secondary: '#555555',
      background: '#666666',
      text: '#777777',
    };
    const colorsIn = (useTeamColors: boolean) => {
      const { svg } = inLayout({
        A: { colors: own },
        B: { colors: own },
        design: { useTeamColors, colors },
      });
      return [...new Set([...svg.matchAll(/fill="(#\w+)"/g)].map((match) => match[1]))].sort();
    };
    expect(colorsIn(true)).toEqual(['#111111', '#222222', '#333333', '#666666', '#777777']);
    expect(colorsIn(false)).toEqual(['#444444', '#555555', '#666666', '#777777']);
  });

  it('aplica tipografía, opacidad, borde, radio y separación', () => {
    const { svg, width } = inLayout({
      design: {
        fontFamily: 'Oswald',
        opacity: 0.5,
        border: { width: 3, color: '#abcdef' },
        radius: 17,
        gap: 20,
      },
    });
    expect(svg).toContain('font-family="Oswald"');
    expect(svg).toContain('<g opacity="0.5">');
    expect(svg).toContain('stroke="#abcdef" stroke-width="3"');
    expect(svg).toContain('rx="17"');
    expect(width).toBeGreaterThan(inLayout().width);
  });

  it('marca el saque del equipo que saca', () => {
    const serveOf = (serving: 'A' | 'B') =>
      contentBoxes(
        inLayout({
          state: { serving },
          visible: { score: false, setsWon: false, name: { A: false, B: false } },
          design: { sizes: { score: 48, name: 36, logo: 60 } },
        }).svg,
      ).find((box) => box.right - box.left < 20);
    const a = serveOf('A')!;
    const b = serveOf('B')!;
    if (layout === 'horizontal') expect(a.left).toBeLessThan(b.left);
    else expect(a.top).toBeLessThan(b.top);
  });
});

describe.each(['horizontal', 'compact'] as const)('acabado en el %s', (layout) => {
  const inFinish = (finish: Finish, options: Options = {}) =>
    draw({ ...options, design: { layout, finish, ...options.design } });
  const plates = (svg: string) =>
    [...svg.matchAll(/<rect ([^>]*)\/>/g)]
      .map(([, attributes = '']) => attributes)
      .filter((attributes) => /fill="#(?!ffffff"|000000")/.test(attributes))
      .filter((attributes) => !attributes.includes('opacity='));

  it('sin acabado, el dibujo es el plano', () => {
    // Como los diseños guardados antes de existir.
    const saved: Omit<ScoreboardDesign, 'finish'> & { finish?: Finish } = createDesign('x');
    delete saved.finish;
    const design = { ...saved, layout, visible: { ...saved.visible, previousSets: true } };
    const shown = { ...state, resultsBefore: [{ score: s(25, 20), winner: 'A' as const }], timeoutNotice: 'B' as const };
    const slots = { marks: 2, results: 2, matchEnd: true };
    expect(drawScoreboard(design, teams, shown, measure, slots)).toEqual(
      drawScoreboard({ ...design, finish: 'flat' }, teams, shown, measure, slots),
    );
  });

  it('el plano no lleva brillo, filete ni grupos', () => {
    const { svg } = inFinish('flat');
    expect(svg).not.toContain('<g opacity="0.08"');
    expect(svg).not.toContain('stroke="#ffffff"');
    expect(texts(svg)).toContain('Alfa');
  });

  it('el televisivo pone brillo arriba, sombra abajo y filete en cada placa', () => {
    const { svg } = inFinish('broadcast', { design: { radius: 8, border: { width: 0, color: '#ffffff' } } });
    const lit = svg.match(/<g opacity="0.08">/g) ?? [];
    const shaded = svg.match(/<g opacity="0.1">/g) ?? [];
    const edges = svg.match(/<rect [^>]*fill="none" stroke="#ffffff" stroke-width="0.5" opacity="0.18"\/>/g) ?? [];
    // Fondo, celdas de los equipos y de los sets ganados.
    const count = plates(inFinish('flat').svg).length;
    expect(count).toBeGreaterThanOrEqual(5);
    expect([lit.length, shaded.length, edges.length]).toEqual([count, count, count]);
  });

  it('cada mitad cubre exactamente su mitad de la placa', () => {
    const { svg } = inFinish('broadcast');
    const [background = ''] = plates(svg);
    const get = (attributes: string, key: string) =>
      Number(new RegExp(`(?:^| )${key}="([^"]*)"`).exec(attributes)?.[1]);
    const [y, height] = [get(background, 'y'), get(background, 'height')];
    const halves = [...svg.matchAll(/<g opacity="(0\.08|0\.1)">(.*?)<\/g>/g)].slice(0, 2);
    for (const [, opacity, content = ''] of halves) {
      const parts = [...content.matchAll(/<rect ([^>]*)\/>/g)].map(([, attributes = '']) => ({
        top: get(attributes, 'y'),
        bottom: get(attributes, 'y') + get(attributes, 'height'),
      }));
      const top = Math.min(...parts.map((part) => part.top));
      const bottom = Math.max(...parts.map((part) => part.bottom));
      expect([top, bottom]).toEqual(
        opacity === '0.08' ? [y, y + height / 2] : [y + height / 2, y + height],
      );
    }
  });

  it('el televisivo pone los nombres en mayúsculas, con la misma tipografía', () => {
    const flat = inFinish('flat', { A: { shortName: 'Ñandúes' } });
    const broadcast = inFinish('broadcast', { A: { shortName: 'Ñandúes' } });
    expect(texts(broadcast.svg)).toEqual(expect.arrayContaining(['ÑANDÚES', 'BETA']));
    const fonts = (svg: string) => new Set(svg.match(/font-family="[^"]*"/g));
    expect(fonts(broadcast.svg)).toEqual(fonts(flat.svg));
  });

  it('y en el letrero de tiempo muerto', () => {
    const { svg } = inFinish('broadcast', { state: { timeoutNotice: 'B' } });
    expect(texts(svg)).toContain('TIEMPO MUERTO · BETA');
  });

  it('con un nombre largo en mayúsculas, se reduce hasta caber sin solaparse', () => {
    const shortName = 'Nombre larguísimo '.repeat(5).trim();
    const { svg, width, height } = inFinish('broadcast', { A: { shortName } });
    expect(texts(svg)).toContain(shortName.toLocaleUpperCase('es'));
    const boxes = contentBoxes(svg);
    for (const [index, a] of boxes.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.right).toBeLessThanOrEqual(width);
      expect(a.top).toBeGreaterThanOrEqual(0);
      expect(a.bottom).toBeLessThanOrEqual(height);
      for (const b of boxes.slice(index + 1)) {
        expect(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        ).toBe(true);
      }
    }
  });

  it('mide lo mismo que el plano', () => {
    const { width, height } = inFinish('flat');
    expect(inFinish('broadcast')).toMatchObject({ width, height });
  });
});

describe.each(['horizontal', 'compact'] as const)('marcas de tiempos muertos en el %s', (layout) => {
  const inLayout = (options: Options = {}) =>
    draw({ ...options, design: { layout, ...options.design } });
  const hidden = { timeouts: false };

  it.each([0, 2, 5])('con máximo %d, una por tiempo muerto y equipo', (maxTimeouts) => {
    const timeouts = s(Math.min(1, maxTimeouts), maxTimeouts);
    const { svg, width } = inLayout({ slots: maxTimeouts, state: { maxTimeouts, timeouts } });
    const drawn = marks(svg);
    expect(drawn).toHaveLength(maxTimeouts * 2);
    // Primero las de A; de izquierda a derecha, las pedidas.
    expect(drawn.map(({ lit }) => lit)).toEqual(
      Array.from({ length: maxTimeouts * 2 }, (_, i) => i < timeouts.A || i >= maxTimeouts),
    );
    expect(width).toBe(inLayout({ visible: hidden }).width);
  });

  it.each([0, 2, 5])('con máximo %d y todo lo demás a la vista, nada se solapa', (maxTimeouts) => {
    const { svg, width, height } = inLayout({ slots: maxTimeouts, state: { maxTimeouts } });
    const boxes = [
      ...contentBoxes(svg),
      ...marks(svg).map(({ x, y, width: w, height: h }) => ({ left: x, right: x + w, top: y, bottom: y + h })),
    ];
    for (const [index, a] of boxes.entries()) {
      expect(Math.min(a.left, a.top)).toBeGreaterThanOrEqual(0);
      expect(a.right).toBeLessThanOrEqual(width);
      expect(a.bottom).toBeLessThanOrEqual(height);
      for (const b of boxes.slice(index + 1)) {
        expect(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        ).toBe(true);
      }
    }
  });

  it('el tamaño no cambia entre sets con máximos distintos', () => {
    const { width, height } = inLayout({ slots: 5, state: { maxTimeouts: 5 } });
    const sides = new Set<number>();
    for (const maxTimeouts of [0, 1, 2, 5]) {
      const drawing = inLayout({ slots: 5, state: { maxTimeouts } });
      expect(drawing).toMatchObject({ width, height });
      for (const mark of marks(drawing.svg)) sides.add(mark.width);
    }
    expect(sides.size).toBe(1);
  });

  it('ocultas, o si ningún set los admite, no dejan hueco', () => {
    const drawing = inLayout({ visible: hidden });
    expect(marks(drawing.svg)).toEqual([]);
    expect(inLayout({ slots: 0, state: { maxTimeouts: 0 } })).toEqual(drawing);
  });

  it('se reducen para caber en una celda estrecha', () => {
    const none = { A: false, B: false };
    const visible = { name: none, logo: none };
    const options = { slots: 5, state: { maxTimeouts: 5 } };
    const drawing = inLayout({ ...options, visible });
    expect(drawing.width).toBe(inLayout({ visible: { ...visible, ...hidden } }).width);
    expect(marks(drawing.svg)).toHaveLength(10);
    expect(marks(drawing.svg)[0]!.width).toBeLessThan(marks(inLayout(options).svg)[0]!.width);
  });

  it.each([
    ['los puntos', {}],
    ['los sets', { score: false }],
    ['nada', { score: false, setsWon: false }],
  ])('sin celda de equipo, se ven con %s', (_, rest) => {
    const none = { A: false, B: false };
    const visible = { name: none, logo: none, serve: false, ...rest };
    const { svg, width } = inLayout({ visible });
    expect(marks(svg)).toHaveLength(4);
    for (const mark of marks(svg)) expect(mark.x + mark.width).toBeLessThanOrEqual(width);
  });
});

describe.each(['horizontal', 'compact'] as const)('alineación en el %s', (layout) => {
  const inLayout = (options: Options = {}) =>
    draw({
      ...options,
      design: { layout, ...options.design },
      visible: { timeoutNotice: false, ...options.visible },
    });
  const rows = layout === 'horizontal' ? 1 : 2;
  /** El centro de cada fila de un diseño sin borde: sus rectángulos miden lo que la fila. */
  const rowCenters = (svg: string) => {
    const heights = rects(svg).slice(1).filter(({ square, width, height }) => !square && width !== height);
    return [...new Set(heights.map(({ y, height }) => Math.round((y + height / 2) * 100) / 100))];
  };
  /** Altura de las mayúsculas de cada tipografía respecto a su tamaño. */
  const capHeights = { Inter: 0.728, Oswald: 0.81, 'Barlow Condensed': 0.7, Rajdhani: 0.643 };
  const capHeight = capHeights[createDesign('x').fontFamily];

  /** Alturas distintas a las que están centrados nombres, saque y cifras. */
  function axes(svg: string): number[] {
    const centers = [...svg.matchAll(/<(text|image|rect) ([^>]*?)\/?>/g)].flatMap(([, name, rest]) => {
      const get = (key: string) => Number(new RegExp(`(?:^| )${key}="([^"]*)"`).exec(rest!)?.[1]);
      if (name === 'text') return [get('y') - (get('font-size') * capHeight) / 2];
      const isServe = get('width') === get('height') && get('rx') === get('width') / 2;
      return isServe ? [get('y') + get('height') / 2] : [];
    });
    return [...new Set(centers.map((center) => Math.round(center * 100) / 100))];
  }

  const sizes = [
    { score: 48, name: 36, logo: 48 },
    { score: 12, name: 8, logo: 8 },
    { score: 200, name: 8, logo: 8 },
    { score: 12, name: 150, logo: 8 },
    { score: 12, name: 8, logo: 250 },
    { score: 200, name: 150, logo: 250 },
  ];

  describe.each(sizes)('con números $score, nombres $name y escudos $logo', (size) => {
    it.each([
      ['con marcas', {}],
      ['sin marcas', { visible: { timeouts: false } }],
      ['con un solo escudo', { B: { logo: null } }],
    ] as [string, Options][])('%s, todo va en el centro de su fila y nada se solapa', (_, options) => {
      const drawing = inLayout({
        ...options,
        slots: 5,
        state: { maxTimeouts: 5 },
        design: { sizes: size },
      });
      expect(rowCenters(drawing.svg)).toHaveLength(rows);
      expect(axes(drawing.svg)).toEqual(rowCenters(drawing.svg));
      const boxes = [
        ...contentBoxes(drawing.svg),
        ...marks(drawing.svg).map(({ x, y, width, height }) => ({
          left: x,
          right: x + width,
          top: y,
          bottom: y + height,
        })),
      ];
      for (const [index, a] of boxes.entries()) {
        expect(Math.min(a.left, a.top)).toBeGreaterThanOrEqual(0);
        expect(a.right).toBeLessThanOrEqual(drawing.width);
        expect(a.bottom).toBeLessThanOrEqual(drawing.height);
        for (const b of boxes.slice(index + 1)) {
          expect(
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          ).toBe(true);
        }
      }
    });
  });

  it.each([8, 48, 250])('el escudo de %d queda centrado junto con sus marcas', (logoSize) => {
    const { svg } = inLayout({ design: { sizes: { score: 48, name: 36, logo: logoSize } } });
    const top = Number(/<image [^>]*?y="([^"]*)"/.exec(svg)![1]);
    const mark = marks(svg)[0]!;
    expect((top + mark.y + mark.height) / 2).toBeCloseTo(rowCenters(svg)[0]!, 2);
  });

  it('con los escudos, las marcas no agrandan la fila más que antes', () => {
    // 48 del escudo, 4 de hueco y 10,08 de marca, más los márgenes.
    const { height } = inLayout();
    expect(height).toBe(Math.ceil(rows * (48 + 4 + 10.08 + 16 + 8) - 8 + 16));
  });
});

describe.each(['horizontal', 'compact'] as const)('centro de las marcas en el %s', (layout) => {
  const PADDING = 12;
  const attribute = (element: string, key: string) =>
    Number(new RegExp(` ${key}="([^"]*)"`).exec(element)?.[1]);

  /** Centro y ancho de las marcas de cada equipo. */
  function groups(svg: string, max: number) {
    return [marks(svg).slice(0, max), marks(svg).slice(max)].map((group) => {
      const left = group[0]!.x;
      const right = group.at(-1)!.x + group.at(-1)!.width;
      return { center: (left + right) / 2, width: right - left, y: group[0]!.y };
    });
  }

  const logos = (svg: string) =>
    [...svg.matchAll(/<image [^>]*>/g)].map(([image]) => ({
      center: attribute(image, 'x') + attribute(image, 'width') / 2,
      width: attribute(image, 'width'),
      bottom: attribute(image, 'y') + attribute(image, 'height'),
    }));

  const names = (svg: string) =>
    [...svg.matchAll(/<text ([^>]*)>(Alfa|Beta más largo)</g)].map(([, rest, text]) => {
      const element = ` ${rest}`;
      const width = measure(text!) * attribute(element, 'font-size');
      const middle = element.includes('"middle"');
      return { center: attribute(element, 'x') + (middle ? 0 : width / 2), width };
    });

  const inLayout = (max: number, options: Options = {}) =>
    draw({
      ...options,
      B: { name: 'Beta más largo', ...options.B },
      slots: max,
      state: { maxTimeouts: max },
      design: { layout, ...options.design },
    });

  describe.each([2, 5])('con máximo %d', (max) => {
    it.each([8, 48, 250])('van centradas bajo cada escudo de %d', (logoSize) => {
      const { svg } = inLayout(max, {
        design: { sizes: { score: 48, name: 36, logo: logoSize } },
      });
      const drawn = groups(svg, max);
      for (const [team, logo] of logos(svg).entries()) {
        expect(drawn[team]!.center).toBeCloseTo(logo.center, 2);
        expect(drawn[team]!.width).toBeLessThanOrEqual(logo.width + PADDING * 2 + 0.01);
        expect(drawn[team]!.y).toBeGreaterThan(logo.bottom);
      }
      if (layout === 'horizontal') expect(drawn[0]!.y).toBe(drawn[1]!.y);
    });

    it('sin escudo, van centradas bajo el nombre', () => {
      const none = { A: false, B: false };
      const { svg } = inLayout(max, { visible: { logo: none } });
      const drawn = groups(svg, max);
      for (const [team, name] of names(svg).entries()) {
        expect(drawn[team]!.center).toBeCloseTo(name.center, 2);
        expect(drawn[team]!.width).toBeLessThanOrEqual(name.width + PADDING * 2 + 0.01);
      }
      expect(names(svg)).toHaveLength(2);
    });

    it('cada equipo usa su escudo o, si no tiene, su nombre', () => {
      const { svg } = inLayout(max, { B: { logo: null } });
      const [a, b] = groups(svg, max);
      expect(a!.center).toBeCloseTo(logos(svg)[0]!.center, 2);
      expect(b!.center).toBeCloseTo(names(svg)[1]!.center, 2);
    });

    it('sin escudo ni nombre, van en el centro de la celda', () => {
      const none = { A: false, B: false };
      const { svg } = inLayout(max, { visible: { logo: none, name: none } });
      // Las celdas: sin el fondo, las marcas ni el saque.
      const cells = rects(svg)
        .slice(1)
        .filter(({ square, width, height }) => !square && width !== height);
      for (const group of groups(svg, max)) {
        expect(
          cells.some(({ x, width }) => Math.abs(x + width / 2 - group.center) < 0.01),
        ).toBe(true);
      }
    });
  });
});

describe.each(['top', 'middle', 'bottom'] as const)('letrero con anclaje %s', (vertical) => {
  const position = { anchor: `${vertical}-left` as Anchor, offsetX: 2, offsetY: 4 };
  const at = (options: Options = {}) => draw({ ...options, design: { position, ...options.design } });
  const without = at({ visible: { timeoutNotice: false } });
  const band = 8 + Math.ceil(36 * 0.7 * 1.6);
  const top = vertical === 'top' ? 0 : band;

  it('reserva la franja aunque no se vea', () => {
    const { svg, width, height } = at();
    expect(width).toBe(without.width);
    expect(height).toBe(without.height + band * (vertical === 'middle' ? 2 : 1));
    expect(rects(svg)[0]).toMatchObject({ x: 0, y: top, width, height: without.height });
    expect(texts(svg)).toHaveLength(6);
  });

  it('al verse no mueve ni ensancha el marcador', () => {
    const { svg, ...size } = at();
    const shown = at({ state: { timeoutNotice: 'A' } });
    expect(shown).toMatchObject(size);
    // Lo único que cambia es lo que se añade al final.
    expect(shown.svg.startsWith(svg.slice(0, -'</svg>'.length))).toBe(true);
    const notice = rects(shown.svg).at(-1)!;
    expect(notice).toMatchObject({ x: 0, width: size.width, height: band - 8 });
    expect(notice.y).toBe(vertical === 'bottom' ? 0 : top + without.height + 8);
    expect(notice.y + notice.height).toBeLessThanOrEqual(size.height);
  });

  it('nombra al equipo con el nombre del marcador', () => {
    const { svg } = at({ design: { nameStyle: 'abbreviation' }, state: { timeoutNotice: 'B' } });
    expect(texts(svg).at(-1)).toBe('TIEMPO MUERTO · BET');
  });

  it('oculto, no reserva nada', () => {
    const visible = { timeoutNotice: false };
    expect(at({ visible, state: { timeoutNotice: 'A' } })).toEqual(without);
  });

  it('la opacidad solo afecta al marcador', () => {
    const { svg } = at({ design: { opacity: 0.5 }, state: { timeoutNotice: 'A' } });
    expect(svg.slice(svg.indexOf('</g>'))).toContain('TIEMPO MUERTO');
  });

  it('un nombre largo cabe en el ancho del marcador', () => {
    const name = 'Nombre larguísimo '.repeat(8).trim();
    for (const layout of ['horizontal', 'compact'] as const) {
      const { svg, width } = at({ A: { name }, design: { layout }, state: { timeoutNotice: 'A' } });
      const box = contentBoxes(svg).at(-1)!;
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
    }
  });
});

describe('mayor máximo de tiempos muertos', () => {
  it('cuenta las reglas y los sets empezados', () => {
    expect(mostTimeouts(logOf([]))).toBe(2);
    expect(mostTimeouts(logOf([setStart({ maxTimeouts: 1 })]))).toBe(2);
    expect(mostTimeouts(logOf([setStart({ maxTimeouts: 4 })]))).toBe(4);
  });
});

it('escapa los textos y los atributos', () => {
  const { svg } = draw({
    A: { name: 'A & <script>\u0000  "B"' },
    design: { border: { width: 1, color: '"/><script>' } },
  });
  expect(texts(svg)).toContain('A &amp; &lt;script&gt; &quot;B&quot;');
  expect(svg).toContain('stroke="&quot;/&gt;&lt;script&gt;"');
  expect(svg).not.toContain('<script');
});

describe.each(['horizontal', 'compact'] as const)('sets anteriores en el %s', (layout) => {
  const ALL = [
    { score: s(25, 21), winner: 'A' },
    { score: s(22, 25), winner: 'B' },
    { score: s(31, 29), winner: 'A' },
    { score: s(18, 25), winner: 'B' },
  ] as const;
  const none = { A: false, B: false };
  const colors = { primary: '#aa0001', secondary: '#aa0002', text: '#aa0003' };
  /** Con `count` sets a la vista de los `resultSlots` que llegará a haber. */
  const withSets = (count: number, resultSlots = count, options: Options = {}) =>
    draw({
      resultSlots,
      ...options,
      state: { resultsBefore: ALL.slice(0, count), ...options.state },
      visible: { previousSets: true, ...options.visible },
      design: { layout, ...options.design },
    });
  /** Las cifras de los resultados, por posición, y si van atenuadas. */
  const results = (svg: string) =>
    [...svg.matchAll(/<text ([^>]*)>(\d+)</g)].flatMap(([, rest = '', text = '']) => {
      const get = (key: string) => Number(new RegExp(`(?:^| )${key}="([^"]*)"`).exec(rest)?.[1]);
      if (get('font-size') > 29) return [];
      return [{ text, x: get('x'), y: get('y'), size: get('font-size'), dim: rest.includes('opacity="0.55"') }];
    });

  it('desactivados, el dibujo es el mismo haya los que haya', () => {
    const off = { previousSets: false };
    expect(withSets(3, 4, { visible: off })).toEqual(draw({ design: { layout } }));
    expect(withSets(0)).toEqual(draw({ design: { layout } }));
  });

  it.each([1, 2, 3, 4])('con %d, salen en orden con el ganador resaltado', (count) => {
    const { svg, width, height } = withSets(count, count, { A: { colors }, B: { colors } });
    const shown = results(svg);
    const sets = ALL.slice(0, count);
    const a = sets.map(({ score, winner }) => ({ text: String(score.A), dim: winner !== 'A' }));
    const b = sets.map(({ score, winner }) => ({ text: String(score.B), dim: winner !== 'B' }));
    const expected = layout === 'compact' ? [...a, ...b] : a.flatMap((item, i) => [item, b[i]!]);
    expect(shown.map(({ text, dim }) => ({ text, dim }))).toEqual(expected);

    // Cada ganador, en su recuadro, y dentro del marcador.
    const boxes = rects(svg);
    for (const { x, y, size, dim } of shown) {
      const boxed = boxes.some(
        (box) => Math.abs(box.x + box.width / 2 - x) < 0.01 && box.height < 48 && box.y < y && y < box.y + box.height,
      );
      expect(boxed).toBe(!dim);
      expect(x - size).toBeGreaterThanOrEqual(0);
      expect(x + size).toBeLessThanOrEqual(width);
      expect(y).toBeLessThanOrEqual(height);
    }
    if (layout === 'compact') {
      for (let i = 0; i < count; i++) expect(shown[i]!.x).toBe(shown[count + i]!.x);
    }
  });

  it('el horizontal no se ensancha y el apilado no crece en alto', () => {
    const [without, four] = [withSets(0), withSets(4)];
    const fixed = layout === 'horizontal' ? 'width' : 'height';
    const grows = layout === 'horizontal' ? 'height' : 'width';
    expect(four.board[fixed]).toBe(without.board[fixed]);
    expect(four.board[grows]).toBeGreaterThan(without.board[grows]);
  });

  it('las cifras no cambian de tamaño al añadirse sets', () => {
    for (const visible of [{}, { name: none, logo: none, serve: false }]) {
      const sizes = [1, 2, 3, 4].flatMap((count) =>
        results(withSets(count, 4, { visible }).svg).map(({ size }) => size),
      );
      expect(new Set(sizes).size).toBe(1);
    }
  });

  it('sin los colores de equipo usa los generales', () => {
    const { svg } = withSets(1, 1, { A: { colors }, design: { useTeamColors: false } });
    expect(svg).not.toContain('#aa000');
    expect(results(svg).map(({ dim }) => dim)).toEqual([false, true]);
  });

  it.each([
    ['sin sets ganados', { setsWon: false }],
    ['sin puntos', { score: false }],
    ['sin nombres ni escudos', { name: none, logo: none }],
    ['solos', { name: none, logo: none, score: false, setsWon: false, serve: false, timeouts: false }],
  ])('%s, se siguen viendo sin solaparse', (_, visible) => {
    for (const radius of [0, 8, 100]) {
      const { svg, board } = withSets(4, 4, { visible, design: { radius, gap: 0 } });
      expect(results(svg)).toHaveLength(8);
      const boxes = contentBoxes(svg);
      for (const [index, a] of boxes.entries()) {
        expect(a.left).toBeGreaterThanOrEqual(board.left);
        expect(a.right).toBeLessThanOrEqual(board.left + board.width);
        expect(a.bottom).toBeLessThanOrEqual(board.top + board.height);
        for (const b of boxes.slice(index + 1)) {
          expect(
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          ).toBe(true);
        }
      }
    }
  });

  it('solos y sin ninguno todavía, la imagen está vacía pero mide igual', () => {
    const visible = { name: none, logo: none, score: false, setsWon: false, serve: false, timeouts: false };
    const { width, height } = withSets(2, 2, { visible });
    const drawing = withSets(0, 2, { visible, state: { timeoutNotice: 'A' } });
    expect(drawing).toMatchObject({ width, height });
    expect(count(drawing.svg, 'rect')).toBe(0);
  });

  describe.each(['top', 'middle', 'bottom'] as const)('anclaje %s', (vertical) => {
    it.each(
      (['left', 'center', 'right'] as const).flatMap((horizontal) => [
        [horizontal, true] as const,
        [horizontal, false] as const,
      ]),
    )('%s, letrero %s: conserva sus bordes y crece hacia dentro', (horizontal, timeoutNotice) => {
      const options = {
        visible: { timeoutNotice },
        state: { timeoutNotice: 'A' as const },
        design: {
          layout,
          position: { anchor: `${vertical}-${horizontal}` as Anchor, offsetX: 2, offsetY: 4 },
        },
      };
      const last = withSets(4, 4, options);
      let previous = 0;
      for (const count of [0, 1, 2, 3, 4]) {
        const { svg, width, height, board } = withSets(count, 4, options);
        expect([width, height]).toEqual([last.width, last.height]);
        expect(rects(svg)[0]).toMatchObject({ x: board.left, y: board.top, width: board.width, height: board.height });
        expect(board.width * board.height).toBeGreaterThanOrEqual(previous);
        previous = board.width * board.height;

        const edges = (box: typeof board) => ({
          left: box.left,
          right: box.left + box.width,
          center: box.left + box.width / 2,
          top: box.top,
          bottom: box.top + box.height,
          middle: box.top + box.height / 2,
        });
        expect(edges(board)[horizontal]).toBe(edges(last.board)[horizontal]);
        expect(edges(board)[vertical]).toBe(edges(last.board)[vertical]);

        if (!timeoutNotice) continue;
        const notice = rects(svg).at(-1)!;
        expect(notice).toMatchObject({ x: board.left, width: board.width });
        const distance =
          vertical === 'bottom'
            ? board.top - (notice.y + notice.height)
            : notice.y - (board.top + board.height);
        expect(distance).toBe(8);
        expect(notice.y).toBeGreaterThanOrEqual(0);
        expect(notice.y + notice.height).toBeLessThanOrEqual(height);
      }
    });
  });
});

it('reserva sitio para todos los sets que llegan a verse', () => {
  const previousSets = { kind: 'results', results: [s(25, 21)] } as const;
  const events = [
    setStart({ setNumber: 2, targetPoints: 1, minLead: 1 }),
    ...points('A'),
    setStart({ setNumber: 3 }),
  ];
  expect(scoreboardSlots(logOf(events, { setNumber: 2, previousSets }))).toEqual({
    marks: 2,
    results: 2,
    matchEnd: false,
  });
});

describe('estado que se muestra', () => {
  it('antes del primer set es el inicial', () => {
    const log = logOf([], {
      score: s(3, 4),
      serving: 'B',
      timeouts: s(1, 0),
      previousSets: { kind: 'won', won: s(1, 0) },
    });
    expect(scoreboardState(log, currentState(log))).toEqual({
      score: s(3, 4),
      setsWon: s(1, 0),
      serving: 'B',
      timeouts: s(1, 0),
      maxTimeouts: 2,
      timeoutNotice: null,
      resultsBefore: [],
      matchEnd: null,
    });
  });

  it('después es el del set', () => {
    const log = logOf([setStart({ maxTimeouts: 3 }), timeout('B'), ...points('ABB')], {
      score: s(9, 9),
      timeouts: s(2, 2),
    });
    expect(scoreboardState(log, currentState(log), 'B')).toEqual({
      score: s(1, 2),
      setsWon: s(0, 0),
      serving: 'B',
      timeouts: s(0, 1),
      maxTimeouts: 3,
      timeoutNotice: 'B',
      resultsBefore: [],
      matchEnd: null,
    });
  });
});

describe('fin del partido', () => {
  /** Un set a un punto que gana ese equipo. */
  const set = (setNumber: number, winner: string) => [
    setStart({ setNumber, targetPoints: 1, minLead: 1 }),
    ...points(winner),
  ];
  const sets = (winners: string) => [...winners].flatMap((winner, i) => set(i + 1, winner));
  const endOf = (
    events: MatchEvent[],
    { bestOf = 5, ...initial }: Partial<InitialState> & { bestOf?: 3 | 5 } = {},
  ) => {
    const base = logOf(events, initial);
    const log = { ...base, rules: { ...base.rules, bestOf } };
    return [scoreboardState(log, currentState(log)).matchEnd, scoreboardSlots(log).matchEnd];
  };
  const won = (A: number, B: number) => ({ kind: 'won', won: s(A, B) }) as const;

  it.each<[string, 3 | 5, 'A' | 'B' | null]>([
    ['A', 3, null],
    ['AB', 3, null],
    ['AA', 3, 'A'],
    ['ABB', 3, 'B'],
    ['AA', 5, null],
    ['ABAB', 5, null],
    ['ABAA', 5, 'A'],
    ['ABABB', 5, 'B'],
  ])('sets %s al mejor de %d: %s', (winners, bestOf, winner) => {
    expect(endOf(sets(winners), { bestOf })).toEqual([winner, winner !== null]);
  });

  it('no espera al final del set ni cambia con él', () => {
    expect(endOf([...sets('AAA'), setEnd()])).toEqual(['A', true]);
  });

  it('en un proyecto que empieza en el último set', () => {
    const results = { kind: 'results', results: [s(25, 20), s(20, 25), s(25, 20)] } as const;
    for (const previousSets of [won(2, 1), results]) {
      expect(endOf(set(4, 'A'), { setNumber: 4, previousSets })).toEqual(['A', true]);
      expect(endOf(set(4, 'B'), { setNumber: 4, previousSets })).toEqual([null, false]);
    }
    expect(endOf(set(4, 'A'), { setNumber: 4 })).toEqual([null, false]);
  });

  it('no basta con los sets anteriores indicados', () => {
    expect(endOf([], { previousSets: won(3, 0) })).toEqual([null, false]);
    expect(endOf(set(4, 'A'), { previousSets: won(3, 0) })).toEqual([null, false]);
  });

  it('una corrección lo quita, pero se le sigue dejando sitio; deshacer, no', () => {
    expect(endOf([...sets('AAA'), correction(0, 0)])).toEqual([null, true]);
    expect(endOf([...sets('AA'), setStart({ setNumber: 3 }), correction(25, 3)])).toEqual(['A', true]);
    expect(endOf(sets('AAA').slice(0, -1))).toEqual([null, false]);
  });

  it('un set de más no empieza y no lo quita', () => {
    expect(endOf([...sets('AAA'), setStart({ setNumber: 4 }), ...points('B')])).toEqual(['A', true]);
  });

  const none = { A: false, B: false };
  const nothing = { name: none, logo: none, score: false, setsWon: false, serve: false, timeouts: false, timeoutNotice: false };
  const RESULTS = [
    { score: s(25, 21), winner: 'A' },
    { score: s(22, 25), winner: 'B' },
    { score: s(25, 20), winner: 'A' },
  ] as const;

  describe.each(['horizontal', 'compact'] as const)('en el %s', (layout) => {
    const at = (matchEnd: 'A' | 'B' | null, options: Options = {}) =>
      draw({
        ends: true,
        resultSlots: 3,
        ...options,
        state: { setsWon: s(3, 1), resultsBefore: RESULTS, matchEnd, ...options.state },
        design: { layout, ...options.design },
      });
    /** Cada texto con su tamaño. */
    const sized = (svg: string) =>
      [...svg.matchAll(/<text [^>]*font-size="([^"]*)"[^>]*>([^<]*)</g)].map(([, size, text]) => `${text}@${size}`);

    it.each([true, false])(
      'con los sets visibles (%s) salen los sets, los resultados de todos los sets y el letrero',
      (setsWon) => {
        const { svg } = at('A', { visible: { setsWon } });
        expect(texts(svg)).toEqual(
          layout === 'horizontal'
            ? ['Alfa', '3', '-', '1', 'Beta', '25', '-', '21', '22', '-', '25', '25', '-', '20', '21', '-', '19', 'FIN DEL PARTIDO']
            : ['Alfa', '3', '25', '22', '25', '21', 'Beta', '1', '21', '25', '20', '19', 'FIN DEL PARTIDO'],
        );
      },
    );

    it('con la opción de sets anteriores activada o no, se ve lo mismo', () => {
      // La imagen puede medir distinto, porque mientras se juega la opción cambia lo que se ve.
      const board = (svg: string) => /<g .*<\/g>/.exec(svg)![0];
      expect(board(at('A', { visible: { previousSets: true } }).svg)).toBe(
        board(at('A', { visible: { previousSets: false } }).svg),
      );
    });

    it.each([
      ['con todo lo demás', {}],
      ['sin puntos', { score: false }],
      ['sin celda de equipo', { name: none, logo: none, serve: false }],
      ['solo marcas', { ...nothing, timeouts: true }],
    ])('sets ocultos, %s: los demás elementos conservan su tamaño', (_, visible) => {
      const options = { visible: { setsWon: false, ...visible } };
      const [normal, end] = [at(null, options), at('B', options)];
      const added = sized(end.svg);
      // La puntuación en grande deja su sitio al último resultado, que va con las cifras de los demás.
      const big = new RegExp(`^(21|19)@${createDesign('x').sizes.score}$`);
      for (const item of sized(normal.svg).filter((item) => !big.test(item))) {
        expect(added).toContain(item);
        added.splice(added.indexOf(item), 1);
      }
      const results = ['25', '21', '22', '25', '25', '20', '21', '19'];
      // Los de cada resultado y el que separa los sets ganados.
      const dashes = layout === 'horizontal' ? ['-', '-', '-', '-', '-'] : [];
      expect(added.map((item) => item.split('@')[0]).sort()).toEqual(
        ['3', '1', ...results, ...dashes, 'FIN DEL PARTIDO'].sort(),
      );
      // Las marcas y el saque ya no se dibujan, pero no se mueve nada.
      expect(marks(normal.svg).length).toBeGreaterThan(0);
      expect(marks(end.svg)).toHaveLength(0);
      expect([end.width, end.height]).toEqual([normal.width, normal.height]);

      const boxes = contentBoxes(end.svg);
      for (const [index, a] of boxes.entries()) {
        expect(a.left).toBeGreaterThanOrEqual(0);
        expect(a.right).toBeLessThanOrEqual(end.width);
        for (const b of boxes.slice(index + 1)) {
          expect(
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          ).toBe(true);
        }
      }
    });

    it('con todo oculto, solo los sets y el letrero', () => {
      const normal = at(null, { visible: nothing });
      const end = at('A', { visible: nothing });
      expect(texts(normal.svg)).toEqual([]);
      expect(texts(end.svg)).toEqual(
        layout === 'horizontal'
          ? ['3', '-', '1', '25', '-', '21', '22', '-', '25', '25', '-', '20', '21', '-', '19', 'FIN DEL PARTIDO']
          : ['3', '25', '22', '25', '21', '1', '21', '25', '20', '19', 'FIN DEL PARTIDO'],
      );
      expect([end.width, end.height]).toEqual([normal.width, normal.height]);
    });

    it('el letrero lleva los colores del ganador o, si no se usan, los generales', () => {
      const color = (n: number) => ({ primary: `#aa000${n}`, secondary: '#bb0000', text: `#cc000${n}` });
      const last = (matchEnd: 'A' | 'B', useTeamColors: boolean) => {
        const options = { A: { colors: color(1) }, B: { colors: color(2) }, design: { useTeamColors } };
        const { svg } = at(matchEnd, options);
        return [...svg.matchAll(/fill="([^"]*)"/g)].slice(-2).map((match) => match[1]);
      };
      expect(last('A', true)).toEqual(['#aa0001', '#cc0001']);
      expect(last('B', true)).toEqual(['#aa0002', '#cc0002']);
      const { primary, text } = createDesign('x').colors;
      expect(last('B', false)).toEqual([primary, text]);
    });

    it('sale aunque el de tiempo muerto esté oculto, y en su lugar si está en curso', () => {
      for (const timeoutNotice of [true, false]) {
        const { svg } = at('B', { visible: { timeoutNotice }, state: { timeoutNotice: 'A' } });
        expect(texts(svg).at(-1)).toBe('FIN DEL PARTIDO');
        expect(svg).not.toContain('TIEMPO MUERTO');
      }
      const hidden = at(null, { visible: { timeoutNotice: false }, state: { timeoutNotice: 'A' } });
      expect(hidden.svg).not.toContain('TIEMPO MUERTO');
    });

    it.each(
      (['top', 'middle', 'bottom'] as const).flatMap((vertical) =>
        (['left', 'center', 'right'] as const).map((horizontal) => [vertical, horizontal] as const),
      ),
    )('anclaje %s-%s: crece hacia dentro, sin salirse ni cambiar la imagen', (vertical, horizontal) => {
      // Sin puntos, los sets ganados también hacen más alta la fila.
      for (const score of [true, false]) {
        const options: Options = {
          visible: { setsWon: false, timeoutNotice: false, score, logo: none, timeouts: false },
          design: {
            layout,
            sizes: { score: 100, name: 20, logo: 8 },
            position: { anchor: `${vertical}-${horizontal}` as Anchor, offsetX: 2, offsetY: 4 },
          },
        };
        const [normal, end] = [at(null, options), at('A', options)];
        expect([end.width, end.height]).toEqual([normal.width, normal.height]);
        // En el horizontal, los resultados caben bajo la fila y puede que no la ensanchen.
        if (layout === 'compact') expect(end.board.width).toBeGreaterThan(normal.board.width);
        else expect(end.board.width).toBeGreaterThanOrEqual(normal.board.width);
        const edges = ({ board }: typeof end) => ({
          left: board.left,
          right: board.left + board.width,
          center: board.left + board.width / 2,
          top: board.top,
          bottom: board.top + board.height,
          middle: board.top + board.height / 2,
        });
        expect(edges(end)[horizontal]).toBe(edges(normal)[horizontal]);
        expect(edges(end)[vertical]).toBe(edges(normal)[vertical]);
        const notice = rects(end.svg).at(-1)!;
        expect(notice).toMatchObject({ x: end.board.left, width: end.board.width });
        expect(notice.y).toBeGreaterThanOrEqual(0);
        expect(notice.y + notice.height).toBeLessThanOrEqual(end.height);
        expect(notice.y < end.board.top).toBe(vertical === 'bottom');
      }
    });
  });
});

describe.each(['horizontal', 'compact'] as const)('último set como los demás en el %s', (layout) => {
  const none = { A: false, B: false };
  const ALL = [
    { score: s(25, 21), winner: 'A' },
    { score: s(22, 25), winner: 'B' },
    { score: s(25, 19), winner: 'A' },
    { score: s(20, 25), winner: 'B' },
  ] as const;
  /** Con `before` sets anteriores; en el último, 25-18 o 18-25. */
  const at = (matchEnd: 'A' | 'B' | null, before = 3, options: Options = {}) =>
    draw({
      ends: true,
      resultSlots: before,
      ...options,
      state: {
        score: matchEnd === 'B' ? s(18, 25) : s(25, 18),
        setsWon: s(3, 1),
        resultsBefore: ALL.slice(0, before),
        matchEnd,
        ...options.state,
      },
      visible: { previousSets: true, ...options.visible },
      design: { layout, ...options.design },
    });
  const words = (svg: string) =>
    [...svg.matchAll(/<text ([^>]*)>([^<]*)</g)].map(([, rest = '', text = '']) => {
      const get = (key: string) => Number(new RegExp(`(?:^| )${key}="([^"]*)"`).exec(rest)?.[1]);
      return { text, x: get('x'), y: get('y'), size: get('font-size'), dim: rest.includes(' opacity=') };
    });
  type Drawing = ReturnType<typeof draw>;
  const edges = ({ board }: Drawing) => ({
    left: board.left,
    right: board.left + board.width,
    center: board.left + board.width / 2,
    top: board.top,
    bottom: board.top + board.height,
    middle: board.top + board.height / 2,
  });
  /** Nada se solapa ni se sale del marcador, salvo el letrero. */
  const expectTidy = (drawing: Drawing) => {
    const boxes = contentBoxes(drawing.svg).slice(0, -1);
    const { left, right, top, bottom } = edges(drawing);
    for (const [index, a] of boxes.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(left);
      expect(a.right).toBeLessThanOrEqual(right);
      expect(a.top).toBeGreaterThanOrEqual(top);
      expect(a.bottom).toBeLessThanOrEqual(bottom);
      for (const b of boxes.slice(index + 1)) {
        expect(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        ).toBe(true);
      }
    }
  };

  it.each(['A', 'B'] as const)('gana %s: va tras los demás y sin puntos en grande', (winner) => {
    const { svg } = at(winner);
    const [a, b] = winner === 'A' ? ['25', '18'] : ['18', '25'];
    expect(texts(svg)).toEqual(
      layout === 'horizontal'
        ? ['Alfa', '3', '-', '1', 'Beta', '25', '-', '21', '22', '-', '25', '25', '-', '19', a, '-', b, 'FIN DEL PARTIDO']
        : ['Alfa', '3', '25', '22', '25', a, 'Beta', '1', '21', '25', '19', b, 'FIN DEL PARTIDO'],
    );
    const results = words(svg).filter(({ text }) => /^\d\d$/.test(text));
    expect(new Set(results.map(({ size }) => size)).size).toBe(1);
    // El ganador, en su recuadro; el perdedor, atenuado.
    const last = layout === 'horizontal' ? results.slice(-2) : [results[3]!, results[7]!];
    for (const { text, x, y, dim } of last) {
      expect(dim).toBe(text === '18');
      const boxed = rects(svg).some(
        (box) => Math.abs(box.x + box.width / 2 - x) < 0.01 && box.height < 48 && box.y < y && y < box.y + box.height,
      );
      expect(boxed).toBe(text === '25');
    }
    if (layout === 'compact') {
      const gaps = [1, 2, 3].map((i) => Math.round((results[i]!.x - results[i - 1]!.x) * 100));
      expect(new Set(gaps).size).toBe(1);
      for (let i = 0; i < 4; i++) expect(results[i]!.x).toBe(results[4 + i]!.x);
    }
    expectTidy(at(winner));
  });

  it('desactivado, al terminar se ven los resultados y no la puntuación en grande', () => {
    const { svg } = at('A', 3, { visible: { previousSets: false } });
    expect(words(svg).filter(({ size }) => size === 48)).toEqual([]);
    expect(texts(svg)).toEqual(texts(at('A', 3).svg));
  });

  it('desactivado, mientras se juega la puntuación sigue en grande y no hay resultados', () => {
    const { svg } = at(null, 3, { visible: { previousSets: false } });
    expect(words(svg).filter(({ size }) => size === 48)).toHaveLength(2);
    expect(words(svg).filter(({ dim }) => dim)).toEqual([]);
  });

  it('si no ha terminado el partido, también', () => {
    expect(words(at(null).svg).filter(({ size }) => size === 48)).toHaveLength(2);
  });

  it('con los puntos ocultos, se añade igualmente', () => {
    const visible = { score: false };
    const added = texts(at('A', 3, { visible }).svg).length - texts(at(null, 3, { visible }).svg).length;
    expect(added).toBe(layout === 'horizontal' ? 5 : 3);
    expect(texts(at('A', 3, { visible }).svg)).toContain('18');
  });

  it.each([{}, { setsWon: false }, { name: none, logo: none, serve: false, timeouts: false, setsWon: false, score: false }])(
    'sin resultados anteriores, sale solo (%j)',
    (visible) => {
      const drawing = at('A', 0, { visible });
      const small = words(drawing.svg).filter(({ text }) => ['25', '18'].includes(text));
      expect(small).toHaveLength(2);
      for (const { size } of small) expect(size).toBeLessThan(36);
      expect(drawing).toMatchObject({ width: at(null, 0, { visible }).width, height: at(null, 0, { visible }).height });
      expectTidy(drawing);
    },
  );

  it('con la opción desactivada y sin resultados anteriores, sale solo el del último set', () => {
    const visible = { previousSets: false };
    const drawing = at('A', 0, { visible });
    const small = words(drawing.svg).filter(({ text }) => ['25', '18'].includes(text));
    expect(small).toHaveLength(2);
    for (const { size } of small) expect(size).toBeLessThan(36);
    expect([drawing.width, drawing.height]).toEqual([at(null, 0, { visible }).width, at(null, 0, { visible }).height]);
    expectTidy(drawing);
  });

  const SIZES = [
    { score: 48, name: 36, logo: 48 },
    { score: 200, name: 8, logo: 8 },
    { score: 12, name: 150, logo: 8 },
    { score: 100, name: 20, logo: 250 },
  ];
  it.each<[string, Partial<ScoreboardDesign['visible']>]>([
    ['todo', {}],
    ['sin sets ganados', { setsWon: false }],
    ['sin marcas', { timeouts: false }],
    ['sin escudos', { logo: none }],
    ['sin nombres', { name: none, setsWon: false }],
    ['sin equipos', { name: none, logo: none, serve: false }],
    ['sin equipos ni sets', { name: none, logo: none, serve: false, setsWon: false }],
  ])('%s: lo demás conserva tamaño y altura', (_, visible) => {
    for (const sizes of SIZES) {
      for (const [before, radius] of [[2, 0], [3, 8], [4, 100]] as const) {
        const options = { visible, design: { sizes, radius } };
        const [normal, end] = [at(null, before, options), at('A', before, options)];
        expect([end.width, end.height]).toEqual([normal.width, normal.height]);
        expect(end.board.height).toBe(normal.board.height);
        expect(end.board.top).toBe(normal.board.top);
        // Lo que había, salvo los puntos, sigue a la misma altura y con el mismo tamaño.
        const rows = (svg: string) => words(svg).map(({ text, y, size }) => `${text} ${y} ${size}`);
        const left = rows(end.svg);
        for (const item of words(normal.svg)) {
          if (item.size === sizes.score && /^\d\d$/.test(item.text)) continue;
          expect(left).toContain(`${item.text} ${item.y} ${item.size}`);
        }
        const images = (svg: string) =>
          [...svg.matchAll(/<image [^>]*? (y="[^"]*" width="[^"]*")/g)].map((match) => match[1]);
        expect(images(end.svg)).toEqual(images(normal.svg));
        // Los resultados, todos iguales.
        const result = words(normal.svg).filter(({ dim }) => dim)[0]!.size;
        // Sin el «-» entre los sets ganados, que va con las cifras de estos.
        const dimmed = words(end.svg).filter(
          ({ dim, text, size }) => dim && !(text === '-' && size === sizes.score * 0.75),
        );
        expect(new Set(dimmed.map(({ size }) => size))).toEqual(new Set([result]));
        // Terminado el partido, las marcas ya no se dibujan.
        expect(marks(end.svg)).toHaveLength(0);
        expectTidy(end);
      }
    }
  });

  it('cinco sets caben, con el tamaño de los cuatro anteriores', () => {
    const size = (drawing: Drawing) => words(drawing.svg).find(({ dim, text }) => dim && /^\d\d$/.test(text))!.size;
    const abbreviated = { design: { nameStyle: 'abbreviation' as const } };
    expect(size(at('A', 4, abbreviated))).toBe(size(at(null, 4, abbreviated)));
    expect(size(at(null, 1, { ...abbreviated, resultSlots: 4 }))).toBe(size(at('A', 4, abbreviated)));
    expectTidy(at('A', 4, abbreviated));
  });

  it('si los resultados ocupan más que la fila, lo que sobra queda entre los equipos', () => {
    const visible = { name: none, logo: none, serve: false, timeouts: false };
    const drawing = at('A', 4, { visible });
    const sets = words(drawing.svg).filter(({ text }) => text === '3' || text === '1');
    if (layout === 'compact') return expect(sets[0]!.x).toBe(sets[1]!.x);
    const { left, right } = edges(drawing);
    expect(sets[0]!.x - left).toBeCloseTo(right - sets[1]!.x, 0);
    expect(sets[0]!.x - left).toBeLessThan(50);
  });

  it('las marcas que iban bajo los puntos ya no se ven y no mueven el marcador', () => {
    for (const setsWon of [true, false]) {
      const options = { visible: { name: none, logo: none, serve: false, setsWon } };
      const [normal, end] = [at(null, 3, options), at('A', 3, options)];
      expect(marks(normal.svg)).toHaveLength(4);
      expect(marks(end.svg)).toHaveLength(0);
      expect([end.width, end.height]).toEqual([normal.width, normal.height]);
      expect(end.board.height).toBe(normal.board.height);
      expect(end.board.top).toBe(normal.board.top);
    }
  });

  it('el saque ya no se ve y los equipos no se mueven', () => {
    // Los de saque son los únicos círculos: rectángulos con radio igual a la mitad de su lado.
    const serves = (svg: string) => [...svg.matchAll(/<rect [^>]*>/g)].filter(([tag]) => {
      const get = (key: string) => Number(new RegExp(` ${key}="([^"]*)"`).exec(tag)?.[1]);
      return get('width') === get('height') && get('rx') === get('width') / 2 && get('width') < 30;
    });
    const [normal, end] = [at(null, 3), at('A', 3)];
    expect(serves(normal.svg)).toHaveLength(1);
    expect(serves(end.svg)).toHaveLength(0);
    // En el horizontal, el otro equipo se acerca porque la puntuación en grande deja su sitio.
    const names = (svg: string) => words(svg).filter(({ text }) => text === 'Alfa');
    expect(names(end.svg)).toEqual(names(normal.svg));
  });

  it.each(
    (['top', 'middle', 'bottom'] as const).flatMap((vertical) =>
      (['left', 'center', 'right'] as const).map((horizontal) => [vertical, horizontal] as const),
    ),
  )('anclaje %s-%s: conserva sus bordes y la imagen mide igual', (vertical, horizontal) => {
    const position = { anchor: `${vertical}-${horizontal}` as Anchor, offsetX: 2, offsetY: 4 };
    for (const visible of [{}, { setsWon: false }, { name: none, logo: none, serve: false }]) {
      const options = { visible, design: { position }, resultSlots: 4 };
      const last = at('A', 4, options);
      for (const drawing of [0, 1, 4].flatMap((n) => [at(null, n, options), at('B', n, options)])) {
        expect([drawing.width, drawing.height]).toEqual([last.width, last.height]);
        expect(edges(drawing)[horizontal]).toBeCloseTo(edges(last)[horizontal], 6);
        expect(edges(drawing)[vertical]).toBeCloseTo(edges(last)[vertical], 6);
        expect(edges(drawing).left).toBeGreaterThanOrEqual(0);
        expect(edges(drawing).right).toBeLessThanOrEqual(drawing.width);
      }
    }
  });

  it('con los eventos: al ganar, tras el final del set, al corregir y al deshacer', () => {
    const set = (setNumber: number) => [setStart({ setNumber, targetPoints: 2, minLead: 1 }), ...points('BAA')];
    const events = [...set(1), ...set(2), ...set(3)];
    const bigScore = (log: MatchEvent[]) => {
      const project = logOf(log);
      const design = { ...createDesign('x'), layout };
      const { svg } = drawScoreboard(
        { ...design, visible: { ...design.visible, previousSets: true } },
        teams,
        scoreboardState(project, currentState(project)),
        measure,
        scoreboardSlots(project),
      );
      return [words(svg).some(({ size }) => size === 48), svg.includes('FIN DEL PARTIDO')];
    };
    const playing = [true, false];
    const ended = [false, true];
    expect(bigScore([...set(1), ...set(2)])).toEqual(playing);
    expect(bigScore(events)).toEqual(ended);
    expect(bigScore([...events, setEnd()])).toEqual(ended);
    expect(bigScore([...events, correction(1, 1)])).toEqual(playing);
    expect(bigScore(events.slice(0, -1))).toEqual(playing);
  });
});

describe('fin de un amistoso', () => {
  const cut = (setNumber: number, A: number, B: number) => [setStart({ setNumber, score: s(A, B) }), setEnd()];
  const endOf = (events: MatchEvent[]) => {
    const log = friendlyLogOf(events);
    return [scoreboardState(log, currentState(log)).matchEnd, scoreboardSlots(log).matchEnd];
  };

  it('desde el fin del partido, no desde el último punto', () => {
    expect(endOf([...cut(1, 25, 10), ...cut(2, 25, 10)])).toEqual([null, false]);
    expect(endOf([...cut(1, 25, 10), ...cut(2, 18, 15), matchEnd()])).toEqual(['A', true]);
  });

  it('con empate, el letrero lleva los colores generales del diseño', () => {
    expect(endOf([...cut(1, 25, 10), ...cut(2, 15, 18), matchEnd()])).toEqual(['draw', true]);
    const general = { primary: '#123456', secondary: '#654321', background: '#000000', text: '#fedcba' };
    const { svg } = draw({ ends: true, design: { colors: general }, state: { matchEnd: 'draw', setsWon: s(1, 1) } });
    expect(svg).toContain('FIN DEL PARTIDO');
    const notice = svg.slice(svg.lastIndexOf('<rect'));
    expect(notice).toContain('fill="#123456"');
    expect(notice).toContain('fill="#fedcba"');
    // Con ganador, los suyos.
    const won = draw({ ends: true, design: { colors: general }, state: { matchEnd: 'B' } }).svg;
    expect(won.slice(won.lastIndexOf('<rect'))).toContain(`fill="${teams.B.colors.primary}"`);
  });

  it('un set empatado se ve sin recuadro de ganador y con los dos números atenuados', () => {
    const tied = [{ score: s(20, 20), winner: null }];
    const visible = { previousSets: true };
    const withTie = draw({ resultSlots: 1, visible, state: { resultsBefore: tied } }).svg;
    const withWinner = draw({ resultSlots: 1, visible, state: { resultsBefore: [{ score: s(20, 18), winner: 'A' }] } }).svg;
    expect(count(withTie, 'rect')).toBe(count(withWinner, 'rect') - 1);
    expect(withTie.match(/<text [^>]*opacity="0.55"[^>]*>20</g)).toHaveLength(2);
  });
});

describe('separador de los sets ganados al terminar', () => {
  const none = { A: false, B: false };
  const RESULTS = [
    { score: s(25, 21), winner: 'A' },
    { score: s(22, 25), winner: 'B' },
    { score: s(25, 19), winner: 'A' },
    { score: s(20, 25), winner: 'B' },
  ] as const;
  const at = (
    matchEnd: 'A' | 'B' | 'draw' | null,
    layout: 'horizontal' | 'compact' = 'horizontal',
    options: Options & { before?: number } = {},
  ) => {
    const before = options.before ?? 3;
    return draw({
      ends: true,
      resultSlots: before,
      ...options,
      state: {
        score: s(25, 18),
        setsWon: matchEnd === 'draw' ? s(1, 1) : s(3, 1),
        resultsBefore: RESULTS.slice(0, before),
        matchEnd,
        ...options.state,
      },
      visible: { previousSets: true, ...options.visible },
      design: { layout, ...options.design },
    });
  };
  const words = (svg: string) =>
    [...svg.matchAll(/<text ([^>]*)>([^<]*)</g)].map(([, rest = '', text = '']) => {
      const get = (key: string) => Number(new RegExp(`(?:^| )${key}="([^"]*)"`).exec(rest)?.[1]);
      return { text, x: get('x'), y: get('y'), size: get('font-size'), dim: rest.includes(' opacity=') };
    });
  /** El «-» entre los sets ganados: el único atenuado del tamaño de estos. */
  const separators = (svg: string, size = createDesign('x').sizes.score * 0.75) =>
    words(svg).filter(({ text, dim, size: own }) => text === '-' && dim && own === size);
  /** Las dos cifras de los sets ganados y el recuadro de cada una. */
  const sets = (svg: string, left: string, right: string) => {
    const [a, b] = [words(svg).find(({ text }) => text === left)!, words(svg).filter(({ text }) => text === right).at(-1)!];
    const box = ({ x, y }: { x: number; y: number }) =>
      rects(svg).find((rect) => Math.abs(rect.x + rect.width / 2 - x) < 0.01 && rect.y < y && y < rect.y + rect.height)!;
    return { a, b, boxA: box(a), boxB: box(b) };
  };
  /** Mismo centro que el hueco entre los dos recuadros y sin tocarlos. */
  const expectCentered = (svg: string, left = '3', right = '1') => {
    const [dash] = separators(svg);
    const { a, b, boxA, boxB } = sets(svg, left, right);
    const from = boxA.x + boxA.width;
    const to = boxB.x;
    expect(dash).toBeDefined();
    expect(dash!.x).toBeCloseTo((from + to) / 2, 6);
    expect(dash!.y).toBeCloseTo(a.y, 6);
    expect(a.y).toBe(b.y);
    const half = (0.5 * 1 * dash!.size) / 2;
    expect(dash!.x - half).toBeGreaterThanOrEqual(from);
    expect(dash!.x + half).toBeLessThanOrEqual(to);
  };

  it('horizontal, 3-1: un «-» centrado entre los dos sets ganados', () => {
    const { svg } = at('A');
    expect(texts(svg).slice(0, 5)).toEqual(['Alfa', '3', '-', '1', 'Beta']);
    expect(separators(svg)).toHaveLength(1);
    expectCentered(svg);
  });

  it('en el apilado y mientras se juega no hay «-»', () => {
    expect(separators(at('A', 'compact').svg)).toHaveLength(0);
    expect(texts(at('A', 'compact').svg)).not.toContain('-');
    for (const before of [0, 3]) {
      expect(separators(at(null, 'horizontal', { before }).svg)).toHaveLength(0);
      expect(texts(at(null, 'horizontal', { before: 0 }).svg)).not.toContain('-');
    }
  });

  it.each([0, 1, 3, 4])('con %i sets anteriores, centrado y sin solaparse', (before) => {
    const drawing = at('A', 'horizontal', { before });
    expectCentered(drawing.svg);
    const boxes = contentBoxes(drawing.svg).slice(0, -1);
    for (const [index, a] of boxes.entries()) {
      for (const b of boxes.slice(index + 1)) {
        expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
      }
    }
  });

  it('con sobrante, en el centro del hueco; sin él, deja el sitio mínimo', () => {
    // Sin nombres ni escudos y con cuatro resultados, la franja es mucho más ancha que la fila.
    const wide = at('A', 'horizontal', { before: 4, visible: { name: none, logo: none, serve: false } });
    const { boxA, boxB } = sets(wide.svg, '3', '1');
    const gap = createDesign('x').gap;
    expect(boxB.x - (boxA.x + boxA.width)).toBeGreaterThan(gap + 100);
    expectCentered(wide.svg);
    // Con todo, el hueco no basta para el guion y se amplía.
    const tight = at('A', 'horizontal', { before: 0 });
    const tightSets = sets(tight.svg, '3', '1');
    expect(tightSets.boxB.x - (tightSets.boxA.x + tightSets.boxA.width)).toBeGreaterThan(gap);
  });

  it('la imagen mide igual y lo que había no se mueve', () => {
    for (const before of [1, 2, 3]) {
      const [normal, end] = [at(null, 'horizontal', { before }), at('A', 'horizontal', { before })];
      expect([end.width, end.height]).toEqual([normal.width, normal.height]);
      expect(end.board.top).toBe(normal.board.top);
      expect(end.board.height).toBe(normal.board.height);
      expect(end.board.left).toBe(normal.board.left);
      // El equipo A y sus sets quedan en su sitio, junto al borde en el que está colocado el marcador.
      for (const text of ['Alfa', '3']) {
        expect(words(end.svg).find((word) => word.text === text)).toEqual(
          words(normal.svg).find((word) => word.text === text),
        );
      }
      const images = (svg: string) => [...svg.matchAll(/<image [^>]*?x="([^"]*)" y="([^"]*)"/g)].map((match) => match[2]);
      expect(images(end.svg)).toEqual(images(normal.svg));
    }
  });

  it('la imagen mide igual en todos los momentos aunque el guion necesite sitio', () => {
    const options = { visible: { name: none, logo: none, serve: false, timeouts: false, score: false }, design: { gap: 0 } };
    const [normal, end] = [at(null, 'horizontal', { ...options, before: 0 }), at('A', 'horizontal', { ...options, before: 0 })];
    expect([end.width, end.height]).toEqual([normal.width, normal.height]);
    expectCentered(end.svg);
  });

  it('amistoso empatado a sets: 1 - 1', () => {
    const { svg } = at('draw');
    expect(texts(svg).slice(0, 5)).toEqual(['Alfa', '1', '-', '1', 'Beta']);
    expectCentered(svg, '1', '1');
  });

  it('con nombres y escudos ocultos, entre los sets ganados', () => {
    const visible = { name: none, logo: none, serve: false, setsWon: false };
    for (const before of [0, 3]) {
      const { svg } = at('A', 'horizontal', { before, visible });
      expect(texts(svg).slice(0, 3)).toEqual(['3', '-', '1']);
      expectCentered(svg);
    }
  });

  it('cinco sets', () => {
    const options = { before: 4, design: { nameStyle: 'abbreviation' as const } };
    expectCentered(at('B', 'horizontal', options).svg);
    expect(separators(at('B', 'horizontal', options).svg)).toHaveLength(1);
  });

  it('si el partido deja de estar terminado, desaparece el guion y vuelve la puntuación', () => {
    const corrected = at(null, 'horizontal', { state: { score: s(24, 18), setsWon: s(2, 1) } });
    expect(separators(corrected.svg)).toHaveLength(0);
    expect(words(corrected.svg).filter(({ size }) => size === createDesign('x').sizes.score)).toHaveLength(2);
  });
});
