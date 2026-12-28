// Credenciales de las aplicaciones de los clubes (`integrar-con-rotamos`, D2). Cada adaptador de la
// plataforma lee `PARTNER_TOKENS` de su entorno; la credencial en claro solo la tiene el club.

/** Un club dado de alta: su nombre, con el que se cuentan sus límites, y el SHA-256 de su credencial. */
export interface Partner {
  readonly name: string;
  readonly tokenHash: string;
}

/**
 * `nombre:sha256` separados por comas. Un nombre puede repetirse, para cambiar su credencial sin
 * cortes. Lo mal escrito se descarta, sin afectar a los demás clubes ni al resto de la web, y se avisa
 * con su posición, sin su contenido.
 */
export function parsePartners(value: string | undefined, warn: (message: string) => void = console.error): Partner[] {
  const partners: Partner[] = [];
  for (const [index, entry] of (value ?? '').split(',').entries()) {
    const text = entry.trim();
    if (!text) continue;
    const [, name, hash] = /^([\w-]+):([\da-f]{64})$/i.exec(text) ?? [];
    if (name && hash) partners.push({ name, tokenHash: hash.toLowerCase() });
    else warn(`PARTNER_TOKENS: la entrada ${index + 1} no es «nombre:sha256» y se descarta.`);
  }
  return partners;
}
