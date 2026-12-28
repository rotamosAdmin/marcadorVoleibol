import type { TeamId } from '../domain/project';

/** Cómo se ve la rotación: un botón que la abre, o el campo siempre en la tarjeta del equipo. */
export type RotationView = 'button' | 'always';

/** Lo que se muestra al anotar, elegido en cada dispositivo (D4), como el tema. */
export interface LiveOptions {
  /** Si se ven los botones «Fallo de saque». */
  readonly serviceError: boolean;
  readonly rotationView: RotationView;
  /** Lo último elegido: el equipo que se propone para la rotación de un partido nuevo, o ninguno. */
  readonly rotationTeam: TeamId | null;
}

export interface LiveOptionsStorage {
  /** Lo de por defecto si no se ha elegido o no se puede leer. */
  load(): LiveOptions;
  /** Si no se puede guardar, la elección vale solo mientras no se salga de la pantalla. */
  save(options: LiveOptions): void;
}

export const DEFAULT_LIVE_OPTIONS: LiveOptions = { serviceError: true, rotationView: 'button', rotationTeam: 'A' };

const SERVICE_ERROR_KEY = 'volleyscore.live-service-error';
const ROTATION_VIEW_KEY = 'volleyscore.live-rotation-view';
const ROTATION_TEAM_KEY = 'volleyscore.live-rotation-team';
const NO_TEAM = 'none';

/** En el navegador. */
export const browserLiveOptions: LiveOptionsStorage = {
  load() {
    try {
      const team = localStorage.getItem(ROTATION_TEAM_KEY);
      return {
        serviceError: localStorage.getItem(SERVICE_ERROR_KEY) !== 'off',
        rotationView: localStorage.getItem(ROTATION_VIEW_KEY) === 'always' ? 'always' : 'button',
        rotationTeam: team === NO_TEAM ? null : team === 'B' ? 'B' : DEFAULT_LIVE_OPTIONS.rotationTeam,
      };
    } catch {
      return DEFAULT_LIVE_OPTIONS;
    }
  },
  save({ serviceError, rotationView, rotationTeam }) {
    try {
      localStorage.setItem(SERVICE_ERROR_KEY, serviceError ? 'on' : 'off');
      localStorage.setItem(ROTATION_VIEW_KEY, rotationView);
      localStorage.setItem(ROTATION_TEAM_KEY, rotationTeam ?? NO_TEAM);
    } catch (error) {
      console.error('No se han podido guardar las opciones de anotar', error);
    }
  },
};
