import { describe, expect, it } from 'vitest';
import { addTimeout, closeSet, createLiveMatch, endMatch, scorePoint, type LiveMatch } from '../domain/live-match';
import { matchShare } from '../domain/match-share';
import type { TeamId } from '../domain/project';
import { COLUMNS_PER_BLOCK, matchPdf } from './match-pdf';
import { fitText, textWidth, toWinAnsi } from './pdf-writer';

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 11, 11, 0, 0) + seconds * 1000);

const start = () =>
  createLiveMatch(
    {
      teams: { A: { name: 'Peñón (Bilbao)', color: '#ffffff' }, B: { name: 'Łódź', color: '#b91c1c' } },
      bestOf: 5,
      firstServe: 'A',
    },
    at(0),
  );

let clock = 0;
const play = (match: LiveMatch, teams: string) =>
  [...teams].reduce((current, team) => scorePoint(current, team as TeamId, at((clock += 30))), match);

/** Set ajustado: `winner` gana 26-24 alternando puntos, con un tiempo muerto de cada equipo. */
const longSet = (match: LiveMatch, winner: TeamId): LiveMatch => {
  const other = winner === 'A' ? 'B' : 'A';
  let current = play(match, (winner + other).repeat(12));
  current = addTimeout(current, other, at((clock += 30)));
  current = play(current, (winner + other).repeat(12));
  current = addTimeout(current, winner, at((clock += 30)));
  current = play(current, winner + winner);
  return closeSet(current, at((clock += 60)));
};

const shortSet = (match: LiveMatch, winner: TeamId): LiveMatch => closeSet(play(match, winner.repeat(25)), at((clock += 60)));

const text = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

/** Contenido de cada página, en orden. */
const pageContents = (pdf: string) => [...pdf.matchAll(/<< \/Length \d+ >>\nstream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]!);

describe('PDF del partido', () => {
  const short = shortSet(shortSet(shortSet(start(), 'A'), 'B'), 'A');
  const shortPdf = text(matchPdf(matchShare(short), null));

  it('es un PDF con cabecera y final', () => {
    expect(shortPdf.startsWith('%PDF-')).toBe(true);
    expect(shortPdf.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('tiene una tabla xref que apunta a cada objeto', () => {
    const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(shortPdf)![1]);
    expect(shortPdf.slice(startxref, startxref + 4)).toBe('xref');
    const [, first, count] = /^xref\n(\d+) (\d+)\n/.exec(shortPdf.slice(startxref))!;
    expect(first).toBe('0');
    const entries = shortPdf.slice(startxref).split('\n').slice(2, 2 + Number(count));
    expect(entries[0]).toBe('0000000000 65535 f ');
    entries.slice(1).forEach((entry, index) => {
      expect(entry).toMatch(/^\d{10} 00000 n $/);
      const offset = Number(entry.slice(0, 10));
      expect(shortPdf.slice(offset).startsWith(`${index + 1} 0 obj\n`)).toBe(true);
    });
    expect(shortPdf).toContain(`/Size ${count} `);
  });

  it('cabe en una página si el partido es corto, con título, marca y pie', () => {
    expect(shortPdf).toContain('/Count 1 ');
    const [page] = pageContents(shortPdf);
    expect(page).toContain('(Marcador \xb7 Rotamos) Tj');
    expect(page).toContain('(marcador.rotamos.es) Tj');
    expect(page).toContain('(P\xe1gina 1 de 1) Tj');
    expect(page).toContain('(Set 3 \xb7 ');
  });

  it('pasa a otra página el set que no cabe, sin partir sus tablas', () => {
    let match = start();
    for (const winner of ['A', 'B', 'A', 'B', 'A'] as const) match = longSet(match, winner);
    const share = matchShare(match);
    // 26 + 24 puntos y dos tiempos muertos: tres tablas por set.
    expect(share.stats.sets[0]!.columns.length).toBeGreaterThan(COLUMNS_PER_BLOCK * 2);
    const pdf = text(matchPdf(share, null));
    const pages = pageContents(pdf);
    expect(pdf).toContain(`/Count ${pages.length} `);
    expect(pages.length).toBe(2);
    const setsIn = (page: string) => [...page.matchAll(/\(Set (\d) \xb7/g)].map((m) => Number(m[1]));
    expect(setsIn(pages[0]!)).toEqual([1, 2, 3]);
    expect(setsIn(pages[1]!)).toEqual([4, 5]);
    expect(pages[1]).toContain('(P\xe1gina 2 de 2) Tj');
    // Los tiempos muertos, con su texto alternativo.
    expect(pages[0]).toContain('3 Tr /F1 6 Tf');
    expect(pages[0]).toContain('(T1) Tj');
    // El resto del texto se ve: cada texto fija su modo.
    const texts = pages[0]!.split('\n').filter((op) => op.startsWith('BT '));
    expect(texts.filter((op) => !/^BT [03] Tr /.test(op))).toEqual([]);
  });

  it('dice «Empate» si un amistoso termina con los mismos sets', () => {
    let match = createLiveMatch(
      {
        teams: { A: { name: 'Local', color: '#1d4ed8' }, B: { name: 'Visitante', color: '#b91c1c' } },
        bestOf: 'friendly',
        firstServe: 'A',
      },
      at(0),
    );
    match = endMatch(closeSet(play(match, 'AB'), at((clock += 60))), at((clock += 5)));
    const share = matchShare(match);
    expect(share.draw).toBe(true);
    expect(pageContents(text(matchPdf(share, null)))[0]).toContain('Empate');
    expect(pageContents(shortPdf)[0]).not.toContain('Empate');
  });

  it('un set sin datos lleva su número y «Sin datos», sin duración ni cronología, y la cabecera resuelta', () => {
    const share = matchShare(short);
    const missing = { number: 1, score: { A: 25, B: 21 }, winner: 'A' as const, durationMs: null, columns: [], missing: true as const };
    const studio = { ...share, date: '20/12/2026', time: null, stats: { ...share.stats, durationMs: null, sets: [missing] } };
    const page = pageContents(text(matchPdf(studio, null)))[0]!;
    expect(page).toContain('(Set 1) Tj');
    expect(page).toContain('(Sin datos) Tj');
    expect(page).toContain('(20/12/2026) Tj');
    expect(page).not.toContain('Duraci');
  });

  it('incluye el logotipo como JPEG en el pie de cada página', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const pdf = text(matchPdf(matchShare(short), { jpeg, width: 1, height: 1 }));
    expect(pdf).toContain('/Filter /DCTDecode /Length 4 ');
    expect(pageContents(pdf)[0]).toContain('/Im1 Do');
  });
});

describe('texto en Helvetica', () => {
  it('escribe en WinAnsi y cambia por «?» lo que no está', () => {
    expect(toWinAnsi('Peñón – Ugao')).toBe('Pe\xf1\xf3n \x96 Ugao');
    expect(toWinAnsi('Łódź')).toBe('?\xf3d?');
  });

  it('mide con las métricas de Helvetica y acorta con «…»', () => {
    expect(textWidth('0123456789', 10)).toBeCloseTo(55.6);
    const long = 'Club Deportivo Voleibol de la Margen Izquierda';
    const fitted = fitText(long, 100, 10);
    expect(fitted.endsWith('…')).toBe(true);
    expect(textWidth(fitted, 10)).toBeLessThanOrEqual(100);
  });
});
