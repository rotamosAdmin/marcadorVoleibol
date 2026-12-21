import { describe, expect, it } from 'vitest';
import {
  DISPUTED_HASH,
  followHash,
  followStatsHash,
  liveHash,
  liveStatsHash,
  LIVE_NEW_HASH,
  parseHash,
  projectHash,
  projectStatsHash,
  SECTIONS,
  SPONSORS_HASH,
  timeProblemsHash,
} from './routes';

describe('enrutado por hash', () => {
  it('recupera el proyecto y la sección de cada dirección', () => {
    for (const { id } of SECTIONS) {
      expect(parseHash(projectHash('abc', id))).toEqual({
        kind: 'project',
        projectId: 'abc',
        section: id,
        timeProblems: false,
      });
    }
  });

  it.each(['', '#', '#/', '#/otra-cosa', '#/proyecto/'])('lleva al inicio con "%s"', (hash) => {
    expect(parseHash(hash)).toEqual({ kind: 'home' });
  });

  it('los partidos disputados tienen su dirección', () => {
    expect(DISPUTED_HASH).toBe('#/disputado');
    expect(parseHash(DISPUTED_HASH)).toEqual({ kind: 'disputed' });
    expect(parseHash('#/disputado/')).toEqual({ kind: 'disputed' });
  });

  it.each(['#/proyecto/abc', '#/proyecto/abc/', '#/proyecto/abc/no-existe'])(
    'abre el partido con "%s"',
    (hash) => {
      expect(parseHash(hash)).toEqual({
        kind: 'project',
        projectId: 'abc',
        section: 'match',
        timeProblems: false,
      });
    },
  );

  it('la antigua dirección de «Sets» lleva a «Partido»', () => {
    expect(SECTIONS.map(({ slug }) => slug)).not.toContain('sets');
    expect(parseHash('#/proyecto/abc/sets')).toEqual({
      kind: 'project',
      projectId: 'abc',
      section: 'match',
      timeProblems: false,
    });
  });

  it('la cronología puede pedir solo los eventos con problemas de tiempo', () => {
    expect(parseHash(timeProblemsHash('abc'))).toEqual({
      kind: 'project',
      projectId: 'abc',
      section: 'timeline',
      timeProblems: true,
    });
  });

  it('ignora una consulta que no reconoce', () => {
    expect(parseHash('#/proyecto/abc/cronologia?otra')).toMatchObject({
      section: 'timeline',
      timeProblems: false,
    });
  });
});

describe('rutas del marcador en directo', () => {
  it('anotar: sin id es el formulario y con id es la pantalla de anotar', () => {
    expect(parseHash(LIVE_NEW_HASH)).toEqual({ kind: 'live-new' });
    expect(parseHash('#/anotar/')).toEqual({ kind: 'live-new' });
    expect(parseHash(liveHash('abc-123'))).toEqual({ kind: 'live', matchId: 'abc-123', editKey: null });
  });

  it('el enlace de edición lleva el secreto tras ?k=', () => {
    const key = 'AbCdEfGhIjKlMnOpQrSt_-';
    expect(liveHash('abc-123', key)).toBe(`#/anotar/abc-123?k=${key}`);
    expect(parseHash(liveHash('abc-123', key))).toEqual({ kind: 'live', matchId: 'abc-123', editKey: key });
  });

  it('un secreto sin la forma de L4 se ignora', () => {
    expect(parseHash('#/anotar/abc-123?k=secreto')).toEqual({ kind: 'live', matchId: 'abc-123', editKey: null });
  });

  it('seguir: lleva el código', () => {
    expect(parseHash(followHash('K7M2QX'))).toEqual({ kind: 'follow', code: 'K7M2QX' });
    expect(parseHash('#/ver/')).toEqual({ kind: 'home' });
  });

  it('estadísticas: una ruta al anotar y otra al seguir', () => {
    expect(liveStatsHash('abc-123')).toBe('#/anotar/abc-123/estadisticas');
    expect(parseHash(liveStatsHash('abc-123'))).toEqual({ kind: 'live-stats', matchId: 'abc-123' });
    expect(followStatsHash('K7M2QX')).toBe('#/ver/K7M2QX/estadisticas');
    expect(parseHash(followStatsHash('K7M2QX'))).toEqual({ kind: 'follow-stats', code: 'K7M2QX' });
  });

  it('estadísticas: admite barra final y no se confunde con anotar ni seguir', () => {
    expect(parseHash('#/anotar/abc/estadisticas/')).toEqual({ kind: 'live-stats', matchId: 'abc' });
    expect(parseHash('#/ver/K7M2QX/estadisticas/')).toEqual({ kind: 'follow-stats', code: 'K7M2QX' });
    expect(parseHash('#/anotar/abc')).toMatchObject({ kind: 'live' });
    expect(parseHash('#/ver/K7M2QX')).toMatchObject({ kind: 'follow' });
    expect(parseHash('#/ver/K7M2QX/otra')).toEqual({ kind: 'home' });
  });
});

describe('ruta de la biblioteca de patrocinadores', () => {
  it('la dirección lleva a la biblioteca, con o sin barra final', () => {
    expect(parseHash(SPONSORS_HASH)).toEqual({ kind: 'sponsors' });
    expect(parseHash('#/patrocinadores/')).toEqual({ kind: 'sponsors' });
  });

  it('una dirección más larga no es la biblioteca', () => {
    expect(parseHash('#/patrocinadores/otra')).toEqual({ kind: 'home' });
  });
});

describe('estadísticas de un proyecto del estudio', () => {
  it('un set', () => {
    expect(projectStatsHash('abc', { kind: 'set', number: 2 })).toBe('#/proyecto/abc/estadisticas?set=2');
    expect(parseHash('#/proyecto/abc/estadisticas?set=2')).toEqual({
      kind: 'project-stats',
      projectId: 'abc',
      selection: { kind: 'set', number: 2 },
    });
  });

  it('el partido entero, con un proyecto o sin datos por cada set anterior', () => {
    const selection = { kind: 'match', picks: ['p1', null, 'p3'] } as const;
    const hash = projectStatsHash('abc', selection);
    expect(hash).toBe('#/proyecto/abc/estadisticas?partido&s1=p1&s2=&s3=p3');
    expect(parseHash(hash)).toEqual({ kind: 'project-stats', projectId: 'abc', selection });
  });

  it('el partido entero de un proyecto que empieza en el set 1', () => {
    const hash = projectStatsHash('abc', { kind: 'match', picks: [] });
    expect(hash).toBe('#/proyecto/abc/estadisticas?partido');
    expect(parseHash(hash)).toEqual({ kind: 'project-stats', projectId: 'abc', selection: { kind: 'match', picks: [] } });
  });

  it('un set anterior que falta en la dirección queda sin datos', () => {
    expect(parseHash('#/proyecto/abc/estadisticas?partido&s2=p2')).toMatchObject({
      selection: { kind: 'match', picks: [null, 'p2'] },
    });
  });

  it.each(['', '?set=0', '?set=x', '?set=1.5', '?otra'])('sin saber qué estadísticas, lleva a «Marcador» con "%s"', (query) => {
    expect(parseHash(`#/proyecto/abc/estadisticas${query}`)).toEqual({
      kind: 'project',
      projectId: 'abc',
      section: 'scoreboard',
      timeProblems: false,
    });
  });
});
