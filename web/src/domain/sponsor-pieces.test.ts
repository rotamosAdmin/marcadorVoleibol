import { describe, expect, it } from 'vitest';
import { materializeCover } from './cover';
import { createProject } from './create-project';
import { activeDesign } from './designs';
import type { MatchEvent, Project, SponsorPiece, SponsorPieceKind, TeamId } from './project';
import {
  appearanceAt,
  closingMs,
  createSponsorPiece,
  layeredPieces,
  MAX_PIECE_SIDE,
  MAX_SPONSOR_PIECES,
  pieceSizeProblems,
  pieceSponsors,
  sponsorAppearances,
  sponsorPiecesProblem,
  tickerLimitWarning,
  tickerOffset,
} from './sponsor-pieces';
import type { Sponsor } from './sponsor';
import { sampleSponsor } from './sponsor.testing';

const time = (text: string) => {
  const [minutes = 0, seconds = 0] = text.split(':').map(Number);
  return (minutes * 60 + seconds) * 1000;
};

const SPONSORS = ['a', 'b', 'c'].map((name) => sampleSponsor(name));
const IDS = SPONSORS.map(({ id }) => id);

const common = (id: string, videoTimeMs: number | null) => ({
  id,
  videoTimeMs,
  recordedAt: '2026-12-07T18:30:00.000Z',
});
const start = (setNumber: number, at: number | null, score = { A: 0, B: 0 }): MatchEvent => ({
  ...common(`start-${setNumber}`, at),
  type: 'set_start',
  payload: {
    setNumber,
    score,
    serving: 'A',
    timeouts: { A: 0, B: 0 },
    targetPoints: 25,
    minLead: 2,
    maxTimeouts: 2,
  },
});
const timeout = (at: number | null, team: TeamId = 'A'): MatchEvent => ({
  ...common(`timeout-${at}-${team}`, at),
  type: 'timeout',
  team,
  payload: {},
});
const point = (at: number | null, team: TeamId = 'A'): MatchEvent => ({
  ...common(`point-${at}`, at),
  type: 'point',
  team,
  payload: {},
});
const end = (at: number | null): MatchEvent => ({ ...common(`end-${at}`, at), type: 'set_end', payload: {} });

function projectWith(pieces: readonly SponsorPiece[], events: readonly MatchEvent[] = []): Project {
  return { ...createProject({ name: 'Final' }), events, sponsors: SPONSORS, sponsorPieces: pieces };
}

/** `[desde, hasta, patrocinadores]` de la única pieza. */
function shown(project: Project, duration = '30:00') {
  return sponsorAppearances(project, time(duration))[0]!.appearances.map(
    ({ fromMs, toMs, sponsorIds }) => [fromMs, toMs, sponsorIds.join('')] as const,
  );
}

describe('logo fijo', () => {
  const fixed = createSponsorPiece('fixed', ['c', 'a']);

  it('todo el vídeo, en el orden del proyecto', () => {
    expect(shown(projectWith([fixed]))).toEqual([[0, time('30:00'), 'ac']]);
  });

  it('solo en su intervalo', () => {
    const window = { kind: 'range', fromMs: time('10:00'), toMs: time('15:00') } as const;
    expect(shown(projectWith([{ ...fixed, window }]))).toEqual([[time('10:00'), time('15:00'), 'ac']]);
  });

  it('el intervalo se recorta al final de la grabación, y si empieza después no se ve', () => {
    const window = { kind: 'range', fromMs: time('10:00'), toMs: time('15:00') } as const;
    const project = projectWith([{ ...fixed, window }]);
    expect(shown(project, '12:00')).toEqual([[time('10:00'), time('12:00'), 'ac']]);
    expect(shown(project, '08:00')).toEqual([]);
  });
});

describe('carrusel', () => {
  const carousel = createSponsorPiece('carousel', IDS);

  it('por turnos, cada 10 segundos, y vuelve a empezar', () => {
    const [piece] = sponsorAppearances(projectWith([carousel]), time('30:00'));
    const at = (text: string) => appearanceAt(piece!, time(text))?.sponsorIds;
    expect([at('00:00'), at('00:10'), at('00:20'), at('00:30')]).toEqual([['a'], ['b'], ['c'], ['a']]);
    expect(appearanceAt(piece!, time('00:10') - 1)?.sponsorIds).toEqual(['a']);
    expect(appearanceAt(piece!, time('30:00'))).toBeNull();
  });

  it('los turnos empiezan con su intervalo', () => {
    const window = { kind: 'range', fromMs: 5000, toMs: 22_000 } as const;
    expect(shown(projectWith([{ ...carousel, window }]))).toEqual([
      [5000, 15_000, 'a'],
      [15_000, 22_000, 'b'],
    ]);
  });

  it('con uno solo no cambia', () => {
    expect(shown(projectWith([{ ...carousel, sponsorIds: ['b'] }]))).toEqual([[0, time('30:00'), 'b']]);
  });
});

describe('barra de desplazamiento', () => {
  const ticker = createSponsorPiece('ticker', IDS);

  it('siempre', () => {
    expect(shown(projectWith([ticker]))).toEqual([[0, time('30:00'), 'abc']]);
  });

  it('30 segundos cada 5 minutos', () => {
    const schedule = { kind: 'every', everyMs: time('5:00'), durationMs: 30_000 } as const;
    expect(shown(projectWith([{ ...ticker, schedule }]), '15:10')).toEqual([
      [time('5:00'), time('5:30'), 'abc'],
      [time('10:00'), time('10:30'), 'abc'],
      [time('15:00'), time('15:10'), 'abc'],
    ]);
  });

  it('avanza lo mismo respecto al vídeo a cualquier resolución', () => {
    const share = (width: number) => tickerOffset(ticker, 7000, width, width * 0.75) / width;
    expect(share(3840)).toBeCloseTo(share(1280), 10);
  });

  it('cruza el vídeo en 20, 12 u 8 segundos, y la tira da la vuelta', () => {
    const offset = (speed: 'slow' | 'medium' | 'fast', ms: number) =>
      tickerOffset({ speed }, ms, 1920, 5000);
    expect(offset('slow', 20_000)).toBeCloseTo(1920, 6);
    expect(offset('medium', 12_000)).toBeCloseTo(1920, 6);
    expect(offset('fast', 8000)).toBeCloseTo(1920, 6);
    expect(tickerOffset({ speed: 'fast' }, 8000, 1920, 1000)).toBeCloseTo(920, 6);
  });
});

describe('cortinilla', () => {
  it('uno distinto cada vez, por turnos', () => {
    const bumper = createSponsorPiece('bumper', ['a', 'b']);
    expect(shown(projectWith([bumper]), '16:00')).toEqual([
      [time('5:00'), time('5:10'), 'a'],
      [time('10:00'), time('10:10'), 'b'],
      [time('15:00'), time('15:10'), 'a'],
    ]);
  });
});

describe('pausas', () => {
  const breaks = createSponsorPiece('breaks', IDS);
  const onlyTimeouts = { ...breaks, betweenSets: false };
  const onlySets = { ...breaks, timeouts: false };
  const NEARLY = { A: 24, B: 10 };

  it('un tiempo muerto, desde su momento y 30 segundos', () => {
    const project = projectWith([breaks], [start(1, 0), timeout(time('12:30'))]);
    expect(shown(project)).toEqual([[time('12:30'), time('13:00'), 'abc']]);
  });

  it('al mover el evento se mueve el panel', () => {
    const project = projectWith([breaks], [start(1, 0), timeout(time('14:00'))]);
    expect(shown(project)).toEqual([[time('14:00'), time('14:30'), 'abc']]);
  });

  it('un tiempo muerto sin tiempo no muestra panel, ni uno que no tiene efecto', () => {
    const events = [start(1, 0), timeout(null), timeout(60_000), timeout(120_000)];
    expect(shown(projectWith([breaks], events))).toEqual([[60_000, 90_000, 'abc']]);
  });

  it('un descanso, del final de un set al inicio del siguiente', () => {
    const events = [start(1, 0, NEARLY), point(time('23:50')), end(time('24:00')), start(2, time('27:00'))];
    expect(shown(projectWith([breaks], events))).toEqual([[time('24:00'), time('27:00'), 'abc']]);
  });

  it('sin final de set anotado, desde el punto que lo decide', () => {
    const events = [start(1, 0, NEARLY), point(time('23:50')), start(2, time('27:00'))];
    expect(shown(projectWith([breaks], events))).toEqual([[time('23:50'), time('27:00'), 'abc']]);
  });

  it('un descanso al que le falta un tiempo no muestra panel', () => {
    const noEnd = [start(1, 0, NEARLY), point(60_000), end(null), start(2, 120_000)];
    expect(shown(projectWith([breaks], noEnd))).toEqual([]);
    const noStart = [start(1, 0, NEARLY), point(60_000), end(70_000), start(2, null)];
    expect(shown(projectWith([breaks], noStart))).toEqual([]);
  });

  it('un set sin ganar no es un descanso, ni lo que sigue al último', () => {
    expect(shown(projectWith([breaks], [start(1, 0), point(60_000), start(2, 120_000)]))).toEqual([]);
    expect(shown(projectWith([breaks], [start(1, 0, NEARLY), point(60_000), end(70_000)]))).toEqual([]);
  });

  it('solo tiempos muertos, solo descansos o ninguno', () => {
    const events = [start(1, 0, NEARLY), timeout(10_000), point(60_000), end(70_000), start(2, 120_000)];
    expect(shown(projectWith([onlyTimeouts], events))).toEqual([[10_000, 40_000, 'abc']]);
    expect(shown(projectWith([onlySets], events))).toEqual([[70_000, 120_000, 'abc']]);
    expect(shown(projectWith([{ ...onlySets, betweenSets: false }], events))).toEqual([]);
  });

  it('los que se pisan se unen', () => {
    const events = [start(1, 0), timeout(10_000), timeout(20_000, 'B')];
    expect(shown(projectWith([breaks], events))).toEqual([[10_000, 50_000, 'abc']]);
  });

  it('se recorta al final de la grabación', () => {
    expect(shown(projectWith([breaks], [start(1, 0), timeout(50_000)]), '01:00')).toEqual([
      [50_000, 60_000, 'abc'],
    ]);
  });
});

describe('con la portada encima', () => {
  /** La portada, de 00:40 a 00:48. */
  const under = (piece: SponsorPiece, startMs = 40_000): Project => {
    const project = projectWith([piece]);
    const design = { ...materializeCover(project), placement: { kind: 'over', startMs } as const };
    const cover = { enabled: true, durationMs: 8000, design };
    return { ...project, presentation: { ...project.presentation, cover } };
  };

  it('el logo fijo aparece al terminar la portada', () => {
    expect(shown(under(createSponsorPiece('fixed', ['a']), 0), '01:00')).toEqual([[8000, 60_000, 'a']]);
  });

  it('deja el hueco, y los turnos del carrusel siguen corriendo', () => {
    expect(shown(under(createSponsorPiece('carousel', IDS)), '01:00')).toEqual([
      [0, 10_000, 'a'],
      [10_000, 20_000, 'b'],
      [20_000, 30_000, 'c'],
      [30_000, 40_000, 'a'],
      [48_000, 50_000, 'b'],
      [50_000, 60_000, 'c'],
    ]);
  });

  it('parte en dos lo que dura más que ella', () => {
    expect(shown(under(createSponsorPiece('fixed', ['a'])), '01:00')).toEqual([
      [0, 40_000, 'a'],
      [48_000, 60_000, 'a'],
    ]);
  });

  it('una portada más allá del final no alarga nada', () => {
    expect(shown(under(createSponsorPiece('fixed', ['a'])), '00:30')).toEqual([[0, 30_000, 'a']]);
  });
});

describe('piezas de un proyecto', () => {
  it('sin piezas no hay apariciones, y sin patrocinadores la pieza no se ve', () => {
    expect(sponsorAppearances({ ...createProject({ name: 'Final' }), sponsors: SPONSORS }, 60_000)).toEqual([]);
    expect(shown(projectWith([createSponsorPiece('fixed', [])]))).toEqual([]);
  });

  it('la pantalla final no aparece en la grabación', () => {
    expect(shown(projectWith([createSponsorPiece('closing', IDS)]))).toEqual([]);
  });

  it('al reordenar los patrocinadores cambia el orden de la pieza', () => {
    const sponsors = [...SPONSORS].reverse();
    expect(pieceSponsors({ sponsors }, { sponsorIds: IDS }).map(({ id }) => id)).toEqual(['c', 'b', 'a']);
  });

  it('la barra queda debajo de las demás, vaya donde vaya en la lista', () => {
    const pieces = (['fixed', 'ticker', 'breaks'] as const).map((kind) => ({
      piece: createSponsorPiece(kind, IDS),
    }));
    expect(layeredPieces(pieces).map(({ piece }) => piece.kind)).toEqual(['ticker', 'fixed', 'breaks']);
  });

  it('las de partida valen', () => {
    const kinds: SponsorPieceKind[] = ['fixed', 'carousel', 'ticker', 'bumper', 'breaks', 'closing'];
    const pieces = kinds.map((kind) => createSponsorPiece(kind, IDS));
    expect(pieces.map(({ kind }) => kind)).toEqual(kinds);
    expect(new Set(pieces.map(({ id }) => id)).size).toBe(kinds.length);
    expect(sponsorPiecesProblem(pieces, SPONSORS)).toBeNull();
  });

  it('como mucho, 8', () => {
    const many = (count: number) => Array.from({ length: count }, () => createSponsorPiece('fixed', ['a']));
    expect(sponsorPiecesProblem(many(MAX_SPONSOR_PIECES), SPONSORS)).toBeNull();
    expect(sponsorPiecesProblem(many(MAX_SPONSOR_PIECES + 1), SPONSORS)).toContain('8');
  });

  it.each<[string, SponsorPiece[], string]>([
    ['dos pantallas finales', [createSponsorPiece('closing', ['a']), createSponsorPiece('closing', ['b'])], 'una pantalla final'],
    ['un patrocinador repetido', [createSponsorPiece('fixed', ['a', 'a'])], 'repite'],
    ['un patrocinador que no está', [createSponsorPiece('fixed', ['z'])], 'no está en el proyecto'],
    [
      'un intervalo al revés',
      [{ ...createSponsorPiece('carousel', ['a']), window: { kind: 'range', fromMs: 5000, toMs: 5000 } }],
      'antes de empezar',
    ],
    [
      'una barra que dura más que su intervalo',
      [{ ...createSponsorPiece('ticker', ['a']), schedule: { kind: 'every', everyMs: 60_000, durationMs: 60_000 } }],
      'dura más',
    ],
  ])('no valen: %s', (_, pieces, expected) => {
    expect(sponsorPiecesProblem(pieces, SPONSORS)).toContain(expected);
  });
});

describe('lo que alarga el vídeo', () => {
  it('la pantalla final, si tiene a quién mostrar', () => {
    const fixed = createSponsorPiece('fixed', ['a']);
    expect(closingMs(projectWith([fixed, createSponsorPiece('closing', ['a'])]))).toBe(8000);
    expect(closingMs(projectWith([fixed]))).toBe(0);
    expect(closingMs(projectWith([createSponsorPiece('closing', [])]))).toBe(0);
    expect(closingMs(createProject({ name: 'Final' }))).toBe(0);
  });
});

describe('tickerLimitWarning', () => {
  const ticker = createSponsorPiece('ticker', ['a']);

  it('avisa si hay una barra siempre visible', () => {
    expect(tickerLimitWarning(projectWith([ticker]))).toMatch(/peso máximo/);
  });

  it('no avisa con la barra a intervalos, sin patrocinadores o sin barra', () => {
    const every = { ...ticker, schedule: { kind: 'every', everyMs: 300_000, durationMs: 30_000 } } as const;
    expect(tickerLimitWarning(projectWith([every]))).toBeNull();
    expect(tickerLimitWarning(projectWith([{ ...ticker, sponsorIds: [] }]))).toBeNull();
    expect(tickerLimitWarning(projectWith([createSponsorPiece('fixed', ['a'])]))).toBeNull();
    expect(tickerLimitWarning(createProject({ name: 'Final' }))).toBeNull();
  });
});

describe('pieceSizeProblems', () => {
  /** Cada carácter mide medio cuerpo. */
  const measure = (text: string) => text.length / 2;
  const many = (count: number, slogan = '') =>
    Array.from({ length: count }, (_, index) => sampleSponsor(`marca-${index}`, { slogan }));
  const problems = (sponsors: readonly Sponsor[], piece: SponsorPiece) => {
    const project = { ...createProject({ name: 'Final' }), sponsors, sponsorPieces: [piece] };
    return pieceSizeProblems(project, activeDesign(project), measure);
  };
  const idsOf = (sponsors: readonly Sponsor[]) => sponsors.map(({ id }) => id);

  it('la barra con decenas de lemas largos pasa del ancho máximo y lo dice', () => {
    const sponsors = many(80, 'x'.repeat(80));
    const ticker = createSponsorPiece('ticker', idsOf(sponsors), 'barra');
    expect(problems(sponsors, ticker)).toEqual([
      { pieceId: 'barra', message: 'Demasiados patrocinadores en la barra: quita alguno o sus lemas' },
    ]);
  });

  it('la barra sin lemas cabe con los mismos patrocinadores', () => {
    const sponsors = many(80, 'x'.repeat(80));
    const ticker = { ...createSponsorPiece('ticker', idsOf(sponsors)), showSlogans: false };
    expect(problems(sponsors, ticker)).toEqual([]);
  });

  it('una barra normal cabe', () => {
    const sponsors = many(3, 'Con sabor');
    expect(problems(sponsors, createSponsorPiece('ticker', idsOf(sponsors)))).toEqual([]);
  });

  it('el logo fijo con demasiados logos en fila pasa del ancho máximo', () => {
    const sponsors = many(200);
    const fixed = { ...createSponsorPiece('fixed', idsOf(sponsors), 'logo'), size: 400 };
    expect(problems(sponsors, fixed)).toEqual([
      { pieceId: 'logo', message: 'Demasiados patrocinadores en el logo fijo: quita alguno' },
    ]);
  });

  it('el logo fijo en columna pasa del alto máximo', () => {
    const sponsors = many(300);
    const fixed = { ...createSponsorPiece('fixed', idsOf(sponsors), 'logo'), arrangement: 'column', size: 400 } as const;
    expect(problems(sponsors, fixed)).toHaveLength(1);
  });

  it('el logo fijo con unos pocos cabe', () => {
    const sponsors = many(5);
    expect(problems(sponsors, createSponsorPiece('fixed', idsOf(sponsors)))).toEqual([]);
  });

  it('la medida que se mira es la que acepta el renderer', () => {
    expect(MAX_PIECE_SIDE).toBe(100_000);
  });

  it('una pieza sin patrocinadores no avisa', () => {
    expect(problems(many(3), createSponsorPiece('ticker', []))).toEqual([]);
  });
});
