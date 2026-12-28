/** Lo que se muestra al anotar, elegido en cada dispositivo (D4), como el tema. */
export interface LiveOptions {
  /** Si se ven los botones «Fallo de saque». */
  readonly serviceError: boolean;
}

export interface LiveOptionsStorage {
  /** Lo de por defecto si no se ha elegido o no se puede leer. */
  load(): LiveOptions;
  /** Si no se puede guardar, la elección vale solo mientras no se salga de la pantalla. */
  save(options: LiveOptions): void;
}

const SERVICE_ERROR_KEY = 'volleyscore.live-service-error';

/** En el navegador. */
export const browserLiveOptions: LiveOptionsStorage = {
  load() {
    try {
      return { serviceError: localStorage.getItem(SERVICE_ERROR_KEY) !== 'off' };
    } catch {
      return { serviceError: true };
    }
  },
  save({ serviceError }) {
    try {
      localStorage.setItem(SERVICE_ERROR_KEY, serviceError ? 'on' : 'off');
    } catch (error) {
      console.error('No se han podido guardar las opciones de anotar', error);
    }
  },
};
