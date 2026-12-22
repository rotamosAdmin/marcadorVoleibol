// @vitest-environment jsdom
import { expect, it } from 'vitest';
import type { Desktop, VideoQueue } from '../services/desktop';
import type { ProjectStore } from '../services/project-store';
import type { SponsorStore } from '../services/sponsor-store';
import type { VideoQueueWatcher } from '../services/video-queue';
import type { AppContext } from './app-context';
import { createDisputedView } from './disputed-view';

const waiting = { id: 'a', state: 'waiting', projectId: 'p', projectName: 'Partido', name: 'Vídeo' };
const withJobs: VideoQueue = { paused: false, jobs: [waiting as never, { ...waiting, id: 'b' } as never] };
const empty: VideoQueue = { paused: false, jobs: [] };

/** La vista de partidos disputados con una cola que se puede cambiar desde la prueba. */
function mount() {
  const listeners = new Set<(queue: VideoQueue) => void>();
  const queue = {
    subscribe(listener: (queue: VideoQueue) => void) {
      listeners.add(listener);
      listener(empty);
      return () => listeners.delete(listener);
    },
  } as unknown as VideoQueueWatcher;
  const context = {
    desktop: { appInfo: () => new Promise(() => {}) } as unknown as Desktop,
    queue,
    sponsors: { list: async () => [] } as unknown as SponsorStore,
    videos: null,
  } as unknown as AppContext;
  const store = { list: async () => [], unreadable: [] } as unknown as ProjectStore;
  const view = createDisputedView(store, new AbortController().signal, context);
  const push = (next: VideoQueue) => listeners.forEach((listener) => listener(next));
  const menu = [...view.querySelectorAll('button')].find((b) => b.textContent === 'Nuevo proyecto')!.parentElement!;
  return { menu, push };
}

it('la fila tiene 3 columnas sin trabajos, 4 con ellos y vuelve a 3 al vaciarse la cola', () => {
  const { menu, push } = mount();
  expect(menu.style.getPropertyValue('--menu-columns')).toBe('3');
  push(withJobs);
  expect(menu.style.getPropertyValue('--menu-columns')).toBe('4');
  push(empty);
  expect(menu.style.getPropertyValue('--menu-columns')).toBe('3');
});
