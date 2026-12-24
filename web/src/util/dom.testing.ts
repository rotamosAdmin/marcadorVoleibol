// Utilidades para las pruebas de pantallas con jsdom: diálogos y búsqueda de controles como los ve una persona.

/**
 * jsdom no implementa `<dialog>.showModal()` ni `close()`: se sustituyen por lo que importa a las pantallas
 * (abrir, cerrar y avisar con `close`). Se llama una vez por fichero de pruebas.
 */
export function installDialogs(): void {
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function close(this: HTMLDialogElement, returnValue?: string) {
    if (returnValue !== undefined) this.returnValue = returnValue;
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

/** El texto de una etiqueta sin el de sus controles (un `<select>` lleva el de sus opciones). */
const labelText = (label: Element) =>
  [...label.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE || (node as Element).tagName === 'SPAN')
    .map((node) => node.textContent)
    .join('')
    .trim();

/** El control de una etiqueta, por el texto exacto de ésta. */
export function labelled<T extends HTMLElement = HTMLInputElement>(root: ParentNode, text: string): T {
  const label = [...root.querySelectorAll('label')].find((candidate) => labelText(candidate) === text);
  const control = label?.querySelector<T>('input, select, textarea');
  if (!control) throw new Error(`No hay ningún control con la etiqueta «${text}»`);
  return control;
}

/** El grupo con ese título (`<legend>`). */
export function groupOf(root: ParentNode, title: string): HTMLFieldSetElement {
  const group = [...root.querySelectorAll('fieldset')].find(
    (candidate) => candidate.querySelector(':scope > legend')?.textContent === title,
  );
  if (!group) throw new Error(`No hay ningún grupo «${title}»`);
  return group;
}

/** Un control por su `aria-label`. */
export function named(root: ParentNode, name: string): HTMLInputElement {
  const control = [...root.querySelectorAll<HTMLInputElement>('[aria-label]')].find(
    (candidate) => candidate.getAttribute('aria-label') === name,
  );
  if (!control) throw new Error(`No hay ningún control «${name}»`);
  return control;
}

/** Un botón por su nombre accesible: su `aria-label` o, si no tiene, su texto. */
export function buttonNamed(root: ParentNode, name: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === name,
  );
  if (!found) throw new Error(`No hay ningún botón «${name}»`);
  return found;
}

/** Escribe en un campo como lo hace una persona: cambia el valor y avisa con `input`. */
export function type(control: HTMLInputElement | HTMLSelectElement, value: string): void {
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Marca o desmarca una casilla o un botón de opción con un clic. */
export function setChecked(control: HTMLInputElement, checked: boolean): void {
  if (control.checked !== checked) control.click();
}

/** Envía el formulario, como al pulsar su botón principal. */
export function submit(form: HTMLFormElement): void {
  form.requestSubmit();
}
