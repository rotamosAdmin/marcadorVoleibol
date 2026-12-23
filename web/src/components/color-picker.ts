// Selector de color propio con estilo iOS (D6 de `ajustes-anotar-y-color`): sustituye al del sistema,
// que la web no puede cambiar, al empezar un partido y en sus ajustes.
import type { Color } from '../domain/project';
import { hexToHsv, hsvToHex, parseHex, type Hsv } from '../domain/hsv-color';
import { element } from '../util/element';
import { paletteIcon } from './icons';

/** Las muestras, en el orden de la rejilla; el rojo y el azul son los colores de partida. */
const COLOR_SWATCHES: readonly { readonly name: string; readonly value: Color }[] = [
  { name: 'Blanco', value: '#ffffff' },
  { name: 'Negro', value: '#000000' },
  { name: 'Amarillo', value: '#facc15' },
  { name: 'Rojo', value: '#b91c1c' },
  { name: 'Azul', value: '#1d4ed8' },
  { name: 'Verde', value: '#16a34a' },
  { name: 'Naranja', value: '#f97316' },
  { name: 'Morado', value: '#7c3aed' },
  { name: 'Rosa', value: '#ec4899' },
  { name: 'Granate', value: '#7f1d1d' },
  { name: 'Azul marino', value: '#1e3a8a' },
  { name: 'Gris', value: '#6b7280' },
];

/** «Cancelar» a la izquierda, en rojo, y «Establecer» a la derecha, relleno y con sombra. */
function actions(): { node: HTMLElement; cancel: HTMLButtonElement; set: HTMLButtonElement } {
  const cancel = element('button', { type: 'button', className: 'button button--destructive' }, 'Cancelar');
  const set = element('button', { type: 'submit', className: 'button button--filled color-picker__set' }, 'Establecer');
  return { node: element('div', { className: 'actions' }, cancel, set), cancel, set };
}

/** Una hoja modal: `onSet` da el resultado al enviarla; cancelar, Escape o `signal` la cierran sin él. */
function openSheet<T>(
  className: string,
  label: string,
  signal: AbortSignal,
  build: (finish: (value: T) => void, set: HTMLButtonElement) => { content: HTMLElement[]; set: () => T | null },
): Promise<T | null> {
  const buttons = actions();
  let result: T | null = null;
  const dialog = element('dialog', { className: `color-picker ${className}`, ariaLabel: label });
  const close = () => dialog.close();
  const finish = (value: T) => {
    result = value;
    close();
  };
  const { content, set } = build(finish, buttons.set);
  const form = element('form', { noValidate: true }, ...content, buttons.node);
  dialog.append(form);
  document.body.append(dialog);
  buttons.cancel.addEventListener('click', close);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = set();
    if (value !== null) finish(value);
  });

  return new Promise((resolve) => {
    signal.addEventListener('abort', close);
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      dialog.remove();
      resolve(result);
    });
    dialog.showModal();
  });
}

/** El color elegido para `current`, o `null` si se cancela. `title` es el de la hoja: «Color del local». */
export function colorPicker(current: Color, title: string, signal: AbortSignal): Promise<Color | null> {
  return openSheet<Color>('color-picker--main', title, signal, (finish) => {
    let selected = parseHex(current) ?? '#000000';
    let custom = selected;

    const radios = COLOR_SWATCHES.map(({ name, value }) =>
      element('input', { type: 'radio', name: 'color-swatch', value, ariaLabel: name, checked: value === selected }),
    );
    const grid = element(
      'div',
      { className: 'color-picker__grid', role: 'radiogroup', ariaLabel: 'Muestras' },
      ...radios.map((radio) => {
        const swatch = element('label', { className: 'color-picker__swatch' }, radio);
        swatch.style.setProperty('--swatch', radio.value);
        return swatch;
      }),
    );

    const customSwatch = element('span', { className: 'color-picker__chip', ariaHidden: 'true' });
    const customRow = element(
      'button',
      { type: 'button', className: 'color-picker__custom' },
      element('span', {}, 'Color personalizado'),
      customSwatch,
    );
    const showCustom = () => {
      customSwatch.style.setProperty('--swatch', custom);
      customRow.ariaPressed = String(!radios.some((radio) => radio.checked));
    };
    showCustom();

    grid.addEventListener('change', () => {
      const checked = radios.find((radio) => radio.checked);
      if (checked) selected = checked.value;
      showCustom();
    });

    // En la ventana personalizada, «Establecer» pone el color al equipo; «Cancelar» vuelve aquí.
    const openCustom = () => {
      void customDialog(custom, signal).then((color) => {
        if (color === null) return;
        custom = color;
        finish(color);
      });
    };
    customRow.addEventListener('click', openCustom);
    const customize = element(
      'button',
      { type: 'button', className: 'button button--tinted color-picker__customize' },
      paletteIcon(),
      'Personalizar',
    );
    customize.addEventListener('click', openCustom);

    return {
      content: [
        // El foco empieza en el título: no marca ninguna muestra como recién tocada.
        element('h2', { tabIndex: -1, autofocus: true }, title),
        grid,
        customize,
        element('hr', { className: 'color-picker__rule' }),
        customRow,
      ],
      set: () => selected,
    };
  });
}

/** Ventana de color personalizado: área de saturación y brillo, tono y valor hexadecimal. */
function customDialog(initial: Color, signal: AbortSignal): Promise<Color | null> {
  return openSheet<Color>('color-picker--custom', 'Color personalizado', signal, (_finish, set) => {
    let hex = initial;
    let hsv: Hsv = hexToHsv(initial);

    const thumb = element('span', { className: 'color-picker__thumb' });
    const area = element(
      'div',
      { className: 'color-picker__area', role: 'slider', tabIndex: 0, ariaLabel: 'Saturación y brillo' },
      thumb,
    );
    const hue = element('input', {
      type: 'range',
      min: '0',
      max: '359',
      step: '1',
      className: 'color-picker__hue',
      ariaLabel: 'Tono',
    });
    const preview = element('span', { className: 'color-picker__chip color-picker__preview', ariaHidden: 'true' });
    const field = element('input', {
      className: 'color-picker__hex',
      autocomplete: 'off',
      spellcheck: false,
      maxLength: 7,
      ariaLabel: 'Hex',
    });
    field.setAttribute('autocapitalize', 'characters');

    /** Pinta el área, el deslizador y la muestra; `writeField` escribe también el valor. */
    const show = (writeField: boolean) => {
      area.style.setProperty('--hue', hsvToHex({ h: hsv.h, s: 1, v: 1 }));
      thumb.style.left = `${hsv.s * 100}%`;
      thumb.style.top = `${(1 - hsv.v) * 100}%`;
      thumb.style.setProperty('--swatch', hex);
      preview.style.setProperty('--swatch', hex);
      area.ariaValueText = `Saturación ${Math.round(hsv.s * 100)} %, brillo ${Math.round(hsv.v * 100)} %`;
      area.ariaValueNow = String(Math.round(hsv.s * 100));
      hue.value = String(Math.round(hsv.h) % 360);
      if (writeField) field.value = hex.toUpperCase();
      field.ariaInvalid = 'false';
      set.disabled = false;
    };
    const move = (next: Hsv) => {
      hsv = { h: next.h, s: Math.min(1, Math.max(0, next.s)), v: Math.min(1, Math.max(0, next.v)) };
      hex = hsvToHex(hsv);
      show(true);
    };

    const fromPointer = (event: PointerEvent) => {
      const box = area.getBoundingClientRect();
      move({ h: hsv.h, s: (event.clientX - box.left) / box.width, v: 1 - (event.clientY - box.top) / box.height });
    };
    area.addEventListener('pointerdown', (event) => {
      area.setPointerCapture(event.pointerId);
      area.focus();
      fromPointer(event);
    });
    area.addEventListener('pointermove', (event) => {
      if (area.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    area.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 0.1 : 0.01;
      const deltas: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
        PageUp: [0, 0.1],
        PageDown: [0, -0.1],
        Home: [-1, 0],
        End: [1, 0],
      };
      const delta = deltas[event.key];
      if (!delta) return;
      event.preventDefault();
      move({ h: hsv.h, s: hsv.s + delta[0], v: hsv.v + delta[1] });
    });
    hue.addEventListener('input', () => move({ ...hsv, h: Number(hue.value) }));
    field.addEventListener('input', () => {
      const parsed = parseHex(field.value);
      if (parsed === null) {
        field.ariaInvalid = 'true';
        set.disabled = true;
        return;
      }
      hex = parsed;
      // Con un gris, el tono no cambia: así no salta el deslizador.
      const next = hexToHsv(parsed);
      hsv = next.s === 0 || next.v === 0 ? { ...next, h: hsv.h } : next;
      show(false);
    });
    show(true);

    return {
      content: [
        element('h2', {}, 'Color personalizado'),
        area,
        hue,
        element(
          'div',
          { className: 'color-picker__value' },
          preview,
          element('label', { className: 'color-picker__hex-label' }, element('span', {}, 'Hex'), field),
        ),
      ],
      set: () => (parseHex(field.value) === null ? null : hex),
    };
  });
}

/**
 * Muestra redonda del color de un equipo que abre el selector; un campo oculto con `name` lleva el
 * valor en un formulario.
 */
export function colorButton(
  value: Color,
  title: string,
  signal: AbortSignal,
  name?: string,
): { readonly button: HTMLButtonElement; readonly input: HTMLInputElement; readonly value: () => Color } {
  const input = element('input', { type: 'hidden', value, ...(name ? { name } : {}) });
  const button = element(
    'button',
    { type: 'button', className: 'color-button', ariaLabel: title, ariaHasPopup: 'dialog' },
    element('span', { className: 'color-picker__chip', ariaHidden: 'true' }),
  );
  const paint = () => button.style.setProperty('--swatch', input.value);
  paint();
  button.addEventListener('click', () => {
    void colorPicker(input.value, title, signal).then((color) => {
      if (color === null) return;
      input.value = color;
      paint();
    });
  });
  return { button, input, value: () => input.value };
}
