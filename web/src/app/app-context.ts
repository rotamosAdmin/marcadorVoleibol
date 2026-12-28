import type { Desktop } from '../services/desktop';
import type { InstallPrompt } from '../services/install-prompt';
import type { SponsorStore } from '../services/sponsor-store';
import type { VideoPlayer } from '../services/video-player';
import type { VideoQueueWatcher } from '../services/video-queue';
import type { LiveOptionsStorage } from '../storage/live-options';
import type { LiveThemeStorage } from '../storage/live-theme';
import type { LiveMatchRepository } from '../storage/repositories';
import type { ShortcutStorage } from '../storage/shortcut-storage';
import type { VideoSettings } from '../storage/video-settings';

/** Lo que cambia según dónde se ejecute la interfaz. */
export interface AppContext {
  /** `null` en un navegador. */
  readonly desktop: Desktop | null;
  readonly shortcuts: ShortcutStorage;
  /** `null` en un navegador. */
  readonly videos: VideoSettings | null;
  /** `null` en un navegador. */
  readonly player: VideoPlayer | null;
  /** La cola de vídeos, consultada una sola vez para toda la interfaz. `null` en un navegador. */
  readonly queue: VideoQueueWatcher | null;
  /** La biblioteca de patrocinadores: la misma en la web y en el ejecutable. */
  readonly sponsors: SponsorStore;
  /** Partidos anotados en directo en este dispositivo. `null` en el ejecutable: ahí no se anota. */
  readonly live: LiveMatchRepository | null;
  /** Instalar la web como aplicación. `null` en el ejecutable. */
  readonly install: InstallPrompt | null;
  /** El tema de anotar y seguir. */
  readonly liveTheme: LiveThemeStorage;
  /** Lo que se muestra al anotar. */
  readonly liveOptions: LiveOptionsStorage;
}
