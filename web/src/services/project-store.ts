import {
  EMPTY_HISTORY,
  redo,
  remember,
  undo,
  type EventHistory,
  type HistoryMove,
} from '../domain/event-history';
import { alignInitialState } from '../domain/align-initial-state';
import type { EventList } from '../domain/event-list';
import type { Project } from '../domain/project';
import type { ProjectRepository } from '../storage/project-repository';

export interface ProjectStoreState {
  /** Proyecto abierto. */
  readonly project: Project | null;
  /** Hay cambios que aún no están guardados. */
  readonly unsaved: boolean;
  /** El último guardado falló; sigue así hasta que se consigue guardar todo. */
  readonly saveFailed: boolean;
}

type Listener = (state: ProjectStoreState) => void;

/** Almacén observable del proyecto abierto. Guarda cada cambio automáticamente. */
export class ProjectStore {
  readonly #repository: ProjectRepository;
  readonly #listeners = new Set<Listener>();
  /** Última versión sin guardar de cada proyecto; si el guardado falla, no se pierde al abrir otro. */
  readonly #pending = new Map<string, Project>();
  /** Para deshacer y rehacer, por proyecto y mientras dure la sesión. */
  readonly #histories = new Map<string, EventHistory>();
  #saving: Promise<void> | null = null;
  #opening = 0;
  /** Proyecto recién creado y sin ningún cambio: todavía no está guardado. */
  #untouched: string | null = null;
  #state: ProjectStoreState = { project: null, unsaved: false, saveFailed: false };

  constructor(repository: ProjectRepository) {
    this.#repository = repository;
  }

  get state(): ProjectStoreState {
    return this.#state;
  }

  /** Devuelve la función que cancela la suscripción. */
  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Incluye los proyectos que no se han podido guardar. Todos salen con el estado inicial alineado (D5). */
  async list(): Promise<Project[]> {
    const projects = new Map((await this.#repository.list()).map((p) => [p.id, p]));
    for (const project of this.#pending.values()) projects.set(project.id, project);
    return [...projects.values()]
      .map((project) => alignInitialState(project))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /** Identificadores de los proyectos que `list` no ha podido leer. */
  get unreadable(): readonly string[] {
    return this.#repository.unreadable ?? [];
  }

  /**
   * La última versión, aunque no se haya podido guardar, con el estado inicial alineado con el inicio
   * del primer set aunque lo guardado no lo esté (D5): lo que sale de aquí, como el paquete del vídeo,
   * no puede mostrar un saque distinto del que se ve en pantalla.
   */
  async get(id: string): Promise<Project | undefined> {
    const project = this.#pending.get(id) ?? (await this.#repository.get(id));
    return project && alignInitialState(project);
  }

  /**
   * Devuelve `false` si no existe. Lo abre con el estado inicial alineado con el inicio del primer
   * set, sin guardarlo: se guarda así con el siguiente cambio (D3).
   */
  async open(id: string): Promise<boolean> {
    const opening = ++this.#opening;
    if (this.#state.project?.id === id) return true;
    const stored = await this.get(id);
    if (!stored) return false;
    const project = alignInitialState(stored);
    // Mientras se leía se ha podido abrir o cerrar otro.
    if (opening === this.#opening) this.#setState({ project });
    return true;
  }

  /** Si el proyecto abierto es uno nuevo que aún no se ha cambiado. */
  get isNew(): boolean {
    return this.#state.project !== null && this.#state.project.id === this.#untouched;
  }

  /** Abre un proyecto recién creado sin guardarlo: se guarda con su primer cambio. */
  openNew(project: Project): void {
    this.#opening++;
    this.#untouched = project.id;
    this.#setState({ project });
  }

  close(): void {
    this.#opening++;
    this.#setState({ project: null });
  }

  /** Guarda un proyecto y lo abre. Si ya existía uno con ese identificador, lo reemplaza. */
  add(project: Project): Promise<void> {
    this.#opening++;
    // Deshacer no debe traer los eventos del reemplazado.
    this.#histories.delete(project.id);
    return this.#change(alignInitialState(project));
  }

  /**
   * Modifica el proyecto abierto. `change` no debe alterar el que recibe. El estado inicial sigue
   * siempre al inicio del primer set, también al deshacer y rehacer (D3).
   */
  update(change: (project: Project) => Project): void {
    const current = this.#state.project;
    if (!current) throw new Error('No hay ningún proyecto abierto.');
    const changed = alignInitialState(change(current));
    if (changed === current) return;
    void this.#change({ ...changed, id: current.id, updatedAt: new Date().toISOString() });
  }

  get canUndo(): boolean {
    return this.#history.past.length > 0;
  }

  get canRedo(): boolean {
    return this.#history.future.length > 0;
  }

  /** Modifica los eventos del proyecto abierto; se puede deshacer. */
  updateEvents(change: (project: Project) => EventList): void {
    this.update((project) => {
      const events = change(project);
      if (events === project.events) return project;
      this.#histories.set(project.id, remember(this.#history, project.events));
      return { ...project, events };
    });
  }

  /** Deshace el último cambio en los eventos; si no hay ninguno, no hace nada. */
  undo(): void {
    this.#moveInHistory(undo);
  }

  redo(): void {
    this.#moveInHistory(redo);
  }

  /** Si falla, el proyecto se conserva, pero queda cerrado. */
  async delete(id: string): Promise<void> {
    if (this.#state.project?.id === id) this.close();
    const unsaved = this.#pending.get(id);
    this.#pending.delete(id);
    // Un guardado en curso que terminase después lo haría reaparecer.
    await this.#saving;
    try {
      await this.#repository.delete(id);
      this.#histories.delete(id);
    } catch (error) {
      if (unsaved && !this.#pending.has(id)) this.#pending.set(id, unsaved);
      throw error;
    } finally {
      this.#updateSaveState(this.#state.saveFailed);
    }
  }

  /** Guarda lo pendiente; sirve también para reintentar. No falla: el resultado está en `state`. */
  flush(): Promise<void> {
    if (this.#pending.size === 0) return this.#saving ?? Promise.resolve();
    return (this.#saving ??= this.#savePending());
  }

  get #history(): EventHistory {
    const id = this.#state.project?.id;
    return (id !== undefined && this.#histories.get(id)) || EMPTY_HISTORY;
  }

  #moveInHistory(move: (history: EventHistory, current: EventList) => HistoryMove | null): void {
    this.update((project) => {
      const moved = move(this.#history, project.events);
      if (!moved) return project;
      this.#histories.set(project.id, moved.history);
      return { ...project, events: moved.events };
    });
  }

  #change(project: Project): Promise<void> {
    if (project.id === this.#untouched) this.#untouched = null;
    this.#pending.set(project.id, project);
    this.#setState({ project, unsaved: true });
    return this.flush();
  }

  /** De uno en uno y siempre la última versión, para que una antigua no pise a otra más nueva. */
  async #savePending(): Promise<void> {
    const attempted = new Set<Project>();
    let failed = false;
    for (;;) {
      const project = [...this.#pending.values()].find((p) => !attempted.has(p));
      if (!project) break;
      attempted.add(project);
      try {
        await this.#repository.save(project);
        if (this.#pending.get(project.id) === project) this.#pending.delete(project.id);
      } catch (error) {
        console.error('No se ha podido guardar el proyecto', error);
        failed = true;
      }
    }
    // Sin `await` desde la última comprobación: ningún cambio puede quedarse sin guardar.
    this.#saving = null;
    this.#updateSaveState(failed);
  }

  #updateSaveState(failed: boolean): void {
    const unsaved = this.#pending.size > 0;
    this.#setState({ unsaved, saveFailed: unsaved && failed });
  }

  #setState(change: Partial<ProjectStoreState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of [...this.#listeners]) listener(this.#state);
  }
}
