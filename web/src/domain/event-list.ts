// Cambios en la lista de eventos. Son puros y devuelven la lista nueva, o la misma si nada cambia.
import { replay, type MatchLog } from './match-state';
import type { MatchEvent, Milliseconds } from './project';

export type EventList = readonly MatchEvent[];

type WithoutIdentity<E> = E extends MatchEvent ? Omit<E, 'id' | 'recordedAt'> : never;
export type NewEvent = WithoutIdentity<MatchEvent>;

export function createEvent(event: NewEvent, now = new Date()): MatchEvent {
  return { ...event, id: crypto.randomUUID(), recordedAt: now.toISOString() };
}

/**
 * La hora que toma un evento insertado a mano en `index`: la de su vecino. La de ahora no es la del
 * partido, y al situarlo en el vídeo (L8) quedaría muy lejos de los demás.
 */
export function neighbourTime(events: EventList, index: number): Date {
  const neighbour = events[index - 1] ?? events[index];
  return neighbour ? new Date(neighbour.recordedAt) : new Date();
}

/** Registra un evento al final. Si cierra el set, añade también el final. */
export function appendEvent(log: MatchLog, event: MatchEvent): EventList {
  return insertEvent(log, log.events.length, event);
}

/** Inserta un evento de modo que ocupe la posición `index`. */
export function insertEvent(log: MatchLog, index: number, event: MatchEvent): EventList {
  return closeWonSets(log, [...log.events.slice(0, index), event, ...log.events.slice(index)]);
}

/** Sustituye el evento que tiene el mismo identificador. */
export function replaceEvent(log: MatchLog, event: MatchEvent): EventList {
  const index = indexOf(log.events, event.id);
  const previous = log.events[index];
  const events = [...log.events];
  events[index] = event;
  // El final de set va en el instante del evento que lo cierra.
  const following = events[index + 1];
  if (following?.type === 'set_end' && following.videoTimeMs === previous?.videoTimeMs) {
    events[index + 1] = { ...following, videoTimeMs: event.videoTimeMs };
  }
  return closeWonSets(log, events);
}

/** Empieza de nuevo la anotación: vacía la lista. */
export function clearEvents(log: MatchLog): EventList {
  return log.events.length === 0 ? log.events : [];
}

export function removeEvents(log: MatchLog, ids: Iterable<string>): EventList {
  const removedIds = new Set(ids);
  const removed = log.events.filter((event) => removedIds.has(event.id));
  if (removed.length === 0) return log.events;
  const events = log.events.filter((event) => !removedIds.has(event.id));
  // Un final eliminado a propósito no debe reaparecer.
  return removed.every((event) => event.type === 'set_end') ? events : closeWonSets(log, events);
}

/** Mueve un evento para que quede en la posición `index`. */
export function moveEvent(log: MatchLog, id: string, index: number): EventList {
  const from = indexOf(log.events, id);
  const target = Math.max(0, Math.min(index, log.events.length - 1));
  if (from === target) return log.events;
  const events = [...log.events];
  events.splice(target, 0, ...events.splice(from, 1));
  return closeWonSets(log, events);
}

/** Los que no tienen tiempo siguen tras el evento al que seguían; los simultáneos, en su orden. */
export function sortByTime(log: MatchLog): EventList {
  const groups: { time: Milliseconds; events: MatchEvent[] }[] = [];
  for (const event of log.events) {
    const last = groups.at(-1);
    if (event.videoTimeMs !== null) groups.push({ time: event.videoTimeMs, events: [event] });
    else if (last) last.events.push(event);
    else groups.push({ time: -Infinity, events: [event] });
  }
  const events = groups.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
    .flatMap((group) => group.events);
  if (events.every((event, index) => event === log.events[index])) return log.events;
  return closeWonSets(log, events);
}

export type ShiftResult =
  | { readonly ok: true; readonly events: EventList }
  | { readonly ok: false; readonly error: string };

/** Suma `deltaMs`, que puede ser negativo, a los eventos indicados que tengan tiempo: a todos o a ninguno. */
export function shiftEvents(
  events: EventList,
  ids: Iterable<string>,
  deltaMs: Milliseconds,
): ShiftResult {
  if (!Number.isSafeInteger(deltaMs)) throw new RangeError('El tiempo debe ser un entero.');
  const selected = new Set(ids);
  let negative = 0;
  let changed = false;
  const shifted = events.map((event) => {
    if (event.videoTimeMs === null || deltaMs === 0 || !selected.has(event.id)) return event;
    const videoTimeMs = event.videoTimeMs + deltaMs;
    if (videoTimeMs < 0) negative++;
    changed = true;
    return { ...event, videoTimeMs };
  });
  if (negative > 0) {
    const error = `No se ha desplazado ningún evento: ${negative} quedarían con tiempo negativo.`;
    return { ok: false, error };
  }
  return { ok: true, events: changed ? shifted : events };
}

/** Qué eventos se sitúan: todos, o el elegido y los posteriores. */
export type SyncScope = 'all' | 'from';

export interface SyncResult {
  /** La misma lista si ningún tiempo cambia. */
  readonly events: EventList;
  /** Cuántos de los que ya tenían tiempo quedan con otro. */
  readonly overwritten: number;
}

/**
 * Sitúa los eventos en el vídeo (L8): el elegido, en `anchorMs`; los demás, a la distancia que les
 * separa de él en la hora real. Pueden quedar tiempos negativos, que la cronología señala.
 */
export function syncEvents(
  events: EventList,
  anchorId: string,
  anchorMs: Milliseconds,
  scope: SyncScope,
): SyncResult {
  if (!Number.isSafeInteger(anchorMs)) throw new RangeError('El tiempo debe ser un entero.');
  const from = indexOf(events, anchorId);
  const anchorAt = Date.parse(events[from]!.recordedAt);
  let overwritten = 0;
  let changed = false;
  const synced = events.map((event, index) => {
    if (scope === 'from' && index < from) return event;
    const videoTimeMs = anchorMs + Date.parse(event.recordedAt) - anchorAt;
    if (event.videoTimeMs === videoTimeMs) return event;
    if (event.videoTimeMs !== null) overwritten++;
    changed = true;
    return { ...event, videoTimeMs };
  });
  return { events: changed ? synced : events, overwritten };
}

/** Identificadores de un evento y de los que le siguen. */
export function idsFrom(events: EventList, id: string): string[] {
  return events.slice(indexOf(events, id)).map((event) => event.id);
}

/** A qué eventos se aplica «Desplazar»: los marcados, el primero marcado y los siguientes, o todos. */
export type ShiftScope = 'selected' | 'from' | 'all';

/** Los identificadores que se desplazan; `null` si hay que marcar alguno y no hay ninguno marcado. */
export function shiftTargetIds(
  events: EventList,
  marked: ReadonlySet<string>,
  scope: ShiftScope,
): string[] | null {
  if (scope === 'all') return events.map((event) => event.id);
  const first = events.find((event) => marked.has(event.id));
  if (!first) return null;
  return scope === 'from' ? idsFrom(events, first.id) : events.filter((e) => marked.has(e.id)).map((e) => e.id);
}

/** Añade el `set_end` a los sets ganados que no lo tienen, tras el evento que los cierra. */
function closeWonSets(log: MatchLog, events: EventList): EventList {
  const closing: number[] = [];
  let pending: number | null = null;
  let wasWon = false;
  const flush = () => {
    if (pending !== null) closing.push(pending);
    pending = null;
  };

  replay({ ...log, events }).forEach(({ event, state, issues }, index) => {
    const won = state.setWinner !== null;
    if (event.type === 'set_start' && !state.closed) flush();
    else if (event.type === 'set_end' && issues.length === 0) pending = null;
    else if (!won) pending = null;
    else if (!wasWon) pending = index;
    wasWon = won;
  });
  flush();
  if (closing.length === 0) return events;

  return events.flatMap((event, index) => {
    if (!closing.includes(index)) return [event];
    const { videoTimeMs, recordedAt } = event;
    const end = createEvent({ type: 'set_end', videoTimeMs, payload: {} }, new Date(recordedAt));
    return [event, end];
  });
}

function indexOf(events: EventList, id: string): number {
  const index = events.findIndex((event) => event.id === id);
  if (index < 0) throw new Error(`No existe el evento ${id}.`);
  return index;
}
