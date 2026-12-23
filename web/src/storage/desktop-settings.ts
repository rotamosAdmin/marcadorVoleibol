/** Lo que necesitan las preferencias del puente con Python; lo cumple `Desktop`. */
export interface SettingsFile {
  /** `null` si aún no hay. */
  readSettings(): Promise<string | null>;
  saveSettings(content: string): Promise<void>;
}

/** El `settings.json` de la aplicación de Windows (G4). */
export class DesktopSettings {
  readonly #desktop: SettingsFile;
  #values: Readonly<Record<string, unknown>>;
  #saving: Promise<unknown> = Promise.resolve();

  private constructor(desktop: SettingsFile, values: Readonly<Record<string, unknown>>) {
    this.#desktop = desktop;
    this.#values = values;
  }

  static async load(desktop: SettingsFile): Promise<DesktopSettings> {
    return new DesktopSettings(desktop, await read(desktop));
  }

  get(key: string): unknown {
    return this.#values[key];
  }

  /** Sin tocar las demás. Falla si no se puede guardar, aunque vale mientras dure la sesión. */
  set(key: string, value: unknown): Promise<void> {
    this.#values = { ...this.#values, [key]: value };
    // De una en una, para que una antigua no pise a otra más nueva.
    const saved = this.#saving.then(() => this.#desktop.saveSettings(JSON.stringify(this.#values)));
    this.#saving = saved.catch(() => {});
    return saved;
  }
}

async function read(desktop: SettingsFile): Promise<Readonly<Record<string, unknown>>> {
  try {
    const settings: unknown = JSON.parse((await desktop.readSettings()) ?? '{}');
    if (typeof settings === 'object' && settings !== null) return { ...settings };
  } catch (error) {
    console.error('No se pueden leer las preferencias', error);
  }
  return {};
}
