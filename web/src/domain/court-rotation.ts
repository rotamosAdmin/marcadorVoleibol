// Dorsales en el campo: rotación, cambios y líbero (D2 y D3 de `rotaciones-en-directo`). Funciones puras.
import { MAX_PLAYER_NUMBER } from './presentation';
import type { Lineup, Substitution } from './project';

const COURT_SIZE = 6;
/** Tres posiciones de distancia: así nunca están las dos personas a la vez en la zona del líbero. */
const OPPOSITE = COURT_SIZE / 2;

/** Quién ocupa una posición del campo. */
export interface CourtPlayer {
  readonly number: number;
  /** El dorsal de `positions` al que corresponde; distinto de `number` solo si está el líbero. */
  readonly starter: number;
}

/** Motivos por los que los dorsales no valen; lista vacía si valen. */
export function validateLineup({ positions, libero, liberoFor }: Lineup): string[] {
  if (positions.length !== COURT_SIZE) return ['Deben indicarse los seis dorsales.'];
  const numbers = libero === null ? positions : [...positions, libero];
  if (!numbers.every(isShirtNumber)) {
    return [`Los dorsales deben ser números enteros entre 0 y ${MAX_PLAYER_NUMBER}.`];
  }
  const repeated = new Set(numbers.filter((number, index) => numbers.indexOf(number) !== index));
  if (repeated.size > 0) return [...repeated].map((number) => `El ${number} está repetido.`);

  if (liberoFor.length === 0) return [];
  if (libero === null) return ['Sin líbero no puede indicarse por quiénes entra.'];
  if (liberoFor.length > 2) return ['El líbero puede entrar por dos personas como mucho.'];
  const places = liberoFor.map((number) => positions.indexOf(number));
  if (places.includes(-1)) return ['El líbero solo puede entrar por alguien de los seis dorsales.'];
  if (places.length === 2 && Math.abs(places[0]! - places[1]!) !== OPPOSITE) {
    return ['Las dos personas por las que entra el líbero deben estar en posiciones opuestas.'];
  }
  return [];
}

/** Rota una posición: quien está en la 2 pasa a la 1, y quien está en la 1, a la 6. */
export function rotateLineup(lineup: Lineup): Lineup {
  const [first, ...rest] = lineup.positions;
  return { ...lineup, positions: [...rest, first!] };
}

/** Lo contrario de rotar: quien está en la 6 vuelve a la 1. */
export function rotateLineupBack(lineup: Lineup): Lineup {
  return { ...lineup, positions: [lineup.positions.at(-1)!, ...lineup.positions.slice(0, -1)] };
}

/** Por qué no se puede hacer el cambio, o `null` si se puede. */
export function substitutionProblem(lineup: Lineup, { out, in: entering }: Substitution): string | null {
  if (!lineup.positions.includes(out)) return `El ${out} no está en el campo.`;
  if (!isShirtNumber(entering)) {
    return `El dorsal que entra debe ser un número entero entre 0 y ${MAX_PLAYER_NUMBER}.`;
  }
  if (lineup.positions.includes(entering)) return `El ${entering} ya está en el campo.`;
  return entering === lineup.libero ? `El ${entering} es el líbero.` : null;
}

/** Hace un cambio válido (`substitutionProblem`). El líbero pasa a entrar por quien entra. */
export function substitute(lineup: Lineup, { out, in: entering }: Substitution): Lineup {
  const replace = (number: number) => (number === out ? entering : number);
  return {
    ...lineup,
    positions: lineup.positions.map(replace),
    liberoFor: lineup.liberoFor.map(replace),
  };
}

/**
 * Quién está en cada posición, de la 1 a la 6. El líbero ocupa la 1, la 5 o la 6 si entra por quien
 * le toca estar ahí, salvo en la 1 cuando saca su equipo (`serving`).
 */
export function playersOnCourt({ positions, libero, liberoFor }: Lineup, serving: boolean): CourtPlayer[] {
  return positions.map((starter, index) => {
    const backRow = index === 0 ? !serving : index >= 4;
    const replaced = libero !== null && backRow && liberoFor.includes(starter);
    return { number: replaced ? libero : starter, starter };
  });
}

export function isShirtNumber(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_PLAYER_NUMBER;
}
