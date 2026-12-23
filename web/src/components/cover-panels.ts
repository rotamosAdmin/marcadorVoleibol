// Las filas del editor de la portada (P6) para el recuadro «Portada»: la plantilla y los apartados
// plegados «Fondo», «Mostrar», «Personalizar elementos» y «Añadir». Cada cambio válido se aplica al
// momento.
import { applyTemplate, COVER_TEMPLATES, defaultElementColor, hasContent } from '../domain/cover';
import {
  addImage,
  removeBackgroundImage,
  addText,
  elementById,
  elementLabel,
  freeBackgroundKey,
  hasText,
  keepsRatio,
  layerEnds,
  moveLayer,
  removeElement,
  resizeBox,
  setStyle,
  setText,
  setVisible,
  setBox,
} from '../domain/cover-edit';
import { setCoverBackground } from '../domain/cover';
import type { Sponsor } from '../domain/sponsor';
import { choiceDialog } from './choice-dialog';
import { activeDesign } from '../domain/designs';
import {
  FONT_FAMILIES,
  type Color,
  type CoverBackground,
  type CoverDesign,
  type CoverElement,
  type CoverTemplate,
  type FontFamily,
  type Project,
} from '../domain/project';
import { loadCoverImage } from '../services/logo-loader';
import { colorPicker } from './color-picker';
import { element } from '../util/element';
import { choice, errorMessage, numberInput, readNumber, row, segmented, segmentedRow } from './field';

export interface PanelContext {
  readonly signal: AbortSignal;
  /** La biblioteca de patrocinadores; `null` si no hay. */
  readonly sponsors: { list(): Promise<Sponsor[]> } | null;
  /** Añade el patrocinador a la portada, y al proyecto si no lo tenía, y devuelve el elemento nuevo. */
  readonly addSponsor: (sponsor: Sponsor) => string;
  readonly project: () => Project;
  /** El diseño que se está editando, con lo que se haya movido y aún no se haya guardado. */
  readonly design: () => CoverDesign;
  /** Aplica un cambio y lo guarda. */
  readonly commit: (change: (design: CoverDesign) => CoverDesign) => void;
  readonly selected: () => string | null;
  readonly select: (id: string | null) => void;
  /** Pasa la ventana de la vista previa a «Portada», para que se vea el elemento elegido. */
  readonly showCover: () => void;
  /** Abre «Patrocinadores» del proyecto, cuando la biblioteca está vacía (D6). */
  readonly openSponsors: () => void;
}

const TEMPLATE_NAMES: Record<CoverTemplate, string> = {
  classic: 'Clásica',
  versus: 'Cara a cara',
  'lower-third': 'Franja inferior',
};

type BackgroundKind = CoverBackground['kind'];
const BACKGROUND_NAMES: Record<BackgroundKind, string> = {
  color: 'Color',
  gradient: 'Degradado',
  image: 'Imagen',
  transparent: 'Primer fotograma',
};

const ALIGNMENTS = [
  ['start', 'Izquierda'],
  ['middle', 'Centro'],
  ['end', 'Derecha'],
] as const;

const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml';

const round = (value: number) => Math.round(value * 10) / 10;

function fold(title: string, ...content: HTMLElement[]): HTMLDetailsElement {
  return element(
    'details',
    { className: 'cover-panel' },
    element('summary', {}, title),
    element('div', { className: 'cover-panel__body' }, ...content),
  );
}

function list(...rows: HTMLElement[]): HTMLElement {
  return element('div', { className: 'ios-list' }, ...rows);
}

let fields = 0;

function numberField(
  label: string,
  [min, max]: readonly [number, number],
  apply: (value: number) => void,
  step = '1',
) {
  const input = numberInput(undefined, min, max);
  input.step = step;
  input.inputMode = 'decimal';
  const error = errorMessage(`cover-field-${++fields}-error`, input);
  input.addEventListener('input', () => {
    const typed = readNumber(input);
    const valid = Number.isFinite(typed) && typed >= min && typed <= max;
    error(valid ? '' : `Entre ${min} y ${max}.`);
    if (valid) apply(typed);
  });
  return {
    node: element('div', {}, row(label, input, 'short'), error.node),
    /** No pisa lo que se está escribiendo. */
    set(value: number) {
      if (document.activeElement === input) return;
      input.value = String(round(value));
      error('');
    },
  };
}

function colorField(label: string, signal: AbortSignal, apply: (color: Color) => void) {
  const button = element(
    'button',
    { type: 'button', className: 'color-button', ariaLabel: label, ariaHasPopup: 'dialog' },
    element('span', { className: 'color-picker__chip', ariaHidden: 'true' }),
  );
  let value: Color = '#000000';
  button.addEventListener('click', () => {
    void colorPicker(value, label, signal).then((color) => {
      if (color !== null) apply(color);
    });
  });
  return {
    node: row(label, button),
    set(color: Color) {
      value = color;
      button.style.setProperty('--swatch', color);
    },
  };
}

function textButton(label: string, className = 'button button--tinted'): HTMLButtonElement {
  return element('button', { type: 'button', className }, label);
}

function selectField<T extends string>(
  label: string,
  options: readonly (readonly [T, string])[],
  className?: string,
) {
  const select = element(
    'select',
    className === undefined ? {} : { className },
    ...options.map(([value, text]) => element('option', { value }, text)),
  );
  return { node: row(label, select), select };
}

export function createCoverPanels(context: PanelContext) {
  const { signal, project, commit } = context;
  const data = () => ({ match: project().match, teams: project().teams });
  const labelOf = (item: Pick<CoverElement, 'id' | 'kind' | 'text'>) => elementLabel(item, project().teams);

  // --- Plantilla ---

  const template = selectField(
    'Plantilla',
    COVER_TEMPLATES.map((name) => [name, TEMPLATE_NAMES[name]] as const),
    'select--outlined',
  );
  template.select.addEventListener('change', () => {
    const chosen = template.select.value as CoverTemplate;
    commit((design) => applyTemplate(design, chosen, data()));
  });
  const reset = textButton('Restablecer');
  reset.addEventListener('click', () => commit((design) => applyTemplate(design, design.template, data())));
  // «Restablecer» va en la fila de «Plantilla», tras el desplegable.
  template.node.append(reset);
  const templateRows = [template.node];

  // --- Fondo ---

  const backgroundKind = selectField(
    'Fondo',
    (Object.keys(BACKGROUND_NAMES) as BackgroundKind[]).map((kind) => [kind, BACKGROUND_NAMES[kind]] as const),
  );
  /** Se ha elegido «Imagen» y aún no se ha cargado ninguna. */
  let waitingForImage = false;
  const designColors = () => activeDesign(project()).colors;
  const setBackground = (background: CoverBackground) => {
    waitingForImage = false;
    commit((design) => setCoverBackground(design, background));
  };
  backgroundKind.select.addEventListener('change', () => {
    const kind = backgroundKind.select.value as BackgroundKind;
    const colors = designColors();
    waitingForImage = kind === 'image' && context.design().background.kind !== 'image';
    switch (kind) {
      case 'color':
        return setBackground({ kind });
      case 'transparent':
        return setBackground({ kind });
      case 'gradient':
        return setBackground({ kind, from: colors.background, to: colors.primary, angle: 90 });
      case 'image':
        // Hasta que se elija el archivo no hay nada que cambiar.
        if (!waitingForImage) return;
        return sync();
    }
  });

  const flat = colorField('Color de fondo', signal, (color) => setBackground({ kind: 'color', color }));
  const useDesignColor = textButton('Color del diseño');
  useDesignColor.addEventListener('click', () => setBackground({ kind: 'color' }));
  const colorGroup = element('div', {}, flat.node, element('div', { className: 'ios-row actions' }, useDesignColor));

  const gradientOf = (design: CoverDesign) => {
    const { background } = design;
    if (background.kind !== 'gradient') throw new Error('El fondo no es un degradado.');
    return background;
  };
  const from = colorField('Desde', signal, (color) =>
    commit((design) => setCoverBackground(design, { ...gradientOf(design), from: color })),
  );
  const to = colorField('Hasta', signal, (color) =>
    commit((design) => setCoverBackground(design, { ...gradientOf(design), to: color })),
  );
  const angle = numberField('Dirección (grados)', [0, 360], (value) =>
    commit((design) => setCoverBackground(design, { ...gradientOf(design), angle: value })),
  );
  const gradientGroup = element('div', {}, from.node, to.node, angle.node);

  const fit = segmented(
    'Ajuste de la imagen',
    'cover-background-fit',
    [
      ['cover', 'Recortada'],
      ['contain', 'Entera'],
    ],
    'cover',
  );
  fit.node.addEventListener('change', () =>
    commit((design) => {
      const { background } = design;
      return background.kind === 'image' ? setCoverBackground(design, { ...background, fit: fit.value }) : design;
    }),
  );
  const fitRow = segmentedRow('Imagen', fit);
  const backgroundFile = element('input', { type: 'file', accept: IMAGE_TYPES, hidden: true });
  const backgroundError = element('p', { className: 'error', role: 'alert' });
  const chooseBackground = textButton('Elegir imagen…');
  chooseBackground.addEventListener('click', () => backgroundFile.click());
  const changeBackground = textButton('Cambiar imagen…');
  changeBackground.addEventListener('click', () => backgroundFile.click());
  const removeBackground = textButton('Eliminar imagen', 'button button--destructive');
  removeBackground.addEventListener('click', () => {
    backgroundError.textContent = '';
    // Sigue en «Imagen», a la espera de otra, como al elegirla antes de cargar el archivo.
    waitingForImage = true;
    commit(removeBackgroundImage);
  });
  backgroundFile.addEventListener('change', async () => {
    const file = backgroundFile.files?.[0];
    backgroundFile.value = '';
    if (!file) return;
    const result = await loadCoverImage(file);
    if (signal.aborted) return;
    backgroundError.textContent = result.ok ? '' : result.error;
    if (!result.ok) return;
    const { image } = result;
    waitingForImage = false;
    commit((design) => {
      const key = freeBackgroundKey(design);
      const previous = design.background;
      return setCoverBackground(
        { ...design, images: { ...design.images, [key]: image } },
        { kind: 'image', image: key, fit: previous.kind === 'image' ? previous.fit : 'cover' },
      );
    });
  });
  const imageGroup = element(
    'div',
    {},
    element('div', { className: 'ios-row actions' }, chooseBackground, changeBackground, removeBackground, backgroundFile),
    fitRow,
    backgroundError,
  );

  const veilColor = colorField('Color del velo', signal, (color) =>
    commit((design) => ({ ...design, veil: { ...design.veil, color } })),
  );
  const veilOpacity = numberField('Opacidad del velo (%)', [0, 100], (value) =>
    commit((design) => ({ ...design, veil: { ...design.veil, opacity: value / 100 } })),
  );
  const backgroundPanel = fold(
    'Fondo',
    list(backgroundKind.node, colorGroup, gradientGroup, imageGroup, veilColor.node, veilOpacity.node),
  );

  // --- Mostrar ---

  const shownList = element('div', { className: 'ios-list' });
  let shownIds = '';
  const syncShown = (design: CoverDesign) => {
    const key = design.elements.map(({ id, kind, text }) => `${id}\n${kind}\n${text ?? ''}`).join('\n\n');
    if (key !== shownIds) {
      shownIds = key;
      shownList.replaceChildren(
        ...design.elements.map((item) => {
          const input = element('input', { type: 'checkbox', checked: item.visible });
          input.dataset['id'] = item.id;
          input.addEventListener('change', () =>
            commit((current) => setVisible(current, item.id, input.checked)),
          );
          const node = choice(input, labelOf(item));
          node.classList.add('ios-row');
          return node;
        }),
      );
    }
    for (const input of shownList.querySelectorAll('input')) {
      const item = elementById(design, input.dataset['id']!);
      if (item) input.checked = item.visible;
    }
  };
  const shownPanel = fold('Mostrar', shownList);

  // --- Personalizar elementos ---

  const picker = selectField('Elemento', [['', 'Ninguno']]);
  let pickerKey = '';
  picker.select.addEventListener('change', () => {
    const id = picker.select.value || null;
    context.select(id);
    if (id) context.showCover();
  });

  const text = element('input', { autocomplete: 'off' });
  const textRow = row('Texto', text);
  text.addEventListener('input', () => {
    const id = context.selected();
    if (id) commit((design) => setText(design, id, text.value));
  });

  const resize = (size: { width?: number; height?: number }) => {
    const id = context.selected();
    if (!id) return;
    commit((design) => {
      const item = elementById(design, id);
      return item ? setBox(design, id, resizeBox(item.box, size, keepsRatio(item))) : design;
    });
  };
  const width = numberField('Ancho (%)', [1, 100], (value) => resize({ width: value }), '0.5');
  const height = numberField('Alto (%)', [1, 100], (value) => resize({ height: value }), '0.5');

  const align = segmented('Alineación', 'cover-element-align', ALIGNMENTS, 'middle');
  align.node.addEventListener('change', () => {
    const id = context.selected();
    if (id) commit((design) => setStyle(design, id, { align: align.value }));
  });
  const alignRow = segmentedRow('Alineación', align);

  const color = colorField('Color', signal, (picked) => {
    const id = context.selected();
    if (id) commit((design) => setStyle(design, id, { color: picked }));
  });
  const opacity = numberField('Opacidad (%)', [0, 100], (value) => {
    const id = context.selected();
    if (id) commit((design) => setStyle(design, id, { opacity: value >= 100 ? undefined : value / 100 }));
  });
  const font = selectField<FontFamily | ''>('Tipografía', [
    ['', 'La del diseño'],
    ...FONT_FAMILIES.map((family) => [family, family] as const),
  ]);
  font.select.addEventListener('change', () => {
    const id = context.selected();
    if (id) commit((design) => setStyle(design, id, { fontFamily: (font.select.value || undefined) as FontFamily | undefined }));
  });

  const front = textButton('Traer delante');
  front.addEventListener('click', () => {
    const id = context.selected();
    if (id) commit((design) => moveLayer(design, id, 'front'));
  });
  const back = textButton('Enviar atrás');
  back.addEventListener('click', () => {
    const id = context.selected();
    if (id) commit((design) => moveLayer(design, id, 'back'));
  });
  const remove = textButton('Quitar', 'button button--destructive');
  remove.addEventListener('click', () => {
    const id = context.selected();
    if (!id) return;
    commit((design) => removeElement(design, id));
    context.select(null);
  });

  const selectedBody = list(
    textRow,
    width.node,
    height.node,
    alignRow,
    color.node,
    opacity.node,
    font.node,
    element('div', { className: 'ios-row actions' }, front, back, remove),
  );
  const nothing = element('p', { className: 'muted cover-panel__empty' }, 'Elige un elemento en la vista previa o en la lista.');
  const selectedPanel = fold('Personalizar elementos', list(picker.node), nothing, selectedBody);

  // --- Añadir ---

  const addTextButton = textButton('Añadir texto');
  addTextButton.addEventListener('click', () => {
    let added = '';
    commit((design) => {
      const result = addText(design);
      added = result.id;
      return result.design;
    });
    context.select(added);
  });
  const imageFile = element('input', { type: 'file', accept: IMAGE_TYPES, hidden: true });
  const addImageButton = textButton('Añadir imagen…');
  addImageButton.addEventListener('click', () => imageFile.click());
  const addError = element('p', { className: 'error', role: 'alert' });
  imageFile.addEventListener('change', async () => {
    const file = imageFile.files?.[0];
    imageFile.value = '';
    if (!file) return;
    const result = await loadCoverImage(file);
    if (signal.aborted) return;
    addError.textContent = result.ok ? '' : result.error;
    if (!result.ok) return;
    let added = '';
    commit((design) => {
      const next = addImage(design, result.image);
      added = next.id;
      return next.design;
    });
    context.select(added);
  });
  const addSponsorButton = textButton('Añadir patrocinador…');
  addSponsorButton.hidden = context.sponsors === null;
  addSponsorButton.addEventListener('click', async () => {
    if (!context.sponsors) return;
    addError.textContent = '';
    let library: Sponsor[];
    try {
      library = await context.sponsors.list();
    } catch (cause) {
      console.error('No se ha podido leer la biblioteca de patrocinadores', cause);
      addError.textContent = 'No se ha podido leer la biblioteca de patrocinadores.';
      return;
    }
    if (signal.aborted) return;
    if (library.length === 0) return context.openSponsors();
    const chosen = await choiceDialog(
      'Elige el patrocinador que quieres poner en la portada.',
      library.map(({ id, name }) => ({ value: id, label: name })),
      { title: 'Añadir patrocinador', signal },
    );
    const sponsor = library.find(({ id }) => id === chosen);
    if (sponsor && !signal.aborted) context.select(context.addSponsor(sponsor));
  });
  const addPanel = fold(
    'Añadir',
    list(element('div', { className: 'ios-row actions' }, addTextButton, addImageButton, addSponsorButton, imageFile)),
    addError,
  );

  // --- Poner al día ---

  function sync() {
    const design = context.design();
    const { colors } = activeDesign(project());

    template.select.value = design.template;

    const { background } = design;
    backgroundKind.select.value = waitingForImage && background.kind !== 'image' ? 'image' : background.kind;
    const shownKind = backgroundKind.select.value as BackgroundKind;
    colorGroup.hidden = shownKind !== 'color';
    gradientGroup.hidden = shownKind !== 'gradient';
    imageGroup.hidden = shownKind !== 'image';
    const hasImage = background.kind === 'image';
    chooseBackground.hidden = hasImage;
    changeBackground.hidden = !hasImage;
    removeBackground.hidden = !hasImage;
    fitRow.hidden = !hasImage;
    flat.set(background.kind === 'color' ? (background.color ?? colors.background) : colors.background);
    useDesignColor.hidden = !(background.kind === 'color' && background.color !== undefined);
    if (background.kind === 'gradient') {
      from.set(background.from);
      to.set(background.to);
      angle.set(background.angle);
    }
    if (background.kind === 'image') fit.value = background.fit;
    veilColor.set(design.veil.color);
    veilOpacity.set(design.veil.opacity * 100);

    syncShown(design);
    const teams = project().teams;
    for (const input of shownList.querySelectorAll('input')) {
      const item = elementById(design, input.dataset['id']!);
      const empty = item && !hasContent(item, data(), design.images);
      const label = input.closest('label')?.querySelector('span');
      if (item && label) label.textContent = labelOf(item) + (empty ? ' (sin dato)' : '');
    }

    const selected = context.selected();
    const chosen = selected ? elementById(design, selected) : undefined;
    // Solo se rehace si cambia la lista: así no se cierra el desplegable al arrastrar.
    const names = design.elements.map((item) => [item.id, elementLabel(item, teams)] as const);
    const key = JSON.stringify(names);
    if (key !== pickerKey) {
      pickerKey = key;
      picker.select.replaceChildren(
        element('option', { value: '' }, 'Ninguno'),
        ...names.map(([value, name]) => element('option', { value }, name)),
      );
    }
    picker.select.value = chosen?.id ?? '';
    nothing.hidden = chosen !== undefined;
    selectedBody.hidden = chosen === undefined;
    if (!chosen) return;

    textRow.hidden = chosen.kind !== 'text';
    if (chosen.kind === 'text' && document.activeElement !== text) text.value = chosen.text ?? '';
    width.set(chosen.box.width);
    height.set(chosen.box.height);
    const texty = hasText(chosen);
    alignRow.hidden = !texty;
    font.node.hidden = !texty;
    color.node.hidden = chosen.kind === 'image' || chosen.kind === 'logo-A' || chosen.kind === 'logo-B';
    align.value = chosen.style.align ?? 'middle';
    color.set(chosen.style.color ?? defaultElementColor(chosen.kind, activeDesign(project())));
    opacity.set((chosen.style.opacity ?? 1) * 100);
    font.select.value = chosen.style.fontFamily ?? '';
    const ends = layerEnds(design, chosen.id);
    front.disabled = ends.front;
    back.disabled = ends.back;
  }

  return {
    nodes: [...templateRows, backgroundPanel, shownPanel, selectedPanel, addPanel],
    /** Abre el panel del elemento al seleccionarlo desde la vista previa. */
    openSelected: () => {
      selectedPanel.open = true;
    },
    sync,
  };
}
