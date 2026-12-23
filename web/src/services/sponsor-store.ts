// Almacén de la biblioteca de patrocinadores (S1), aparte del de los proyectos.
import { checkSponsorText, sameSponsorName, sortSponsors, type Sponsor } from '../domain/sponsor';
import type { SponsorRepository } from '../storage/repositories';
import { loadLogo, type Rasterize } from './logo-loader';

export interface SponsorInput {
  readonly name: string;
  readonly slogan: string;
  /** El logo; al editar, sin él se conserva el actual. */
  readonly file?: Blob | undefined;
}

export type SponsorResult =
  | { readonly ok: true; readonly sponsor: Sponsor }
  | { readonly ok: false; readonly error: string };

export type RepeatedChoice = 'replace' | 'both' | 'cancel';

/** Qué hacer cuando el nombre de uno importado ya está en la biblioteca. */
export type AskRepeated = (existing: Sponsor, imported: Sponsor) => Promise<RepeatedChoice>;

export interface ImportOutcome {
  readonly added: number;
  readonly replaced: number;
  /** Se ha cancelado y la biblioteca no ha cambiado. */
  readonly cancelled: boolean;
}

export class SponsorStore {
  readonly #repository: SponsorRepository;
  readonly #rasterize: Rasterize | undefined;
  readonly #now: () => Date;

  constructor(repository: SponsorRepository, rasterize?: Rasterize, now: () => Date = () => new Date()) {
    this.#repository = repository;
    this.#rasterize = rasterize;
    this.#now = now;
  }

  async list(): Promise<Sponsor[]> {
    return sortSponsors(await this.#repository.list());
  }

  /** El logo se valida y se convierte a PNG como un escudo; si algo no vale, no se guarda nada. */
  async add({ name, slogan, file }: SponsorInput): Promise<SponsorResult> {
    const text = checkSponsorText(name, slogan);
    if (!text.ok) return text;
    if (!file) return { ok: false, error: 'Elige el logo del patrocinador.' };
    const loaded = await loadLogo(file, this.#rasterize);
    if (!loaded.ok) return loaded;
    const sponsor: Sponsor = {
      id: crypto.randomUUID(),
      name: text.name,
      slogan: text.slogan,
      logo: loaded.logo,
      updatedAt: this.#now().toISOString(),
    };
    await this.#repository.save([sponsor]);
    return { ok: true, sponsor };
  }

  async update(id: string, { name, slogan, file }: SponsorInput): Promise<SponsorResult> {
    const text = checkSponsorText(name, slogan);
    if (!text.ok) return text;
    const current = (await this.#repository.list()).find((sponsor) => sponsor.id === id);
    if (!current) return { ok: false, error: 'El patrocinador ya no está en la biblioteca.' };
    let logo = current.logo;
    if (file) {
      const loaded = await loadLogo(file, this.#rasterize);
      if (!loaded.ok) return loaded;
      logo = loaded.logo;
    }
    const sponsor: Sponsor = {
      id,
      name: text.name,
      slogan: text.slogan,
      logo,
      updatedAt: this.#now().toISOString(),
    };
    await this.#repository.save([sponsor]);
    return { ok: true, sponsor };
  }

  async remove(id: string): Promise<void> {
    await this.#repository.delete(id);
  }

  /**
   * Suma los de un archivo ya validado. Con el nombre de uno que ya está, no se duplica: se pregunta
   * si sustituirlo (conserva su identificador, para que los proyectos lo vean como una novedad) o
   * conservar los dos. Cancelar deja la biblioteca como estaba.
   */
  async importSponsors(imported: readonly Sponsor[], ask: AskRepeated): Promise<ImportOutcome> {
    const library = await this.#repository.list();
    const taken = new Set(library.map(({ id }) => id));
    const changes = new Map<string, Sponsor>();
    let added = 0;
    let replaced = 0;

    for (const sponsor of imported) {
      const now = [...library.filter(({ id }) => !changes.has(id)), ...changes.values()];
      const same = now.find(({ name }) => sameSponsorName(name, sponsor.name));
      const choice = same ? await ask(same, sponsor) : 'both';
      if (choice === 'cancel') return { added: 0, replaced: 0, cancelled: true };
      if (same && choice === 'replace') {
        changes.set(same.id, { ...sponsor, id: same.id, updatedAt: this.#now().toISOString() });
        replaced++;
        continue;
      }
      // Su identificador puede estar ya en uso por otro patrocinador.
      const id = taken.has(sponsor.id) || changes.has(sponsor.id) ? crypto.randomUUID() : sponsor.id;
      changes.set(id, { ...sponsor, id });
      taken.add(id);
      added++;
    }
    await this.#repository.save([...changes.values()]);
    return { added, replaced, cancelled: false };
  }
}
