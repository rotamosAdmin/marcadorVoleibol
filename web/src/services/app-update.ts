// Registro del `service worker` y aviso de versión nueva (`web-sin-conexion`, D3 y D4).

/** Lo que el registro necesita del navegador; en las pruebas, uno falso. */
export interface WorkerContainer {
  readonly controller: unknown;
  register(url: string): Promise<WorkerRegistration>;
  addEventListener(type: 'controllerchange', listener: () => void): void;
}

export interface WorkerRegistration {
  readonly waiting: WaitingWorker | null;
  readonly installing: WaitingWorker | null;
  addEventListener(type: 'updatefound', listener: () => void): void;
  update(): Promise<unknown>;
}

export interface WaitingWorker {
  readonly state: string;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', listener: () => void): void;
}

/** El mensaje que `sw/service-worker.js` entiende para pasar a la versión nueva. */
export const ACTIVATE_UPDATE = { type: 'activate-update' } as const;

export interface AppUpdate {
  /** Activa la versión que espera y recarga la página cuando toma el control. */
  apply(): void;
  /** Busca una versión nueva, por ejemplo al volver a la pestaña. */
  check(): void;
}

/**
 * Registra `sw.js` y llama a `onUpdate` cuando hay una versión nueva instalada y esperando. La primera
 * instalación no avisa: no hay versión anterior que sustituir.
 */
export async function registerAppUpdate(
  container: WorkerContainer,
  url: string,
  onUpdate: (update: AppUpdate) => void,
  reload: () => void,
): Promise<AppUpdate> {
  const registration = await container.register(url);
  let applying = false;
  container.addEventListener('controllerchange', () => {
    // También cambia en la primera instalación (`clients.claim`): ahí no se recarga.
    if (applying) reload();
  });
  const update: AppUpdate = {
    apply() {
      const waiting = registration.waiting;
      if (!waiting) return reload();
      applying = true;
      waiting.postMessage(ACTIVATE_UPDATE);
    },
    check() {
      void registration.update().catch(() => undefined);
    },
  };
  let announced = false;
  const announce = () => {
    if (announced || !registration.waiting || !container.controller) return;
    announced = true;
    onUpdate(update);
  };
  announce();
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') announce();
    });
  });
  return update;
}

/** Solo en la web publicada: ni en el `.exe` ni con `npm run dev` (D4). */
export function shouldRegisterServiceWorker(options: {
  readonly desktop: boolean;
  readonly production: boolean;
  readonly supported: boolean;
}): boolean {
  return !options.desktop && options.production && options.supported;
}
