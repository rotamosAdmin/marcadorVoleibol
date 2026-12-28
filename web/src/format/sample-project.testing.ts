// Proyectos para las pruebas de exportación e importación y para los paquetes de `fixtures/`.
import { applyTemplate, materializeCover } from '../domain/cover';
import { createDesign, createProject } from '../domain/create-project';
import { DEFAULT_PRESENTATION } from '../domain/presentation';
import { withPresentation } from '../domain/presentation.testing';
import type { MatchEvent, Project, SponsorPiece, TeamId, TeamLogo } from '../domain/project';
import { placeScoreboard, positionOf } from '../domain/scoreboard-placement';
import { drawScoreboard, scoreboardSlots } from '../domain/scoreboard-svg';
import { createSponsorPiece } from '../domain/sponsor-pieces';
import { scoreboardPreview } from '../domain/timeline';
import { packageFiles, type ExportOptions } from './export-project';
import { createZip } from './zip-writer';

const RECORDED_AT = '2026-12-07T18:30:00.000Z';

const logo = (base64: string, width: number, height: number): TeamLogo => ({
  png: Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)),
  width,
  height,
});

/** Un círculo amarillo y un óvalo blanco. */
const LOGOS = {
  A: logo(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAOklEQVR42mNgwAL+X2f4jw0zEAK4NBJlELGasRpCqmYMQygygFzNcENGDaCCAQOfDqiSlKmSmcjNzgAqC00vCpIYLAAAAABJRU5ErkJggg==',
    16,
    16,
  ),
  B: logo(
    'iVBORw0KGgoAAAANSUhEUgAAAAwAAAAQCAYAAAAiYZ4HAAAAL0lEQVR42mNgQAP/0QADPvAfByBJMVZN/4kE5Gn4TyIYmRpoHw9kJQ2yEh+xyRsALXlNz1MGZdoAAAAASUVORK5CYII=',
    12,
    16,
  ),
};

/** Medida aproximada de los textos, la misma en cualquier equipo, y fecha fija. */
export const SAMPLE_OPTIONS: ExportOptions = {
  measure: (text) => text.length * 0.5,
  now: new Date('2026-12-07T20:00:00Z'),
  version: '0.0.0',
  reduceLogos: async (teams) => teams,
  reduceLogo: async (logo) => logo,
};

/** Siempre el mismo: con escudos, dos diseños y todos los tipos de evento. Apto para vídeo. */
export function sampleProject(): Project {
  const base = createProject({ name: 'Final', date: '2026-12-07' }, new Date(RECORDED_AT));
  let count = 0;
  const common = (videoTimeMs: number, id = ++count) => ({
    id: uuid(id),
    videoTimeMs,
    recordedAt: RECORDED_AT,
  });
  const point = (team: TeamId, time: number): MatchEvent => ({
    ...common(time),
    type: 'point',
    team,
    payload: {},
  });
  const serve = (team: TeamId, time: number): MatchEvent => ({
    ...common(time),
    type: 'serve_change',
    team,
    payload: {},
  });
  const setStart = (setNumber: number, serving: TeamId, time: number): MatchEvent => ({
    ...common(time),
    type: 'set_start',
    payload: {
      setNumber,
      score: { A: 0, B: 0 },
      serving,
      timeouts: { A: 0, B: 0 },
      targetPoints: 25,
      minLead: 2,
      maxTimeouts: 2,
    },
  });

  return {
    ...base,
    id: uuid(0xa0),
    match: {
      ...base.match,
      competition: 'Liga «Ñandú» & Cía.',
      category: 'Sénior',
      videoDurationMs: 60_000,
    },
    teams: {
      A: { ...base.teams.A, name: 'CV Ñuñoa', abbreviation: 'ÑUÑ', logo: LOGOS.A },
      B: {
        ...base.teams.B,
        name: 'Los <Tigres>',
        abbreviation: 'TIG',
        shortName: 'Tigres',
        logo: LOGOS.B,
      },
    },
    initialState: {
      ...base.initialState,
      setNumber: 2,
      previousSets: { kind: 'results', results: [{ A: 20, B: 25 }] },
    },
    events: [
      setStart(2, 'A', 2000),
      point('A', 10_000),
      point('B', 18_500),
      // Simultáneos: solo llega a verse el segundo.
      point('B', 25_033),
      point('A', 25_033),
      // Con identificador propio, para no cambiar los demás: `match-v1.zip` no lo tiene.
      { ...common(27_000, 0xe1), type: 'timeout', team: 'A', payload: {} },
      serve('B', 30_000),
      { ...common(35_000), type: 'score_correction', payload: { score: { A: 24, B: 22 } } },
      point('A', 40_000),
      { ...common(40_000), type: 'set_end', payload: {} },
      setStart(3, 'B', 45_000),
      // No cambia nada.
      serve('B', 47_000),
      // Va y vuelve: el marcador de 45 s se repite en 50 s.
      serve('A', 48_000),
      serve('B', 50_000),
      // Ya no se ve.
      point('A', 58_000),
    ],
    overlay: { start: 'first_set_start', endMs: 55_000 },
    designs: [
      { ...createDesign('Marcador'), id: uuid(0xd1), finish: 'flat', nameStyle: 'short' },
      {
        ...createDesign('Compacto'),
        id: uuid(0xd2),
        // Las muestras se dibujan como antes de existir el acabado televisivo.
        finish: 'flat',
        layout: 'compact',
        nameStyle: 'abbreviation',
        opacity: 0.9,
        border: { width: 2, color: '#ffffff' },
        position: { anchor: 'bottom-right', offsetX: 2.5, offsetY: 5 },
        scale: 1.25,
      },
    ],
    activeDesignId: uuid(0xd2),
    // Como los paquetes de muestra anteriores a que un proyecto nuevo llevara portada.
    presentation: DEFAULT_PRESENTATION,
  };
}

/** El mismo, con todos los datos de la portada, jugadoras y las dos pantallas, cortas. */
export function presentationProject(): Project {
  return withPresentation({ ...sampleProject(), id: uuid(0xa3) });
}

/**
 * Con presentación y la portada «Cara a cara» tocada: el nombre movido, la fecha oculta, un texto,
 * el cartel delante de todo y una foto de fondo con velo.
 */
export function customCoverProject(): Project {
  const project = presentationProject();
  const base = applyTemplate(materializeCover(project), 'versus', project);
  const elements = base.elements.map((element) => {
    if (element.kind === 'name') return { ...element, box: { ...element.box, x: 2, y: 3 } };
    if (element.kind === 'datetime') return { ...element, visible: false };
    return element;
  });
  const box = { x: 70, y: 5, width: 25, height: 30 };
  return {
    ...project,
    presentation: {
      ...project.presentation,
      cover: {
        ...project.presentation.cover,
        design: {
          ...base,
          background: { kind: 'image', image: 'pabellon', fit: 'cover' },
          veil: { color: '#000000', opacity: 0.6 },
          elements: [
            ...elements,
            { id: 'jornada', kind: 'text', visible: true, box, style: { color: '#ffcc00' }, text: 'Jornada 12' },
            { id: 'cartel', kind: 'image', visible: true, box, style: {}, image: 'cartel' },
          ],
          images: { pabellon: LOGOS.A, cartel: LOGOS.B },
        },
      },
    },
  };
}

/**
 * El partido con la portada encima de la grabación de 00:40 a 00:48, sin fondo, y de ella solo un
 * texto arriba a la derecha, lejos del marcador y de lo que se mueve en el vídeo de las pruebas.
 */
export function coverOverProject(): Project {
  const project = { ...sampleProject(), id: uuid(0xa4) };
  const base = materializeCover(project);
  const box = { x: 55, y: 5, width: 40, height: 20 };
  return {
    ...project,
    presentation: {
      cover: {
        enabled: true,
        durationMs: 8000,
        design: {
          ...base,
          placement: { kind: 'over', startMs: 40_000 },
          background: { kind: 'transparent' },
          elements: [
            ...base.elements.map((element) => ({ ...element, visible: false })),
            { id: 'portada', kind: 'text', visible: true, box, style: { color: '#ffcc00' }, text: 'PORTADA' },
          ],
        },
      },
      lineup: DEFAULT_PRESENTATION.lineup,
    },
  };
}

/**
 * El partido con las seis piezas de patrocinio (versión 6) y dos patrocinadores, en una grabación de
 * 2:10 para que dé tiempo a que salgan la cortinilla y la barra a intervalos.
 */
export function sponsorsProject(): Project {
  const sample = sampleProject();
  const updatedAt = '2026-12-01T10:00:00.000Z';
  const ids = ['goxua', 'optica-mar'];
  const pieces: SponsorPiece[] = [
    { ...createSponsorPiece('fixed', ids, 'fijo'), opacity: 0.8, position: { anchor: 'top-right', offsetX: 2, offsetY: 4 } },
    { ...createSponsorPiece('carousel', ids, 'carrusel'), window: { kind: 'range', fromMs: 5000, toMs: 40_000 } },
    { ...createSponsorPiece('ticker', ids, 'barra'), schedule: { kind: 'every', everyMs: 60_000, durationMs: 10_000 } },
    { ...createSponsorPiece('bumper', ids, 'cortinilla'), everyMs: 60_000, durationMs: 5000 },
    { ...createSponsorPiece('breaks', ids, 'pausas'), timeoutMs: 10_000 },
    { ...createSponsorPiece('closing', ids, 'final'), durationMs: 3000 },
  ];
  return {
    ...sample,
    id: uuid(0xa5),
    match: { ...sample.match, name: 'Con patrocinadores', videoDurationMs: 130_000 },
    sponsors: [
      { id: 'goxua', name: 'Panadería Goxua', slogan: 'Pan de siempre', logo: LOGOS.A, updatedAt },
      { id: 'optica-mar', name: 'Óptica Mar', slogan: '', logo: LOGOS.B, updatedAt },
    ],
    sponsorPieces: pieces,
  };
}

/** El mismo, con un tiempo pendiente, uno negativo y uno desordenado, y sin escudos. */
export function incompleteProject(): Project {
  const project = sampleProject();
  const times = new Map([
    [0, -500],
    [2, null],
    [3, 9000],
  ]);
  return {
    ...project,
    id: uuid(0xa1),
    match: { ...project.match, name: 'Sin completar', videoDurationMs: null },
    teams: { A: { ...project.teams.A, logo: null }, B: { ...project.teams.B, logo: null } },
    events: project.events.map((event, index) => {
      const time = times.get(index);
      return time === undefined ? event : { ...event, videoTimeMs: time };
    }),
  };
}

/** Donde se ha soltado el marcador de `lastSetProject`, en un vídeo de 640 × 360. */
const DROPPED = { x: 380, y: 61 };

/** El último set: tiempos muertos, sets anteriores, fin del partido y el apilado, arrastrado. */
export function lastSetProject(): Project {
  const sample = sampleProject();
  const common = (id: number, videoTimeMs: number) => ({
    id: uuid(id),
    videoTimeMs,
    recordedAt: RECORDED_AT,
  });
  const point = (id: number, team: TeamId, time: number): MatchEvent => ({
    ...common(id, time),
    type: 'point',
    team,
    payload: {},
  });
  const timeout = (id: number, team: TeamId, time: number): MatchEvent => ({
    ...common(id, time),
    type: 'timeout',
    team,
    payload: {},
  });
  const base = createDesign('Arrastrado');
  const design = {
    ...base,
    id: uuid(0xd3),
    finish: 'flat' as const,
    layout: 'compact' as const,
    nameStyle: 'abbreviation' as const,
    visible: { ...base.visible, previousSets: true },
  };
  const project: Project = {
    ...sample,
    id: uuid(0xa2),
    match: { ...sample.match, name: 'Último set' },
    initialState: {
      ...sample.initialState,
      setNumber: 4,
      previousSets: {
        kind: 'results',
        results: [
          { A: 25, B: 21 },
          { A: 22, B: 25 },
          { A: 25, B: 19 },
        ],
      },
    },
    events: [
      {
        ...common(0xf1, 2000),
        type: 'set_start',
        payload: {
          setNumber: 4,
          score: { A: 23, B: 18 },
          serving: 'B',
          // Uno se pidió antes de empezar el vídeo.
          timeouts: { A: 1, B: 0 },
          targetPoints: 25,
          minLead: 2,
          maxTimeouts: 2,
        },
      },
      // Sin nada después, el letrero dura 30 segundos.
      timeout(0xf2, 'B', 5000),
      point(0xf3, 'B', 38_000),
      timeout(0xf4, 'A', 40_000),
      point(0xf5, 'A', 44_000),
      timeout(0xf6, 'B', 46_000),
      // El que decide el partido.
      point(0xf7, 'A', 50_000),
    ],
    overlay: { start: 'first_set_start', endMs: null },
    designs: [design],
    activeDesignId: design.id,
  };

  // Como al arrastrarlo en la vista previa: cuenta el marcador, sin el hueco reservado.
  const video = { width: 640, height: 360 };
  const drawing = drawScoreboard(
    design,
    project.teams,
    scoreboardPreview(project)(2000)!,
    SAMPLE_OPTIONS.measure,
    scoreboardSlots(project),
  );
  const place = placeScoreboard(drawing, design, video);
  const factor = place.width / drawing.width;
  const board = {
    ...DROPPED,
    width: drawing.board.width * factor,
    height: drawing.board.height * factor,
  };
  return { ...project, designs: [{ ...design, position: positionOf(board, video) }] };
}

function uuid(number: number): string {
  return `00000000-0000-4000-8000-${number.toString(16).padStart(12, '0')}`;
}

/**
 * Amistoso (versión 4 del paquete): empieza en el set 3 tras uno ganado y otro empatado, el set 3 se
 * corta 15-19 y el partido termina 1-1, en empate, en el mismo momento.
 */
export function friendlyProject(): Project {
  const sample = sampleProject();
  const common = (id: number, videoTimeMs: number) => ({ id: uuid(id), videoTimeMs, recordedAt: RECORDED_AT });
  const base = createDesign('Amistoso');
  const design = { ...base, id: uuid(0xd4), nameStyle: 'short' as const, visible: { ...base.visible, previousSets: true } };
  return {
    ...sample,
    id: uuid(0xa3),
    match: { ...sample.match, name: 'Amistoso' },
    rules: { bestOf: 'friendly', sets: [{ targetPoints: 25, minLead: 2, maxTimeouts: 2 }] },
    initialState: {
      ...sample.initialState,
      setNumber: 3,
      previousSets: { kind: 'results', results: [{ A: 25, B: 20 }, { A: 20, B: 20 }] },
    },
    events: [
      {
        ...common(0xe1, 2000),
        type: 'set_start',
        payload: {
          setNumber: 3,
          score: { A: 15, B: 18 },
          serving: 'B',
          timeouts: { A: 0, B: 0 },
          targetPoints: 25,
          minLead: 2,
          maxTimeouts: 2,
        },
      },
      { ...common(0xe2, 6000), type: 'point', team: 'B', payload: {} },
      { ...common(0xe3, 10_000), type: 'set_end', payload: {} },
      { ...common(0xe4, 10_000), type: 'match_end', payload: {} },
    ],
    overlay: { start: 'first_set_start', endMs: null },
    designs: [design],
    activeDesignId: design.id,
  };
}

/**
 * Al mejor de 3 con todos los sets (versión 7 del paquete): empieza en el set 2 con 1-0, el local gana
 * ese set y el partido sigue; el visitante gana el 3 y entonces termina, 2-1 para el local.
 */
export function allSetsProject(): Project {
  const sample = sampleProject();
  const common = (id: number, videoTimeMs: number) => ({ id: uuid(id), videoTimeMs, recordedAt: RECORDED_AT });
  const rule = { targetPoints: 25, minLead: 2, maxTimeouts: 2 };
  const start = { serving: 'A', timeouts: { A: 0, B: 0 } } as const;
  const base = createDesign('Todos los sets');
  const design = { ...base, id: uuid(0xd5), nameStyle: 'short' as const, visible: { ...base.visible, previousSets: true } };
  return {
    ...sample,
    id: uuid(0xa4),
    match: { ...sample.match, name: 'Todos los sets' },
    rules: { bestOf: 3, sets: [rule, rule, { ...rule, targetPoints: 15 }], playAllSets: true },
    initialState: {
      ...sample.initialState,
      setNumber: 2,
      previousSets: { kind: 'results', results: [{ A: 25, B: 20 }] },
    },
    events: [
      {
        ...common(0xf1, 2000),
        type: 'set_start',
        payload: { ...rule, ...start, setNumber: 2, score: { A: 24, B: 18 } },
      },
      { ...common(0xf2, 6000), type: 'point', team: 'A', payload: {} },
      { ...common(0xf3, 8000), type: 'set_end', payload: {} },
      {
        ...common(0xf4, 10_000),
        type: 'set_start',
        payload: { ...rule, ...start, targetPoints: 15, setNumber: 3, score: { A: 10, B: 14 } },
      },
      { ...common(0xf5, 14_000), type: 'point', team: 'B', payload: {} },
      { ...common(0xf6, 16_000), type: 'set_end', payload: {} },
    ],
    overlay: { start: 'first_set_start', endMs: null },
    designs: [design],
    activeDesignId: design.id,
  };
}

/**
 * El mismo partido que `sampleProject`, anotado con rotación (versión 8 del paquete): dorsales en cada
 * set, cambios y un fallo de saque. El marcador es idéntico.
 */
export function rotationProject(): Project {
  const sample = sampleProject();
  const common = (id: number, videoTimeMs: number) => ({ id: uuid(id), videoTimeMs, recordedAt: RECORDED_AT });
  const lineup = (id: number, time: number, positions: readonly number[]): MatchEvent => ({
    ...common(id, time),
    type: 'lineup',
    team: 'A',
    payload: { positions, libero: 1, liberoFor: [12, 3] },
  });
  const substitution = (id: number, time: number, out: number, entering: number): MatchEvent => ({
    ...common(id, time),
    type: 'substitution',
    team: 'A',
    payload: { out, in: entering },
  });
  /** Tras cada evento de `sampleProject`, por su posición en la lista. */
  const added = new Map<number, MatchEvent>([
    [0, lineup(0xb1, 2000, [14, 7, 12, 10, 9, 3])],
    // Durante el letrero del tiempo muerto.
    [5, substitution(0xb2, 28_000, 7, 5)],
    [10, lineup(0xb3, 45_000, [14, 7, 12, 10, 9, 3])],
    [11, substitution(0xb4, 47_500, 3, 8)],
  ]);
  return {
    ...sample,
    id: uuid(0xa6),
    match: { ...sample.match, name: 'Con rotación' },
    events: sample.events.flatMap((event, index) => {
      const extra = added.get(index);
      // El segundo punto lo gana el visitante con el saque del local.
      const kept = event.type === 'point' && index === 2 ? { ...event, payload: { serviceError: true } as const } : event;
      return extra ? [kept, extra] : [kept];
    }),
  };
}

/** Paquete con algunos archivos cambiados; `null` los quita. */
export async function packWith(changes: Record<string, string | null>): Promise<Blob> {
  const files = await packageFiles(sampleProject(), SAMPLE_OPTIONS);
  return createZip(
    files.flatMap((file) => {
      const change = changes[file.name];
      if (change === null) return [];
      return [change === undefined ? file : { ...file, bytes: new TextEncoder().encode(change) }];
    }),
  );
}

/** Paquete con un valor cambiado dentro de un archivo JSON; `undefined` lo quita. */
export async function packSetting(file: string, path: string, value: unknown): Promise<Blob> {
  const files = await packageFiles(sampleProject(), SAMPLE_OPTIONS);
  const { bytes } = files.find(({ name }) => name === file)!;
  const content = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  const keys = path.split('.');
  const last = keys.pop()!;
  const parent = keys.reduce((node, key) => node[key] as Record<string, unknown>, content);
  parent[last] = value;
  return packWith({ [file]: JSON.stringify(content) });
}
