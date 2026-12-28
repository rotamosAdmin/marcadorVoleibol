import type { PreparedMatch } from '../domain/live-cloud';
import { startPreparedMatch, type LiveMatch, type NewLiveMatch } from '../domain/live-match';
import { HOME_HASH, liveHash } from '../routes/routes';
import type { LiveCloudClient } from '../services/live-cloud-client';
import type { LiveOptionsStorage } from '../storage/live-options';
import type { LiveMatchRepository } from '../storage/repositories';
import { element } from '../util/element';
import { createLiveStartForm } from './live-start-view';
import { INVALID_LINK, NOT_CONNECTED, TAKEN_NOT_SAVED } from './live-take-control';

export interface PreparedStartOptions {
  readonly matchId: string;
  readonly editKey: string;
  readonly prepared: PreparedMatch;
  readonly cloud: LiveCloudClient;
  readonly deviceId: string;
  readonly live: LiveMatchRepository;
  readonly options: LiveOptionsStorage;
  readonly themeToggle: HTMLButtonElement;
  readonly signal: AbortSignal;
  readonly onStarted: (match: LiveMatch) => void;
  /** Otro dispositivo lo ha empezado mientras se rellenaba el formulario. */
  readonly onAlreadyStarted: () => void;
}

/**
 * Un partido creado por la aplicación de un club que nadie ha empezado (D4 de `integrar-con-rotamos`):
 * el formulario de partido nuevo con sus datos. Hasta **Empezar a anotar** no cambia nada en la nube.
 */
export function createPreparedStart({
  matchId,
  editKey,
  prepared,
  cloud,
  deviceId,
  live,
  options,
  themeToggle,
  signal,
  onStarted,
  onAlreadyStarted,
}: PreparedStartOptions): HTMLElement {
  const open = (match: LiveMatch) => {
    if (signal.aborted) return;
    // Sin el secreto en la barra de direcciones: ya está guardado en el dispositivo.
    history.replaceState(null, '', liveHash(matchId));
    onStarted(match);
  };

  const onStart = async (input: NewLiveMatch, progress: (text: string) => void): Promise<string | null> => {
    progress('Conectando…');
    // Se ha podido empezar en otra pestaña de este dispositivo: se sigue desde lo anotado.
    const here = await live.get(matchId);
    if (here) {
      open(here);
      return null;
    }
    const result = await cloud.startMatch(matchId, editKey, deviceId);
    switch (result.kind) {
      case 'taken': {
        const match = startPreparedMatch(matchId, editKey, result.record, input);
        try {
          // Aunque ya se haya salido de la pantalla: el control es de este dispositivo.
          await live.save(match);
        } catch (error) {
          console.error('No se ha podido guardar el partido en el dispositivo', error);
          return TAKEN_NOT_SAVED;
        }
        open(match);
        return null;
      }
      case 'already-started':
        if (!signal.aborted) onAlreadyStarted();
        return null;
      case 'rejected':
        return INVALID_LINK;
      case 'failed':
        return NOT_CONNECTED;
    }
  };

  return element(
    'div',
    { className: 'live-start' },
    element('div', { className: 'live-start__top' }, element('h1', {}, 'Anotar un partido en directo'), themeToggle),
    createLiveStartForm({ options, signal, prepared, onStart }),
    element('a', { className: 'button button--plain', href: HOME_HASH }, '‹ Volver'),
  );
}
