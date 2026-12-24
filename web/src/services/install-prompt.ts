// «Instalar» en el pie de la portada (D3 de `instalar-como-app`): Chrome y Edge avisan con `beforeinstallprompt`;
// Safari no, y en iPhone se instala desde «Compartir».

/** El evento que Chrome y Edge lanzan cuando la web se puede instalar. */
export interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

/** Lo que se necesita del navegador; en las pruebas, uno falso. */
export interface InstallHost {
  addEventListener(type: 'beforeinstallprompt' | 'appinstalled', listener: (event: Event) => void): void;
  /** `true` si la aplicación ya se abre instalada (`display-mode: standalone`). */
  isStandalone(): boolean;
}

export interface InstallPrompt {
  /** Si hay que mostrar «Instalar». */
  readonly available: boolean;
  /** Para que la portada se redibuje; devuelve cómo dejar de escuchar. */
  onChange(listener: () => void): () => void;
  /** Pide al navegador instalar; no hace nada si no se ofrece. */
  install(): Promise<void>;
}

export function createInstallPrompt(host: InstallHost): InstallPrompt {
  let pending: InstallEvent | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  if (!host.isStandalone()) {
    host.addEventListener('beforeinstallprompt', (event) => {
      // Sin esto, Chrome mostraría su propia invitación y no la nuestra.
      event.preventDefault();
      pending = event as InstallEvent;
      notify();
    });
    host.addEventListener('appinstalled', () => {
      pending = null;
      notify();
    });
  }

  return {
    get available() {
      return pending !== null;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async install() {
      const event = pending;
      if (!event) return;
      // Un evento solo vale una vez, se acepte o no: Chrome lanza otro si sigue siendo instalable.
      pending = null;
      notify();
      try {
        await event.prompt();
      } catch (error) {
        console.error('No se ha podido ofrecer la instalación', error);
      }
    },
  };
}

/** El navegador de verdad. */
export function browserInstallHost(): InstallHost {
  return {
    addEventListener: (type, listener) => window.addEventListener(type, listener),
    isStandalone: () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      // Safari de iPhone, con «Añadir a pantalla de inicio».
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}
