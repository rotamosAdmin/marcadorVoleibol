import { describe, expect, it } from 'vitest';
import { createProject, defaultSetRules } from './create-project';
import { correction, point, s, serve, setEnd, setStart, timeout } from './match-log.testing';
import type { CoverDesign, InitialState, MatchEvent, OverlayVisibility } from './project';
import { alignInitialState } from './align-initial-state';
import { checkEvents } from './event-issues';
import {
  hasTimeProblem,
  MAX_NAMED_EVENTS,
  scoreboardChanges,
  scoreboardPreview,
  timelineProblems,
  type TimelineSource,
} from './timeline';

const created = createProject({ name: 'Prueba' });
/** Con el primer inicio de set, que es lo que muchas pruebas dan por hecho. */
const base = { ...created, overlay: { start: 'first_set_start', endMs: null } } as typeof created;
const source = (
  events: MatchEvent[],
  overlay: Partial<OverlayVisibility> = {},
  initial: Partial<InitialState> = {},
): TimelineSource => ({
  ...base,
  events,
  overlay: { ...base.overlay, ...overlay },
  initialState: { ...base.initialState, ...initial },
});

/** Con la portada encima de la grabación desde `startMs`, o antes de ella. */
const withCover = (
  project: TimelineSource,
  startMs: number,
  { durationMs = 8000, enabled = true, before = false } = {},
): TimelineSource => {
  const design: CoverDesign = {
    template: 'classic',
    placement: before ? { kind: 'before' } : { kind: 'over', startMs },
    background: { kind: 'transparent' },
    veil: { color: '#000000', opacity: 0 },
    elements: [],
    images: {},
  };
  return { ...project, presentation: { ...base.presentation, cover: { enabled, durationMs, design } } };
};

/** `[milisegundo, puntos, sets, saque]`, u `oculto` bajo la portada. */
const changes = (project: TimelineSource) =>
  scoreboardChanges(project).map(({ fromMs, state }) =>
    state
      ? [
          fromMs,
          `${state.score.A}-${state.score.B}`,
          `${state.setsWon.A}-${state.setsWon.B}`,
          state.serving,
        ]
      : [fromMs, 'oculto'],
  );

describe('scoreboardChanges', () => {
  it('saque del set 1 corregido en la cronología: se ve desde el principio del vídeo', () => {
    // Empezado con saque de A en 0:40 y cambiado después a B; el estado inicial seguía en A.
    const project = alignInitialState(
      source([setStart({ serving: 'B' }, 40_000), point('B', 50_000)], { start: 'video_start' }, { serving: 'A' }),
    );
    expect(changes(project)).toEqual([
      [0, '0-0', '0-0', 'B'],
      [40_000, '0-0', '0-0', 'B'],
      [50_000, '0-1', '0-0', 'B'],
    ]);
    const preview = scoreboardPreview(project);
    expect(preview(0)?.serving).toBe('B');
    expect(preview(39_999)?.serving).toBe('B');
  });

  it('marcador inicial del set 1 corregido: se ve antes del inicio del set', () => {
    const project = alignInitialState(
      source([setStart({ score: s(5, 3) }, 40_000)], { start: 'video_start' }),
    );
    expect(changes(project)[0]).toEqual([0, '5-3', '0-0', 'A']);
    expect(scoreboardPreview(project)(0)?.score).toEqual(s(5, 3));
  });

  it('un punto en 18,5 s se ve desde el milisegundo 18500', () => {
    expect(changes(source([setStart({}, 2000), point('B', 18500)]))).toEqual([
      [2000, '0-0', '0-0', 'A'],
      [18500, '0-1', '0-0', 'B'],
    ]);
  });

  it('de los simultáneos se ve el último de la lista', () => {
    const events = [setStart({}, 0), point('A', 500), point('A', 500), point('B', 500)];
    expect(changes(source(events))).toEqual([
      [0, '0-0', '0-0', 'A'],
      [500, '2-1', '0-0', 'B'],
    ]);
  });

  it('el cierre de un set y el inicio del siguiente', () => {
    const events = [
      setStart({ score: s(24, 10) }, 0),
      point('A', 1000),
      setEnd(1000),
      setStart({ setNumber: 2, serving: 'B' }, 9000),
    ];
    expect(changes(source(events))).toEqual([
      [0, '24-10', '0-0', 'A'],
      [1000, '25-10', '1-0', 'A'],
      [9000, '0-0', '1-0', 'B'],
    ]);
  });

  it('desde el comienzo del vídeo se ve el estado inicial', () => {
    const initial = {
      setNumber: 3,
      previousSets: { kind: 'won', won: s(1, 1) },
      score: s(4, 2),
      serving: 'B',
    } as const;
    const events = [setStart({ setNumber: 3, score: s(4, 2) }, 5000)];
    expect(changes(source(events, { start: 'video_start' }, initial))).toEqual([
      [0, '4-2', '1-1', 'B'],
      [5000, '4-2', '1-1', 'A'],
    ]);
  });

  it('un evento en el milisegundo 0 sustituye al estado inicial', () => {
    const events = [setStart({ score: s(1, 0) }, 0)];
    expect(changes(source(events, { start: 'video_start' }))).toEqual([[0, '1-0', '0-0', 'A']]);
  });

  it('con el primer inicio de set no hay nada antes, y el segundo no cuenta', () => {
    const events = [point('A', 0), setStart({}, 130_000), setStart({}, 200_000)];
    expect(changes(source(events)).map(([fromMs]) => fromMs)).toEqual([130_000, 200_000]);
  });

  it('nada cambia desde que desaparece', () => {
    const events = [setStart({}, 0), point('A', 999), point('A', 1000), point('A', 2000)];
    expect(changes(source(events, { endMs: 1000 })).map(([fromMs]) => fromMs)).toEqual([0, 999]);
  });

  it('sin saber cuándo aparece, está vacía', () => {
    expect(changes(source([point('A', 100)]))).toEqual([]);
    expect(changes(source([setStart({}, null), point('A', 100)]))).toEqual([]);
  });
});

describe('portada encima del vídeo', () => {
  const events = [setStart({}, 0), point('A', 5000), point('B', 12_000)];

  it('el marcador aparece al quitarse, con el estado de ese momento', () => {
    expect(changes(withCover(source(events, { start: 'video_start' }), 0))).toEqual([
      [8000, '1-0', '0-0', 'A'],
      [12_000, '1-1', '0-0', 'B'],
    ]);
  });

  it('en medio, deja un hueco', () => {
    expect(changes(withCover(source(events), 4000, { durationMs: 3000 }))).toEqual([
      [0, '0-0', '0-0', 'A'],
      [4000, 'oculto'],
      [7000, '1-0', '0-0', 'A'],
      [12_000, '1-1', '0-0', 'B'],
    ]);
  });

  it('un cambio justo al quitarse no se repite', () => {
    expect(changes(withCover(source(events), 4000))).toEqual([
      [0, '0-0', '0-0', 'A'],
      [4000, 'oculto'],
      [12_000, '1-1', '0-0', 'B'],
    ]);
  });

  it('si el marcador desaparece antes de que se quite, no vuelve', () => {
    expect(changes(withCover(source(events, { endMs: 6000 }), 4000))).toEqual([
      [0, '0-0', '0-0', 'A'],
      [4000, 'oculto'],
    ]);
    expect(changes(withCover(source(events, { endMs: 4000 }), 4000))).toEqual([
      [0, '0-0', '0-0', 'A'],
    ]);
  });

  it('antes de la grabación o desactivada, no cambia nada', () => {
    const project = source(events);
    expect(changes(withCover(project, 0, { enabled: false }))).toEqual(changes(project));
    expect(changes(withCover(project, 0, { before: true }))).toEqual(changes(project));
  });

  it('impide generar si el marcador solo se vería bajo la portada', () => {
    expect(timelineProblems(withCover(source(events, { endMs: 7000 }), 0))).toEqual([
      'El marcador no llega a verse: solo aparece mientras está la portada encima.',
    ]);
    expect(timelineProblems(withCover(source(events), 0))).toEqual([]);
  });

  it('la vista previa tampoco lo muestra', () => {
    const preview = scoreboardPreview(withCover(source(events), 4000, { durationMs: 3000 }));
    expect(preview(3999)?.score).toEqual({ A: 0, B: 0 });
    expect(preview(4000)).toBeNull();
    expect(preview(6999)).toBeNull();
    expect(preview(7000)?.score).toEqual({ A: 1, B: 0 });
  });
});

describe('letrero de tiempo muerto', () => {
  /** `[milisegundo, equipo del letrero, tiempos pedidos]` */
  const notices = (...args: Parameters<typeof source>) =>
    scoreboardChanges(source(...args)).map(({ fromMs, state }) => [
      fromMs,
      state!.timeoutNotice,
      `${state!.timeouts.A}-${state!.timeouts.B}`,
    ]);
  const start = setStart({ score: s(24, 10) }, 0);
  const ten = 10_000;

  it('dura 30 s y después quedan las marcas', () => {
    const expected = [[0, null, '0-0'], [ten, 'A', '1-0'], [40_000, null, '1-0']];
    expect(notices([start, timeout('A', ten)])).toEqual(expected);
    const later = point('B', 55_000);
    expect(notices([start, timeout('A', ten), later])).toEqual([...expected, [55_000, null, '1-0']]);
  });

  it('termina con un punto', () => {
    expect(notices([start, timeout('A', ten), point('B', 20_000)])).toEqual([
      [0, null, '0-0'],
      [ten, 'A', '1-0'],
      [20_000, null, '1-0'],
    ]);
  });

  it('termina con el inicio o el final de un set', () => {
    const next = setStart({ setNumber: 2 }, 20_000);
    expect(notices([start, timeout('A', ten), next]).at(-1)).toEqual([20_000, null, '0-0']);
    const won = { ...correction(25, 10), videoTimeMs: 15_000 };
    expect(notices([start, timeout('A', ten), won, setEnd(20_000)]).slice(-2)).toEqual([
      [15_000, 'A', '1-0'],
      [20_000, null, '1-0'],
    ]);
  });

  it('sigue con un cambio de saque, una corrección o un final de set sin efecto', () => {
    const events = [
      { ...serve('B'), videoTimeMs: 20_000 },
      { ...correction(3, 3), videoTimeMs: 25_000 },
      setEnd(30_000),
    ];
    expect(notices([start, timeout('A', ten), ...events]).slice(2)).toEqual([
      [20_000, 'A', '1-0'],
      [25_000, 'A', '1-0'],
      [30_000, 'A', '1-0'],
      [40_000, null, '1-0'],
    ]);
  });

  it('con dos seguidos, el segundo sustituye al primero y dura sus 30 s', () => {
    expect(notices([start, timeout('A', ten), timeout('B', 30_000)]).slice(1)).toEqual([
      [ten, 'A', '1-0'],
      [30_000, 'B', '1-1'],
      [60_000, null, '1-1'],
    ]);
  });

  it('uno de más no lo muestra ni lo prolonga', () => {
    const once = setStart({ maxTimeouts: 1 }, 0);
    expect(notices([once, timeout('A', ten), timeout('A', 20_000), timeout('A', 50_000)])).toEqual([
      [0, null, '0-0'],
      [ten, 'A', '1-0'],
      [20_000, 'A', '1-0'],
      [40_000, null, '1-0'],
      [50_000, null, '1-0'],
    ]);
  });

  it('un evento en el instante en que termina no lo repite', () => {
    const at40 = { ...serve('B'), videoTimeMs: 40_000 };
    expect(notices([start, timeout('A', ten), at40]).slice(1)).toEqual([
      [ten, 'A', '1-0'],
      [40_000, null, '1-0'],
    ]);
  });

  it('con un punto simultáneo, depende del orden de la lista', () => {
    expect(notices([start, timeout('A', ten), point('B', ten)]).slice(1)).toEqual([[ten, null, '1-0']]);
    expect(notices([start, point('B', ten), timeout('A', ten)])[1]).toEqual([ten, 'A', '1-0']);
  });

  it('no pasa del final del marcador', () => {
    const events = [start, timeout('A', ten)];
    expect(notices(events, { endMs: 40_000 })).toEqual([[0, null, '0-0'], [ten, 'A', '1-0']]);
    expect(notices(events, { endMs: 40_001 }).at(-1)).toEqual([40_000, null, '1-0']);
  });
});

describe('timelineProblems', () => {
  it('ninguno si está completo, aunque haya incoherencias con las reglas', () => {
    expect(timelineProblems(source([setStart(), point('A', 5), setEnd(5)]))).toEqual([]);
  });

  it('un tiempo posterior al final del vídeo no impide generarlo', () => {
    const project = source([setStart(), point('A', 9000)]);
    const match = { ...project.match, videoDurationMs: 5000 };
    expect(timelineProblems({ ...project, match })).toEqual([]);
  });

  it.each<[string, TimelineSource, string[]]>([
    ['sin eventos', source([]), ['No hay ningún evento registrado.']],
    [
      'sin tiempos',
      source([setStart(), point('A', null), point('A', null), point('B', null)]),
      ['3 eventos no tienen tiempo: n.º 2 (Punto), n.º 3 (Punto) y n.º 4 (Punto).'],
    ],
    [
      'inicio de set sin tiempo',
      source([setStart({}, null)]),
      ['1 evento no tiene tiempo: n.º 1 (Inicio de set).'],
    ],
    [
      'negativo',
      source([setStart({}, -5), correction(1, 0)]),
      ['1 evento tiene un tiempo negativo: n.º 1 (Inicio de set, -00:00.005).'],
    ],
    [
      'desordenados',
      source([setStart({}, 10), point('A', 5)]),
      ['1 evento tiene un tiempo anterior al del evento que le precede: n.º 2 (Punto, 00:00.005).'],
    ],
    [
      'sin inicio de set',
      source([point('A', 5)]),
      ['El marcador aparece con el primer inicio de set, pero no hay ninguno.'],
    ],
    [
      'nunca visible',
      source([setStart({}, 10)], { endMs: 10 }),
      ['El marcador no llega a verse: desaparece antes de aparecer.'],
    ],
  ])('%s', (_, project, expected) => {
    expect(timelineProblems(project)).toEqual(expected);
  });

  describe('qué eventos son', () => {
    const disordered = (count: number) => {
      // Cada punto es anterior al evento que le precede.
      const points = Array.from({ length: count }, (_, index) => point('A', 1000 - index));
      return source([setStart({}, 5000), ...points]);
    };

    it('uno: su posición, su tipo y su tiempo', () => {
      const project = source([setStart({}, 1000), point('A', 83_500), point('B', 72_000)]);
      expect(timelineProblems(project)).toEqual([
        '1 evento tiene un tiempo anterior al del evento que le precede: n.º 3 (Punto, 01:12.000).',
      ]);
    });

    it('varios: todos, unidos con «y»', () => {
      const project = source([setStart({}, 9000), point('A', 5000), point('B', 4000)]);
      expect(timelineProblems(project)).toEqual([
        '2 eventos tienen un tiempo anterior al del evento que les precede: ' +
          'n.º 2 (Punto, 00:05.000) y n.º 3 (Punto, 00:04.000).',
      ]);
    });

    it('muchos: los primeros y cuántos más hay', () => {
      const [problem] = timelineProblems(disordered(8));
      expect(problem).toBe(
        '8 eventos tienen un tiempo anterior al del evento que les precede: ' +
          'n.º 2 (Punto, 00:01.000), n.º 3 (Punto, 00:00.999), n.º 4 (Punto, 00:00.998), ' +
          'n.º 5 (Punto, 00:00.997), n.º 6 (Punto, 00:00.996) y 3 más.',
      );
    });

    it('justo en el límite nombra todos, sin «y 0 más»', () => {
      const [problem] = timelineProblems(disordered(MAX_NAMED_EVENTS + 1));
      expect(problem).toMatch(/ y 1 más\.$/);
      expect(timelineProblems(disordered(MAX_NAMED_EVENTS))[0]).not.toContain('más');
    });
  });
});

describe('hasTimeProblem', () => {
  const flagged = (events: MatchEvent[]) =>
    checkEvents(source(events)).map((step) => hasTimeProblem(step));

  it('marca los que no tienen tiempo, lo tienen negativo o desordenado', () => {
    expect(flagged([setStart({}, 10), point('A', 5), point('A', null), point('A', 20)])).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('no marca las incoherencias con las reglas ni un tiempo posterior al final del vídeo', () => {
    const events = [setStart({}, 0), correction(3, 2), point('A', 9000)];
    const project = source(events);
    const match = { ...project.match, videoDurationMs: 5000 };
    expect(checkEvents({ ...project, match }).map(hasTimeProblem)).toEqual([false, false, false]);
  });
});

describe('scoreboardPreview', () => {
  const at = (project: TimelineSource, timeMs: number) => {
    const state = scoreboardPreview(project)(timeMs);
    return state && `${state.score.A}-${state.score.B}`;
  };

  it('cambia en el instante del punto y vuelve atrás', () => {
    const project = source([setStart({}, 2000), point('A', 750_000)]);
    expect(at(project, 749_999)).toBe('0-0');
    expect(at(project, 750_000)).toBe('1-0');
    expect(at(project, 3000)).toBe('0-0');
  });

  it('respeta cuándo aparece y desaparece', () => {
    const project = source([setStart({}, 2000)], { endMs: 9000 });
    expect(at(project, 1999)).toBeNull();
    expect(at(project, 8999)).toBe('0-0');
    expect(at(project, 9000)).toBeNull();
  });

  it('un evento sin tiempo se nota a partir del siguiente que lo tiene', () => {
    const project = source([setStart({}, 0), point('A', null), point('B', 5000)]);
    expect(at(project, 4999)).toBe('0-0');
    expect(at(project, 5000)).toBe('1-1');
  });

  it('sin el tiempo del inicio de set, o sin eventos, se ve desde el principio', () => {
    expect(at(source([setStart({}, null), point('A', 5000)]), 0)).toBe('0-0');
    expect(at(source([setStart({}, null), point('A', 5000)]), 5000)).toBe('1-0');
    expect(at(source([]), 0)).toBe('0-0');
  });

  it('muestra el letrero del tiempo muerto mientras dura', () => {
    const preview = scoreboardPreview(source([setStart({}, 0), timeout('B', 1000)]));
    expect(preview(1000)?.timeoutNotice).toBe('B');
    expect(preview(31_000)?.timeoutNotice).toBeNull();
  });
});

describe('fin del partido con todos los sets', () => {
  const start = (setNumber: number, targetPoints: number, A: number, B: number, time: number) =>
    setStart({ setNumber, targetPoints, score: s(A, B) }, time);
  const events = [
    start(1, 25, 24, 10, 0), point('A', 1000), setEnd(2000),
    start(2, 25, 24, 10, 3000), point('A', 4000), setEnd(5000),
    start(3, 15, 10, 14, 6000), point('B', 7000), setEnd(8000),
  ];
  const rules = { bestOf: 3, sets: defaultSetRules(3) } as const;
  /** Desde cuándo se ve el marcador de partido terminado, y de quién. */
  const matchEndAt = (project: TimelineSource) => {
    const shown = scoreboardChanges(project).filter(({ state }) => state?.matchEnd);
    return [shown[0]?.fromMs, shown[0]?.state?.matchEnd];
  };

  it('el set que da el ganador es como cualquier otro; el letrero sale con el punto del último', () => {
    const project = { ...source(events), rules: { ...rules, playAllSets: true } };
    expect(matchEndAt(project)).toEqual([7000, 'A']);
    expect(scoreboardPreview(project)(6000)).toMatchObject({ setsWon: s(2, 0), score: s(10, 14), matchEnd: null });
  });

  it('sin la opción, sale al ganar el segundo', () => {
    expect(matchEndAt({ ...source(events), rules })).toEqual([4000, 'A']);
  });
});
