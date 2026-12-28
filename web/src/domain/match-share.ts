// Lo que se comparte de un partido terminado (`resumen-y-estadisticas`, D4-D6): los datos de la
// imagen y del PDF, sus nombres de archivo y el texto del enlace del historial.
import type { LiveTeam, ScoredMatch } from './live-match';
import { viewLiveMatch } from './live-match';
import { formatStartDate, formatStartTime, matchStats, type MatchStats } from './match-stats';
import { isDraw } from './match-end';
import type { PerTeam } from './project';

/** La marca que firma la imagen y el PDF. */
export const SHARE_BRAND = 'Marcador · Rotamos';
/** La dirección pública, al pie del PDF. */
export const SHARE_SITE = 'marcador.rotamos.es';

export interface MatchShare {
  readonly teams: PerTeam<LiveTeam>;
  readonly setsWon: PerTeam<number>;
  /** Terminó con los mismos sets: se dice «Empate» y no hay ganador (D4). */
  readonly draw: boolean;
  readonly stats: MatchStats;
  /** El nombre de cada dorsal, para las estadísticas del estudio; el directo no los tiene. */
  readonly playerNames?: PerTeam<ReadonlyMap<number, string>>;
  /**
   * La cabecera, ya resuelta (`estadisticas-en-el-estudio`, D5): en el directo, la del primer punto; en
   * el estudio, la de «Partido». `null` si no se sabe.
   */
  readonly date: string | null;
  readonly time: string | null;
  /** `aaaa-mm-dd`, para el nombre de los archivos. */
  readonly day: string | null;
}

export function matchShare(match: ScoredMatch & { readonly teams: PerTeam<LiveTeam> }): MatchShare {
  const { state } = viewLiveMatch(match);
  const stats = matchStats(match);
  const { startedAt, startedMidway } = stats;
  return {
    teams: match.teams,
    setsWon: state.setsWon,
    draw: isDraw(state.finished, state.matchWinner),
    stats,
    date: startedAt && formatStartDate(startedAt),
    time: startedAt && !startedMidway ? formatStartTime(startedAt) : null,
    day: startedAt && isoDate(new Date(startedAt)),
  };
}

/** `Local – Visitante`. */
export function matchTitle(teams: PerTeam<LiveTeam>): string {
  return `${teams.A.name} – ${teams.B.name}`;
}

/** `2026-12-11 Local - Visitante.png`: la fecha primero, como los ZIP, para que se ordenen. */
export function shareFileName({ teams, day }: MatchShare, extension: 'png' | 'pdf'): string {
  const name = `${day ?? ''} ${teams.A.name} - ${teams.B.name}`
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const short = [...name].slice(0, 80).join('').trim();
  return `${short || 'partido'}.${extension}`;
}

/** El enlace del historial: el de seguir el partido (D4). */
export function historyLink(origin: string, code: string): string {
  return `${origin}/v/${code}`;
}

export function historyText(teams: PerTeam<LiveTeam>, link: string, draw = false): string {
  return `Resultado del partido ${matchTitle(teams)}${draw ? ' (empate)' : ''}: ${link}`;
}

/** Fecha local en `aaaa-mm-dd`. */
function isoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
