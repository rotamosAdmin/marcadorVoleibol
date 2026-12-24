import { describe, expect, it, vi } from 'vitest';
import {
  ACTIVATE_UPDATE,
  registerAppUpdate,
  shouldRegisterServiceWorker,
  type WaitingWorker,
  type WorkerContainer,
  type WorkerRegistration,
} from './app-update';

class FakeWorker extends EventTarget implements WaitingWorker {
  state = 'installing';
  readonly postMessage = vi.fn();
  install() {
    this.state = 'installed';
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget implements WorkerRegistration {
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  readonly update = vi.fn(async () => undefined);
  /** Llega una versión nueva: se instala y queda esperando. */
  arrive() {
    const worker = new FakeWorker();
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
    this.installing = null;
    this.waiting = worker;
    worker.install();
    return worker;
  }
}

class FakeContainer extends EventTarget implements WorkerContainer {
  constructor(
    public controller: unknown,
    readonly registration = new FakeRegistration(),
  ) {
    super();
  }
  readonly register = vi.fn(async () => this.registration);
  changeController() {
    this.dispatchEvent(new Event('controllerchange'));
  }
}

describe('registerAppUpdate', () => {
  it('avisa cuando una versión nueva queda esperando y la activa al pedirlo', async () => {
    const container = new FakeContainer({});
    const onUpdate = vi.fn();
    const reload = vi.fn();
    await registerAppUpdate(container, '/sw.js', onUpdate, reload);
    expect(container.register).toHaveBeenCalledWith('/sw.js');
    expect(onUpdate).not.toHaveBeenCalled();

    const worker = container.registration.arrive();
    expect(onUpdate).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();

    onUpdate.mock.calls[0]![0].apply();
    expect(worker.postMessage).toHaveBeenCalledWith(ACTIVATE_UPDATE);
    // Recarga cuando la versión nueva toma el control, no antes.
    expect(reload).not.toHaveBeenCalled();
    container.changeController();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('avisa de una versión que ya esperaba al abrir la página', async () => {
    const container = new FakeContainer({});
    container.registration.waiting = new FakeWorker();
    const onUpdate = vi.fn();
    await registerAppUpdate(container, '/sw.js', onUpdate, vi.fn());
    expect(onUpdate).toHaveBeenCalledOnce();
  });

  it('la primera instalación no avisa ni recarga', async () => {
    const container = new FakeContainer(null);
    const onUpdate = vi.fn();
    const reload = vi.fn();
    await registerAppUpdate(container, '/sw.js', onUpdate, reload);
    container.registration.arrive();
    // `clients.claim` cambia el control: no es una versión nueva.
    container.controller = {};
    container.changeController();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('avisa una sola vez', async () => {
    const container = new FakeContainer({});
    const onUpdate = vi.fn();
    await registerAppUpdate(container, '/sw.js', onUpdate, vi.fn());
    container.registration.arrive();
    container.registration.arrive();
    expect(onUpdate).toHaveBeenCalledOnce();
  });

  it('busca versiones nuevas cuando se le pide', async () => {
    const container = new FakeContainer({});
    const update = await registerAppUpdate(container, '/sw.js', vi.fn(), vi.fn());
    update.check();
    expect(container.registration.update).toHaveBeenCalledOnce();
  });
});

describe('shouldRegisterServiceWorker', () => {
  it('solo en la web publicada y si el navegador lo admite', () => {
    expect(shouldRegisterServiceWorker({ desktop: false, production: true, supported: true })).toBe(true);
    expect(shouldRegisterServiceWorker({ desktop: true, production: true, supported: true })).toBe(false);
    expect(shouldRegisterServiceWorker({ desktop: false, production: false, supported: true })).toBe(false);
    expect(shouldRegisterServiceWorker({ desktop: false, production: true, supported: false })).toBe(false);
  });
});
