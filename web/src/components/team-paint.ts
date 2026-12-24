import { mutedTextColor, readableTextColor } from '../domain/readable-color';

/**
 * Pinta la tarjeta de un equipo con su color. `--on-team` es el tono que se lee sobre él y
 * `--on-team-inverse`, el contrario (D1): con ellos van el borde y la pastilla de quien saca.
 * `--on-team-muted` es el mismo tono, tenue pero con el contraste mínimo (la pastilla de quien no saca).
 */
export function paintTeam(card: HTMLElement, color: string): void {
  const text = readableTextColor(color);
  card.style.background = color;
  card.style.color = text;
  card.style.setProperty('--on-team', text);
  card.style.setProperty('--on-team-muted', mutedTextColor(color));
  card.style.setProperty('--on-team-inverse', text === '#ffffff' ? '#000000' : '#ffffff');
}
