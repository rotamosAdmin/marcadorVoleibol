// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeVideoDesktop } from '../services/desktop.testing';
import type { Desktop } from '../services/desktop';
import { VideoQueueWatcher } from '../services/video-queue';
import { buttonNamed, installDialogs } from '../util/dom.testing';
import { openQueuePanel } from './queue-panel';

let desktop: FakeVideoDesktop;
let watcher: VideoQueueWatcher;

const panel = () => document.querySelector<HTMLDialogElement>('dialog.queue-panel')!;
const names = (section: string) =>
  [...panel().querySelectorAll(`section[aria-label="${section}"] .queue-job__name`)].map((node) => node.textContent);
const status = () => panel().querySelector('[role="status"]')!.textContent;
const alert = () => panel().querySelector('[role="alert"]')!.textContent;
const action = (name: string) => buttonNamed(panel(), name);
const hasAction = (name: string) =>
  [...panel().querySelectorAll('button')].some((button) => (button.getAttribute('aria-label') ?? button.textContent) === name);
/** Abre el panel y espera a que dibuje lo que hay. */
async function open() {
  openQueuePanel(desktop as unknown as Desktop, watcher);
  await settle();
}
/** Espera a que la cola del escritorio llegue al panel. */
const settle = async () => {
  await watcher.refresh();
  await Promise.resolve();
};
const confirmDialog = () => document.querySelector<HTMLDialogElement>('dialog:not(.queue-panel)')!;
const dialogOpened = () => vi.waitFor(() => expect(confirmDialog()).not.toBeNull());
/** Pulsa un botón de la pregunta: jsdom no cierra un `<form method="dialog">`, así que se cierra con su valor. */
const answer = (label: string) => {
  const dialog = confirmDialog();
  const button = [...dialog.querySelectorAll('button')].find((candidate) => candidate.textContent === label)!;
  dialog.close(button.value);
};

beforeAll(installDialogs);
beforeEach(() => {
  desktop = new FakeVideoDesktop();
  watcher = new VideoQueueWatcher(desktop as unknown as Desktop);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  panel()?.querySelector<HTMLButtonElement>('.queue-panel__header button')?.click();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('Panel de trabajos: lo que muestra', () => {
  it('sin vídeos, lo dice', async () => {
    await open();
    expect(panel().textContent).toContain('No hay vídeos en la cola.');
    expect(panel().open).toBe(true);
  });

  it('reparte los vídeos en marcha, en cola y terminados', async () => {
    const done = desktop.add('uno.mp4');
    desktop.finish(done, 'done');
    desktop.start(desktop.add('dos.mp4'));
    desktop.add('tres.mp4');
    desktop.add('cuatro.mp4');
    await open();
    expect(names('En marcha')).toEqual(['dos.mp4']);
    expect(names('En cola')).toEqual(['tres.mp4', 'cuatro.mp4']);
    expect(names('Terminados')).toEqual(['uno.mp4']);
    expect(panel().textContent).toContain('Codificando: 25 %');
  });

  it('el peso máximo pedido se muestra con su modo', async () => {
    desktop.add('limite.mp4', { limit: { maxBytes: 2_000_000_000, mode: 'slow' } });
    await open();
    expect(panel().textContent).toContain('Peso máximo');
  });

  it('un vídeo que ha fallado dice por qué', async () => {
    desktop.finish(desktop.add('roto.mp4'), 'failed', { error: 'Sin espacio en el disco.' });
    await open();
    expect(panel().textContent).toContain('No se ha podido generar. Sin espacio en el disco.');
  });

  it('al abrirse dos veces, no se duplica', async () => {
    await open();
    openQueuePanel(desktop as unknown as Desktop, watcher);
    expect(document.querySelectorAll('dialog.queue-panel')).toHaveLength(1);
  });

  it('se actualiza cuando cambia la cola y anuncia lo que ocurre', async () => {
    const id = desktop.add('uno.mp4');
    await open();
    expect(names('En cola')).toEqual(['uno.mp4']);
    desktop.start(id);
    await settle();
    expect(names('En marcha')).toEqual(['uno.mp4']);
    expect(status()).toContain('Empieza a generarse «uno.mp4»');
    desktop.finish(id, 'done');
    await settle();
    expect(names('Terminados')).toEqual(['uno.mp4']);
    expect(status()).toContain('Terminado: «uno.mp4»');
  });

  it('el avance se pone al día en su sitio, sin dibujar de nuevo', async () => {
    const id = desktop.add('uno.mp4');
    desktop.start(id, { fraction: 0.1 });
    await open();
    const bar = panel().querySelector('progress')!;
    desktop.start(id, { fraction: 0.6 });
    await settle();
    expect(panel().querySelector('progress')).toBe(bar);
    expect(bar.value).toBe(0.6);
    expect(panel().textContent).toContain('Codificando: 60 %');
  });

  it('con la cola en pausa tras volver a abrir, ofrece reanudar', async () => {
    desktop.paused = true;
    desktop.add('uno.mp4');
    await open();
    expect(panel().textContent).toContain('En pausa');
    action('Reanudar').click();
    await vi.waitFor(() => expect(desktop.paused).toBe(false));
    await vi.waitFor(() => expect(status()).toBe('Cola reanudada.'));
    expect(panel().textContent).not.toContain('En pausa');
  });

  it('cerrar deja de escuchar la cola y quita el panel', async () => {
    await open();
    action('Cerrar').click();
    expect(panel()).toBeNull();
    // Se puede volver a abrir.
    await open();
    expect(panel()).not.toBeNull();
  });
});

describe('Panel de trabajos: poner en cola', () => {
  it('un vídeo pedido al escritorio aparece en cola con su puesto', async () => {
    await open();
    expect(await desktop.enqueueVideo('final.mp4')).toBe(1);
    expect(await desktop.enqueueVideo('final-2.mp4')).toBe(2);
    await settle();
    expect(names('En cola')).toEqual(['final.mp4', 'final-2.mp4']);
  });
});

describe('Panel de trabajos: mover', () => {
  let first = '', second = '', third = '';
  beforeEach(async () => {
    desktop.start(desktop.add('en-marcha.mp4'));
    first = desktop.add('a.mp4');
    second = desktop.add('b.mp4');
    third = desktop.add('c.mp4');
    await open();
  });

  it('solo se ofrece subir a los que tienen alguien delante y bajar a los que tienen alguien detrás', () => {
    expect(hasAction('Subir: a.mp4')).toBe(false);
    expect(hasAction('Bajar: a.mp4')).toBe(true);
    expect(hasAction('Subir: b.mp4')).toBe(true);
    expect(hasAction('Bajar: b.mp4')).toBe(true);
    expect(hasAction('Subir: c.mp4')).toBe(true);
    expect(hasAction('Bajar: c.mp4')).toBe(false);
  });

  it('«Subir» adelanta un puesto y lo anuncia', async () => {
    action('Subir: b.mp4').click();
    await vi.waitFor(() => expect(names('En cola')).toEqual(['b.mp4', 'a.mp4', 'c.mp4']));
    expect(desktop.waitingIds()).toEqual([second, first, third]);
    expect(desktop.calls).toContainEqual(['moveVideo', second, -1]);
    await vi.waitFor(() => expect(status()).toBe('«b.mp4» pasa al puesto 1.'));
  });

  it('«Bajar» retrasa un puesto', async () => {
    action('Bajar: a.mp4').click();
    await vi.waitFor(() => expect(names('En cola')).toEqual(['b.mp4', 'a.mp4', 'c.mp4']));
    expect(status()).toBe('«a.mp4» pasa al puesto 2.');
  });

  it('el primero y el último cambian sus botones al moverse', async () => {
    action('Bajar: a.mp4').click();
    await vi.waitFor(() => expect(names('En cola')[0]).toBe('b.mp4'));
    expect(hasAction('Subir: b.mp4')).toBe(false);
    expect(hasAction('Subir: a.mp4')).toBe(true);
  });

  it('si ya no se puede mover, lo dice y no cambia el orden', async () => {
    // Otro la quita de en medio mientras el panel aún enseña el botón.
    await desktop.removeVideo(first);
    action('Subir: b.mp4').click();
    await vi.waitFor(() => expect(names('En cola')).toEqual(['b.mp4', 'c.mp4']));
    expect(desktop.waitingIds()).toEqual([second, third]);
    await vi.waitFor(() => expect(status()).toBe('«b.mp4» ya no se puede mover.'));
  });

  it('si el escritorio falla, avisa y deja el orden como estaba', async () => {
    desktop.failOnce('moveVideo');
    action('Subir: c.mp4').click();
    await vi.waitFor(() => expect(alert()).toBe('No se ha podido cambiar el orden.'));
    expect(names('En cola')).toEqual(['a.mp4', 'b.mp4', 'c.mp4']);
    // El siguiente intento borra el aviso.
    action('Subir: c.mp4').click();
    await vi.waitFor(() => expect(names('En cola')).toEqual(['a.mp4', 'c.mp4', 'b.mp4']));
    expect(alert()).toBe('');
  });
});

describe('Panel de trabajos: quitar', () => {
  it('«Quitar de la cola» saca al vídeo y lo anuncia', async () => {
    desktop.start(desktop.add('en-marcha.mp4'));
    const waiting = desktop.add('a.mp4');
    desktop.add('b.mp4');
    await open();
    action('Quitar de la cola: a.mp4').click();
    await vi.waitFor(() => expect(names('En cola')).toEqual(['b.mp4']));
    expect(desktop.has(waiting)).toBe(false);
    expect(status()).toContain('Quitado de la cola: «a.mp4»');
  });

  it('quitar el último de la cola deja solo lo demás', async () => {
    desktop.add('a.mp4');
    await open();
    action('Quitar de la cola: a.mp4').click();
    await vi.waitFor(() => expect(panel().textContent).toContain('No hay vídeos en la cola.'));
  });

  it('«Quitar» saca un terminado y «Quitar los terminados» los saca todos', async () => {
    const one = desktop.add('uno.mp4');
    const two = desktop.add('dos.mp4');
    const three = desktop.add('tres.mp4');
    desktop.finish(one, 'done');
    desktop.finish(two, 'failed');
    desktop.finish(three, 'cancelled');
    await open();
    expect(names('Terminados')).toHaveLength(3);
    action('Quitar: uno.mp4').click();
    await vi.waitFor(() => expect(names('Terminados')).toEqual(['tres.mp4', 'dos.mp4']));
    action('Quitar los terminados').click();
    await vi.waitFor(() => expect(panel().textContent).toContain('No hay vídeos en la cola.'));
    expect(desktop.has(two)).toBe(false);
    expect(desktop.has(three)).toBe(false);
  });

  it('si no se puede quitar, avisa y el vídeo sigue', async () => {
    desktop.add('a.mp4');
    await open();
    desktop.failOnce('removeVideo');
    action('Quitar de la cola: a.mp4').click();
    await vi.waitFor(() => expect(alert()).toBe('No se ha podido quitar.'));
    expect(names('En cola')).toEqual(['a.mp4']);
  });

  it('«Abrir carpeta» solo está en los que terminaron bien', async () => {
    const ok = desktop.add('bien.mp4');
    desktop.finish(ok, 'done');
    desktop.finish(desktop.add('mal.mp4'), 'failed');
    await open();
    expect(hasAction('Abrir carpeta: bien.mp4')).toBe(true);
    expect(hasAction('Abrir carpeta: mal.mp4')).toBe(false);
    action('Abrir carpeta: bien.mp4').click();
    await vi.waitFor(() => expect(desktop.opened).toEqual([ok]));
  });

  it('si no se puede abrir la carpeta, avisa', async () => {
    desktop.finish(desktop.add('bien.mp4'), 'done');
    await open();
    desktop.failOnce('openVideoFolder');
    action('Abrir carpeta: bien.mp4').click();
    await vi.waitFor(() => expect(alert()).toBe('No se ha podido abrir la carpeta.'));
  });
});

describe('Panel de trabajos: cancelar', () => {
  let running: string;
  beforeEach(async () => {
    running = desktop.add('en-marcha.mp4');
    desktop.start(running);
    await open();
  });

  it('pregunta antes y, si se confirma, cancela el vídeo', async () => {
    action('Cancelar: en-marcha.mp4').click();
    await dialogOpened();
    expect(confirmDialog().textContent).toContain('¿Cancelar el vídeo «en-marcha.mp4»? Se perderá lo que lleva generado.');
    expect(desktop.calls.some(([call]) => call === 'cancelVideo')).toBe(false);
    answer('Cancelar el vídeo');
    await vi.waitFor(() => expect(desktop.find(running).state).toBe('cancelled'));
    expect(desktop.calls).toContainEqual(['cancelVideo', running]);
    await vi.waitFor(() => expect(names('Terminados')).toEqual(['en-marcha.mp4']));
    expect(status()).toContain('Cancelado: «en-marcha.mp4»');
  });

  it('«Seguir generando» no cancela nada', async () => {
    action('Cancelar: en-marcha.mp4').click();
    await dialogOpened();
    answer('Seguir generando');
    await vi.waitFor(() => expect(confirmDialog()).toBeNull());
    expect(desktop.find(running).state).toBe('running');
    expect(desktop.calls.some(([call]) => call === 'cancelVideo')).toBe(false);
    expect(names('En marcha')).toEqual(['en-marcha.mp4']);
  });

  it('si el escritorio falla al cancelar, avisa y el vídeo sigue en marcha', async () => {
    desktop.failOnce('cancelVideo');
    action('Cancelar: en-marcha.mp4').click();
    await dialogOpened();
    answer('Cancelar el vídeo');
    await vi.waitFor(() => expect(alert()).toBe('No se ha podido cancelar.'));
    expect(desktop.find(running).state).toBe('running');
  });

  it('mientras se cancela, el botón queda desactivado y el avance dice «Cancelando…»', async () => {
    desktop.start(running, { cancelling: true });
    await settle();
    expect((action('Cancelar: en-marcha.mp4')).disabled).toBe(true);
    expect(panel().textContent).toContain('Cancelando…');
  });

  it('cerrar el panel cierra también la pregunta', async () => {
    action('Cancelar: en-marcha.mp4').click();
    await dialogOpened();
    action('Cerrar').click();
    await vi.waitFor(() => expect(confirmDialog()).toBeNull());
    expect(desktop.find(running).state).toBe('running');
  });
});
