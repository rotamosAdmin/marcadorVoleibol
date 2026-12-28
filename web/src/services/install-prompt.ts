// «Instalar» en el pie de la portada (D3 de `instalar-como-app`): Chrome y Edge avisan con `beforeinstallprompt`;
// Safari no, y en iPhone y iPad se instala a mano, desde «Compartir» (D1 de `instalar-en-iphone`).

/** El evento que Chrome y Edge lanzan cuando la web se puede instalar. */
export interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

/** Lo que se necesita del navegador; en las pruebas, uno falso. */
export interface InstallHost {
  addEventListener(type: 'beforeinstallprompt' | 'appinstalled', listener: (event: Event) => void): void;
  /** `true` si la aplicación ya se abre instalada (`display-mode: standalone`). */
  isStandalone(): boolean;
  /** `true` en el navegador de un iPhone o iPad, y en la aplicación instalada en ellos. */
  isIos(): boolean;
}

export interface InstallPrompt {
  /** Si hay que mostrar «Instalar». */
  readonly available: boolean;
  /** `true` si no se puede pedir al navegador y hay que explicar los pasos (iPhone y iPad). */
  readonly manual: boolean;
  /** Para que la portada se redibuje; devuelve cómo dejar de escuchar. */
  onChange(listener: () => void): () => void;
  /** Pide al navegador instalar; no hace nada si no se ofrece. */
  install(): Promise<void>;
}

export function createInstallPrompt(host: InstallHost): InstallPrompt {
  let pending: InstallEvent | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const manual = host.isIos() && !host.isStandalone();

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
      return manual || pending !== null;
    },
    manual,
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

/** `true` si la web se abre ya instalada como aplicación, sin la barra del navegador. */
export const isInstalledApp = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches ||
  // Safari de iPhone, con «Añadir a pantalla de inicio».
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** El navegador de verdad. */
export function browserInstallHost(): InstallHost {
  return {
    addEventListener: (type, listener) => window.addEventListener(type, listener),
    isStandalone: isInstalledApp,
    // Solo iOS define `standalone`; el `userAgent` no sirve, que el iPad se hace pasar por un Mac.
    isIos: () => typeof (navigator as Navigator & { standalone?: boolean }).standalone === 'boolean',
  };
}
