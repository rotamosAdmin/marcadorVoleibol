// Colores de un equipo a partir de la paleta de su escudo (C3) y distinción del otro equipo (C4).
import { deltaE, hexToOklab, oklabToHex, type Oklab } from './oklab';
import { DEFAULT_TEAM_COLORS } from './create-project';
import type { Team, TeamColors, TeamId } from './project';
import { readableTextColor } from './readable-color';

/** Por debajo, los principales de los dos equipos «se parecen». */
const SIMILAR_BELOW = 0.12;
/** El secundario se distingue del principal al menos esto. */
const SECONDARY_FROM = 0.15;
const LIGHTNESS_STEP = 0.05;

/** Cómo se ha cambiado el principal para distinguirlo del otro equipo. */
type Adjustment = 'lighter' | 'darker' | null;

export interface Suggestion {
  readonly colors: TeamColors;
  readonly adjusted: Adjustment;
}

/** Si dos principales se confunden a simple vista. */
export function colorsLookAlike(first: string, second: string): boolean {
  return deltaE(hexToOklab(first), hexToOklab(second)) < SIMILAR_BELOW;
}

/**
 * Principal, secundario y texto con la paleta de un escudo (de más a menos representativo). Con el
 * principal del otro equipo, el sugerido se distingue de él (C4). `null` si la paleta está vacía.
 */
export function suggestTeamColors(palette: readonly string[], otherPrimary: string | null): Suggestion | null {
  const suggested = palette[0];
  if (!suggested) return null;
  if (!otherPrimary || !colorsLookAlike(suggested, otherPrimary)) {
    return { colors: withPrimary(suggested, palette), adjusted: null };
  }

  // 1. El primero del escudo que se distinga; el sugerido, si se distingue de él, de secundario.
  const alternative = palette.find((color) => !colorsLookAlike(color, otherPrimary));
  if (alternative) {
    const colors = withPrimary(alternative, palette);
    const secondary = distinct(suggested, alternative) ? suggested : colors.secondary;
    return { colors: { ...colors, secondary }, adjusted: null };
  }

  // 2. Ninguno: el sugerido, aclarado u oscurecido.
  const { color, adjusted } = moveAway(suggested, otherPrimary);
  return { colors: withPrimary(color, palette), adjusted };
}

/**
 * «Diferenciar»: el equipo deja de parecerse al otro. Con la paleta de su escudo, como al cargarlo;
 * sin ella, solo se aclara u oscurece el principal y se conserva el secundario.
 */
export function distinguishTeamColors(
  colors: TeamColors,
  palette: readonly string[],
  otherPrimary: string,
): Suggestion {
  const fromLogo = suggestTeamColors(palette, otherPrimary);
  if (fromLogo) return fromLogo;
  if (!colorsLookAlike(colors.primary, otherPrimary)) return { colors, adjusted: null };
  const { color, adjusted } = moveAway(colors.primary, otherPrimary);
  return { colors: { ...colors, primary: color, text: readableTextColor(color) }, adjusted };
}

/** C3: el secundario es el siguiente del escudo que se distinga; si no hay, blanco o negro. */
function withPrimary(primary: string, palette: readonly string[]): TeamColors {
  const text = readableTextColor(primary);
  const secondary = palette.find((color) => distinct(color, primary)) ?? text;
  return { primary, secondary, text };
}

function distinct(first: string, second: string): boolean {
  return deltaE(hexToOklab(first), hexToOklab(second)) >= SECONDARY_FROM;
}

/**
 * C4, paso 2: mueve la luminosidad en pasos de 0,05 hasta distinguirse; aclara si el otro es oscuro
 * y oscurece si es claro. Si llega al blanco o al negro sin conseguirlo, prueba hacia el otro lado.
 */
function moveAway(hex: string, otherHex: string): { color: string; adjusted: Exclude<Adjustment, null> } {
  const start = hexToOklab(hex);
  const other = hexToOklab(otherHex);
  const first = other.l < 0.5 ? 1 : -1;
  for (const direction of [first, -first]) {
    for (let l = start.l + direction * LIGHTNESS_STEP; l >= 0 && l <= 1; l += direction * LIGHTNESS_STEP) {
      const color = oklabToHex({ ...start, l } satisfies Oklab);
      if (!colorsLookAlike(color, otherHex)) return { color, adjusted: direction > 0 ? 'lighter' : 'darker' };
    }
  }
  // El extremo contrario siempre se distingue: blanco o negro.
  return other.l < 0.5 ? { color: '#ffffff', adjusted: 'lighter' } : { color: '#000000', adjusted: 'darker' };
}

/**
 * El principal del otro equipo, si ya se ha configurado (tiene escudo o colores propios): los de
 * partida no obligan a cambiar el sugerido.
 */
export function configuredPrimary(team: Team, id: TeamId): string | null {
  const defaults = DEFAULT_TEAM_COLORS[id];
  const untouched = (Object.keys(defaults) as (keyof TeamColors)[]).every(
    (key) => team.colors[key].toLowerCase() === defaults[key],
  );
  return team.logo || !untouched ? team.colors.primary : null;
}
