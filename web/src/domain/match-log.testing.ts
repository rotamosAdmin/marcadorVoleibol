// Utilidades para las pruebas de eventos.
import { defaultSetRules } from './create-project';
import { appendEvent, createEvent, type NewEvent } from './event-list';
import type { MatchLog } from './match-state';
import type { InitialState, Lineup, MatchEvent, Milliseconds, Score, SetStartEvent, TeamId } from './project';

type Time = Milliseconds | null;
const build = (event: NewEvent) => createEvent(event, new Date('2026-01-01'));

export const s = (A: number, B: number): Score => ({ A, B });

export const setStart = (over: Partial<SetStartEvent['payload']> = {}, videoTimeMs: Time = 0) =>
  build({
    type: 'set_start',
    videoTimeMs,
    payload: {
      setNumber: 1,
      score: s(0, 0),
      serving: 'A',
      timeouts: s(0, 0),
      targetPoints: 25,
      minLead: 2,
      maxTimeouts: 2,
      ...over,
    },
  });
export const point = (team: TeamId, videoTimeMs: Time = 0) =>
  build({ type: 'point', team, videoTimeMs, payload: {} });
export const timeout = (team: TeamId, videoTimeMs: Time = 0) =>
  build({ type: 'timeout', team, videoTimeMs, payload: {} });
export const serve = (team: TeamId) =>
  build({ type: 'serve_change', team, videoTimeMs: 0, payload: {} });
export const correction = (A: number, B: number) =>
  build({ type: 'score_correction', videoTimeMs: 0, payload: { score: s(A, B) } });
export const setEnd = (videoTimeMs: Time = 0) =>
  build({ type: 'set_end', videoTimeMs, payload: {} });
export const matchEnd = (videoTimeMs: Time = 0) =>
  build({ type: 'match_end', videoTimeMs, payload: {} });
/** Los de las especificaciones de `rotaciones-en-directo`; el líbero entra por el 12 y el 3. */
export const LINEUP: Lineup = { positions: [14, 7, 12, 10, 9, 3], libero: 1, liberoFor: [12, 3] };
export const lineup = (team: TeamId, over: Partial<Lineup> = {}, videoTimeMs: Time = 0) =>
  build({ type: 'lineup', team, videoTimeMs, payload: { ...LINEUP, ...over } });
/** Entra `entering` por `out`. */
export const substitution = (team: TeamId, out: number, entering: number, videoTimeMs: Time = 0) =>
  build({ type: 'substitution', team, videoTimeMs, payload: { out, in: entering } });
/** Punto de `team` porque el rival falla el saque. */
export const serviceError = (team: TeamId, videoTimeMs: Time = 0) =>
  build({ type: 'point', team, videoTimeMs, payload: { serviceError: true } });
/** Un punto por letra. */
export const points = (teams: string) => [...teams].map((team) => point(team as TeamId));

/** Amistoso con la regla común por defecto y esos eventos tal cual. */
export const friendlyLogOf = (events: readonly MatchEvent[], initial: Partial<InitialState> = {}): MatchLog => ({
  ...logOf(events, initial),
  rules: { bestOf: 'friendly', sets: defaultSetRules('friendly') },
});

/** Registro con esos eventos tal cual. */
export const logOf = (events: readonly MatchEvent[], initial: Partial<InitialState> = {}): MatchLog => ({
  rules: { bestOf: 5, sets: defaultSetRules(5) },
  initialState: {
    setNumber: 1,
    previousSets: { kind: 'won', won: s(0, 0) },
    score: s(0, 0),
    serving: 'A',
    timeouts: s(0, 0),
    ...initial,
  },
  events,
});

/** Registra los eventos de uno en uno, como desde el panel. */
export const record = (log: MatchLog, ...events: MatchEvent[]): MatchLog =>
  events.reduce((current, event) => ({ ...current, events: appendEvent(current, event) }), log);
