import { element } from '../util/element';

export interface DialogOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** Variante de `components.css`: `button--filled`, `button--destructive`… */
  readonly className?: string;
}

export interface DialogExtras {
  readonly title?: string;
  /** Texto del botón que cancela; «Cancelar» si no se indica. */
  readonly cancelLabel?: string;
  /** Cierra el diálogo, como si se cancelara: por ejemplo, al salir de la pantalla. */
  readonly signal?: AbortSignal;
}

/** Diálogo modal con varias respuestas. Cancelar (o Escape) es la respuesta por defecto. */
export function choiceDialog<T extends string>(
  message: string | readonly Node[],
  options: readonly DialogOption<T>[],
  { title, cancelLabel = 'Cancelar', signal }: DialogExtras = {},
): Promise<T | 'cancel'> {
  const cancel = element('button', { value: 'cancel', autofocus: true, className: 'button button--tinted' }, cancelLabel);
  const buttons = options.map(({ value, label, className = 'button--tinted' }) =>
    element('button', { value, className: `button ${className}` }, label),
  );
  const dialog = element(
    'dialog',
    {},
    element(
      'form',
      { method: 'dialog' },
      ...(title ? [element('h2', {}, title)] : []),
      ...(typeof message === 'string' ? [element('p', {}, message)] : message),
      element('div', { className: 'actions' }, cancel, ...buttons),
    ),
  );
  if (title) dialog.ariaLabel = title;
  document.body.append(dialog);

  return new Promise((resolve) => {
    const close = () => dialog.close();
    signal?.addEventListener('abort', close);
    dialog.addEventListener('close', () => {
      signal?.removeEventListener('abort', close);
      dialog.remove();
      resolve(options.find(({ value }) => value === dialog.returnValue)?.value ?? 'cancel');
    });
    dialog.showModal();
  });
}
