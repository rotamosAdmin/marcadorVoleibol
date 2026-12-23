import './styles/fonts.css';
import './styles/tokens.css';
import './styles/reset.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/scoreboard.css';
import './styles/teams.css';
import './styles/timeline.css';
import './styles/design.css';
import './styles/cover.css';
import './styles/video.css';
import './styles/player.css';
import './styles/live.css';
import './styles/follow.css';
import './styles/match-end.css';
import './styles/stats.css';
import './styles/share.css';
import './styles/sponsors.css';
import { startApp } from './app/app';
import { choiceDialog } from './components/choice-dialog';
import { confirmDialog } from './components/confirm-dialog';
import { createCloseGuard } from './services/close-guard';
import { connectDesktop } from './services/desktop';
import { ProjectStore } from './services/project-store';
import { SponsorStore } from './services/sponsor-store';
import { VideoPlayer } from './services/video-player';
import { describeClosing, VideoQueueWatcher, videosStoppedByClosing } from './services/video-queue';
import { DesktopProjectRepository } from './storage/desktop-project-repository';
import { DesktopSettings } from './storage/desktop-settings';
import { IndexedDbLiveMatchRepository } from './storage/live-match-repository';
import { IndexedDbProjectRepository } from './storage/project-repository';
import { IndexedDbSponsorRepository } from './storage/sponsor-repository';
import { browserLiveTheme } from './storage/live-theme';
import { browserShortcuts, desktopShortcuts } from './storage/shortcut-storage';
import { VideoSettings } from './storage/video-settings';

async function start(): Promise<void> {
  const desktop = await connectDesktop();
  const store = new ProjectStore(
    desktop ? new DesktopProjectRepository(desktop) : new IndexedDbProjectRepository(),
  );
  const settings = desktop && (await DesktopSettings.load(desktop));
  const shortcuts = settings ? desktopShortcuts(settings) : browserShortcuts;
  const videos = settings && new VideoSettings(settings);
  const player = desktop && videos ? new VideoPlayer(desktop, videos) : null;
  const queue = desktop ? new VideoQueueWatcher(desktop) : null;
  queue?.start();
  const sponsors = new SponsorStore(new IndexedDbSponsorRepository());
  const live = desktop ? null : new IndexedDbLiveMatchRepository();

  if (desktop) {
    const guard = createCloseGuard(
      store,
      () => confirmDialog('Hay cambios sin guardar. Si cierras, se perderán.', 'Cerrar sin guardar'),
      async () => videosStoppedByClosing(await desktop.videoQueue()),
      async (videos) => {
        const choices = [{ value: 'close', label: 'Cerrar', className: 'button--filled' }] as const;
        return (await choiceDialog(describeClosing(videos), choices, { cancelLabel: 'Seguir' })) === 'close';
      },
      () => desktop.closeWindow(),
    );
    await desktop.onClose(() => void guard());
    // Soltar un archivo en la ventana lo abriría en lugar de la aplicación.
    for (const type of ['dragover', 'drop']) {
      window.addEventListener(type, (event) => event.preventDefault());
    }
  } else {
    // Para que el navegador no borre los proyectos si le falta espacio. Puede negarse.
    void navigator.storage?.persist?.().catch(() => false);
    window.addEventListener('beforeunload', (event) => {
      if (store.state.unsaved) event.preventDefault();
    });
  }

  const root = document.querySelector<HTMLDivElement>('#app');
  const liveTheme = browserLiveTheme;
  if (root) startApp(root, store, { desktop, shortcuts, videos, player, queue, sponsors, live, liveTheme });
}

void start();
