// Contrato con las aplicaciones de los clubes (`integrar-con-rotamos`, D1 y D5): lo que envían para crear
// un partido y lo que reciben al consultarlo. No depende del formato interno: un cambio de este fichero
// solo puede añadir campos opcionales.
import type { CloudMatch, CloudMatchRecord } from './live-cloud';
import { liveLog, viewLiveMatch } from './live-match';
import { replay, type MatchStep } from './match-state';
import type { BestOf, Color, PerTeam, Score, TeamId, Timestamp } from './project';

export const MAX_LOGO_URL_LENGTH = 500;

export interface PartnerTeam {
  readonly name: string;
  readonly color?: Color;
  /**
   * Dirección `https` del escudo, de `MAX_LOGO_URL_LENGTH` caracteres como máximo, en el almacenamiento
   * del club. Si no lo es, el partido se crea sin él (D1 de `escudos-desde-rotamos`).
   */
  readonly logoUrl?: string;
}

/** `POST /api/partner/matches`. El equipo A es el local. */
export interface PartnerMatchRequest {
  readonly id: string;
  readonly teams: PerTeam<PartnerTeam>;
  readonly bestOf: BestOf;
  readonly playAllSets?: boolean;
}

/** Respuesta de crear: 201, o 200 si ya existía. */
export interface PartnerMatchLinks {
  readonly code: string;
  /** Para anotar: lleva el secreto. */
  readonly editUrl: string;
  /** Para seguir el partido. */
  readonly followUrl: string;
}

/** `GET /api/partner/matches/<id>`. */
export interface PartnerMatchState {
  readonly code: string;
  /** `pending`: nadie ha empezado a anotarlo. */
  readonly status: 'pending' | 'playing' | 'finished';
  readonly updatedAt: Timestamp;
  /** Cuenta los sets terminados, no el que está en juego. */
  readonly setsWon: Score;
  /** Los terminados, en orden y desde el 1. */
  readonly sets: readonly PartnerSet[];
  /** Quien ha ganado el partido; `null` si no ha terminado o si un amistoso acaba en empate. */
  readonly winner: TeamId | null;
  /** Desde dónde se anotó, si el partido ya había comenzado; si no, falta. */
  readonly startedAt?: { readonly set: number; readonly score: Score };
  readonly timeline: readonly PartnerEvent[];
}

interface PartnerSet {
  readonly set: number;
  /** `null` si se jugó antes de empezar a anotar y no se saben sus puntos. */
  readonly score: Score | null;
  /** `null` si no se sabe o si el set de un amistoso acaba empatado. */
  readonly winner: TeamId | null;
}

export interface PartnerEvent {
  readonly type: 'set_start' | 'point' | 'timeout' | 'serve_change' | 'correction' | 'set_end';
  readonly set: number;
  /** Quien anota, pide el tiempo muerto o pasa a sacar; en `set_start`, quien saca. Falta en los demás. */
  readonly team?: TeamId;
  /** El tanteo del set tras el evento. */
  readonly score: Score;
  /** Hora real. */
  readonly at: Timestamp;
  /** El punto fue por fallo de saque del rival; si no, falta. */
  readonly serviceError?: true;
}

/** Lo que recibe la aplicación del club. `started`: alguien ha empezado a anotarlo (D3). */
export function partnerMatchState({ code, match }: CloudMatchRecord, started: boolean): PartnerMatchState {
  const { phase, state, results, firstSet } = viewLiveMatch(match);
  // Un set ganado sin cerrar aún se puede corregir: no cuenta hasta que se cierra.
  const setsWon = state.closed ? state.setsWon : state.setsWonBefore;
  const finished = started && phase === 'finished';
  const { initialState } = match;
  return {
    code,
    status: finished ? 'finished' : started ? 'playing' : 'pending',
    updatedAt: match.updatedAt,
    setsWon: score(setsWon),
    sets: [
      ...Array.from({ length: firstSet - 1 }, (_, index) => ({ set: index + 1, score: null, winner: null })),
      ...results.map((result, index) => ({
        set: firstSet + index,
        score: score(result.score),
        winner: result.winner,
      })),
    ],
    winner: finished ? state.matchWinner : null,
    ...(initialState && { startedAt: { set: initialState.setNumber, score: score(initialState.score) } }),
    timeline: started ? timeline(match) : [],
  };
}

/** Los eventos con las palabras del contrato, sin dorsales, rotaciones ni cambios (D5). */
function timeline(match: CloudMatch): PartnerEvent[] {
  const events: PartnerEvent[] = [];
  let before: MatchStep['state']['set'] = null;
  let current: Score = { A: 0, B: 0 };
  for (const step of replay(liveLog(match))) {
    const { event, state, issues } = step;
    const serving = before?.serving;
    before = state.set;
    if (!state.set || !counts(step)) continue;
    // Un punto de más no mueve el marcador del dominio, pero se jugó: se suma aquí.
    current =
      event.type === 'point' && issues.length > 0
        ? { ...current, [event.team]: current[event.team] + 1 }
        : event.type === 'timeout' && issues.length > 0
          ? current
          : score(state.set.score);
    const base = { set: state.set.setNumber, score: current, at: event.recordedAt };
    switch (event.type) {
      case 'set_start':
        events.push({ type: 'set_start', team: event.payload.serving, ...base });
        break;
      case 'point': {
        // Si quien anota ya sacaba, la marca no cuenta.
        const fault = event.payload.serviceError === true && serving !== event.team;
        events.push({ type: 'point', team: event.team, ...base, ...(fault && { serviceError: true }) });
        break;
      }
      case 'timeout':
      case 'serve_change':
        events.push({ type: event.type, team: event.team, ...base });
        break;
      case 'score_correction':
        events.push({ type: 'correction', ...base });
        break;
      case 'set_end':
        events.push({ type: 'set_end', ...base });
        break;
      // `lineup` y `substitution` llevan dorsales; `match_end` ya lo dice `status`.
    }
  }
  return events;
}

/**
 * El evento ocurrió, como en las estadísticas (`match-stats.ts`): cuentan un tiempo muerto de más, ya
 * confirmado, y un punto en un set ganado sin cerrar, que viene de bajar la meta manteniendo lo anotado.
 */
function counts({ event, state, issues }: MatchStep): boolean {
  if (event.type === 'set_start') return issues.every(({ code }) => code !== 'match_finished');
  return issues.every(({ code }) => code === 'no_timeouts_left' || (code === 'set_finished' && !state.closed));
}

const score = ({ A, B }: Score): Score => ({ A, B });
