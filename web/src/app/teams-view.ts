import { element } from '../util/element';
import { imageIcon } from '../components/icons';
import {
  choice,
  errorMessage,
  listGroup,
  numberInput,
  row,
  segmented,
} from '../components/field';
import { logoPalette } from '../domain/logo-palette';
import { MAX_NAME_LENGTH, MAX_PLAYER_NUMBER, MAX_PLAYERS, playerProblems } from '../domain/presentation';
import type { Player, Team, TeamColors, TeamId } from '../domain/project';
import {
  colorsLookAlike,
  configuredPrimary,
  distinguishTeamColors,
  suggestTeamColors,
} from '../domain/team-color-suggestion';
import { loadLogo, logoPixels } from '../services/logo-loader';
import type { ProjectStore } from '../services/project-store';

/** Caracteres del nombre corto del marcador. */
const MAX_SHORT_NAME = 3;

const COLORS = [
  { key: 'primary', label: 'Principal' },
  { key: 'secondary', label: 'Secundario' },
  { key: 'text', label: 'Texto' },
] as const;

const OTHER: Record<TeamId, TeamId> = { A: 'B', B: 'A' };

interface TeamForm {
  readonly node: HTMLElement;
  /** Pone en los selectores los colores guardados y decide si se ofrece «Tomar colores del escudo». */
  refresh(): void;
  /** «Diferenciar»: cambia sus colores para que no se parezcan a los del otro equipo. */
  differentiate(): void;
}

/** Nombres, colores y escudo de los dos equipos. Cada cambio válido se guarda al momento. */
export function createTeamsView(store: ProjectStore, signal: AbortSignal): HTMLElement {
  const forms = { A: teamForm(store, 'A', signal), B: teamForm(store, 'B', signal) };

  // Aviso de colores parecidos, recalculado en cada cambio (C4).
  const lookAlike = element('p', { className: 'notice', role: 'status' });
  const differentiate = element(
    'button',
    { type: 'button', className: 'button button--tinted' },
    'Diferenciar',
  );
  differentiate.addEventListener('click', () => forms.B.differentiate());
  const check = () => {
    const teams = store.state.project?.teams;
    const alike = !!teams && colorsLookAlike(teams.A.colors.primary, teams.B.colors.primary);
    lookAlike.textContent = alike ? 'Los colores de los equipos se parecen.' : '';
    differentiate.hidden = !alike;
  };

  const unsubscribe = store.subscribe(({ project }) => {
    if (!project) return;
    forms.A.refresh();
    forms.B.refresh();
    check();
  });
  signal.addEventListener('abort', unsubscribe);
  check();

  return element(
    'div',
    { className: 'teams-view' },
    element('div', { className: 'teams-warning' }, lookAlike, differentiate),
    element('div', { className: 'team-forms' }, forms.A.node, forms.B.node),
  );
}

function teamForm(store: ProjectStore, id: TeamId, signal: AbortSignal): TeamForm {
  const team = store.state.project!.teams[id];
  const save = (change: (team: Team) => Partial<Team>) =>
    store.update((project) => {
      const current = project.teams[id];
      return {
        ...project,
        teams: { ...project.teams, [id]: { ...current, ...change(current) } },
      };
    });

  const requiredText = (key: 'name' | 'abbreviation', error: string) => {
    const input = element('input', { value: team[key], autocomplete: 'off', maxLength: MAX_NAME_LENGTH });
    const message = errorMessage(`team-${id}-${key}-error`, input);
    input.addEventListener('input', () => {
      const value = input.value.trim();
      message(value ? '' : error);
      if (value) save(() => ({ [key]: value }));
    });
    return { input, message };
  };

  const name = requiredText('name', 'El nombre es obligatorio; se conserva el anterior.');
  const abbreviation = requiredText(
    'abbreviation',
    'La abreviatura es obligatoria; se conserva la anterior.',
  );

  // Un nombre corto antiguo más largo se conserva entero; al editarlo ya no se puede alargar.
  const shortName = element('input', { value: team.shortName, autocomplete: 'off', maxLength: MAX_SHORT_NAME });
  shortName.addEventListener('input', () => save(() => ({ shortName: shortName.value.trim() })));

  const colors = colorControls(id, () => store.state.project!.teams[id].colors, (next) =>
    save(() => ({ colors: next })),
  );

  /** Los colores que dejó el escudo; «Tomar colores del escudo» solo se ofrece si ya no son estos. */
  let applied: TeamColors | null = null;
  const suggestionFor = (palette: readonly string[]) =>
    suggestTeamColors(palette, configuredPrimary(store.state.project!.teams[OTHER[id]], OTHER[id]));

  /** Aplica la sugerencia del escudo, junto con el escudo si se acaba de cargar. Sin aviso: los colores aparecen y ya está. */
  const suggest = (palette: readonly string[], logo?: Team['logo']) => {
    const suggestion = suggestionFor(palette);
    applied = suggestion?.colors ?? null;
    save(() => ({ ...(logo !== undefined && { logo }), ...(suggestion && { colors: suggestion.colors }) }));
  };

  const logo = logoControls(store, id, signal, {
    loaded: (logo, palette) => suggest(palette, logo),
    removed: () => {
      applied = null;
      save(() => ({ logo: null }));
    },
    take: (palette) => suggest(palette),
    palette: (palette) => {
      colors.showPalette(palette);
      // Al abrir un proyecto con escudo, lo que ofrece el escudo es lo que se compara con los colores.
      if (palette.length > 0 && applied === null) applied = suggestionFor(palette)?.colors ?? null;
    },
    canTake: () => {
      const current = store.state.project!.teams[id].colors;
      return !!applied && COLORS.some(({ key }) => current[key].toLowerCase() !== applied![key].toLowerCase());
    },
  });

  return {
    node: element(
      'form',
      { noValidate: true, onsubmit: (event) => event.preventDefault() },
      element('h3', { className: 'team-title' }, `Equipo ${id}`),
      listGroup(
        'Nombres',
        row('Nombre', name.input, 'aligned'),
        name.message.node,
        row('Abreviatura', abbreviation.input, 'aligned'),
        abbreviation.message.node,
        row('Nombre corto para marcador (opc.)', shortName, 'short'),
      ),
      logo.node,
      colors.node,
      playerControls(id, team.players, (players) => save(() => ({ players }))),
    ),
    refresh: () => {
      colors.refresh();
      logo.refresh();
    },
    differentiate: () => {
      const teams = store.state.project!.teams;
      const previous = teams[id].colors;
      const { colors: next } = distinguishTeamColors(previous, logo.palette(), teams[OTHER[id]].colors.primary);
      save(() => ({ colors: next }));
    },
  };
}

/**
 * «Colores»: los tres selectores; con escudo, su paleta para aplicar un color con un toque al
 * seleccionado (C5).
 */
function colorControls(
  id: TeamId,
  current: () => TeamColors,
  save: (colors: TeamColors) => void,
) {
  const inputs = COLORS.map(({ key, label }) => {
    const input = element('input', { type: 'color', value: current()[key] });
    input.addEventListener('input', () => save({ ...current(), [key]: input.value }));
    return { key, input, row: row(label, input) };
  });

  // A cuál se aplica la paleta: el principal, si no se elige otro.
  const target = segmented<keyof TeamColors>(
    `Color al que se aplica la paleta del equipo ${id}`,
    `palette-target-${id}`,
    COLORS.map(({ key, label }) => [key, label] as const),
    'primary',
  );
  const swatches = element('div', {
    className: 'logo-palette',
    role: 'radiogroup',
    ariaLabel: `Colores sugeridos por el escudo del equipo ${id}`,
  });
  const paletteRow = element(
    'div',
    { className: 'ios-row ios-row--stacked' },
    element('span', { ariaHidden: 'true' }, 'Sugerencias'),
    target.node,
    swatches,
  );
  paletteRow.hidden = true;
  let palette: readonly string[] = [];

  const markSelected = () => {
    const selected = current()[target.value].toLowerCase();
    for (const input of swatches.querySelectorAll('input')) input.checked = input.value === selected;
  };
  target.node.addEventListener('change', markSelected);

  const showPalette = (colors: readonly string[]) => {
    palette = colors;
    paletteRow.hidden = colors.length === 0;
    swatches.replaceChildren(
      ...colors.map((color) => {
        const input = element('input', {
          type: 'radio',
          name: `palette-${id}`,
          value: color,
          ariaLabel: color,
        });
        input.addEventListener('change', () => {
          if (input.checked) save({ ...current(), [target.value]: color });
        });
        const swatch = element('span', { className: 'color-picker__swatch' }, input);
        swatch.style.setProperty('--swatch', color);
        return swatch;
      }),
    );
    markSelected();
  };

  return {
    node: listGroup(
      'Colores',
      ...inputs.map(({ row }) => row),
      paletteRow,
    ),
    refresh: () => {
      const colors = current();
      for (const { key, input } of inputs) input.value = colors[key];
      markSelected();
    },
    showPalette,
    palette: () => palette,
  };
}

interface PlayerRow {
  /** Texto escrito; vacío o inválido hasta que se complete. */
  number: string;
  name: string;
  libero: boolean;
  captain: boolean;
}

/**
 * La alineación. Se edita una copia y solo se guarda cuando la lista es válida:
 * mientras no lo sea se explica por qué y se conserva lo último guardado.
 */
function playerControls(
  id: TeamId,
  saved: readonly Player[],
  save: (players: Player[]) => void,
): HTMLElement {
  let rows: PlayerRow[] = saved.map(({ number, name, libero, captain }) => ({
    number: String(number),
    name,
    libero,
    captain,
  }));
  const list = element('ul', { className: 'players ios-list' });
  const errors = element('ul', { className: 'error', role: 'alert' });
  const add = element(
    'button',
    { type: 'button', className: 'button button--tinted' },
    'Añadir a la alineación',
  );
  const count = element('p', { className: 'ios-group__footer' });

  const parsed = (): Player[] =>
    rows.map(({ number, name, libero, captain }) => ({
      number: number.trim() === '' ? NaN : Number(number),
      name: name.trim(),
      libero,
      captain,
    }));

  /** Dice si la lista vale y, si no, por qué. */
  const check = (): Player[] | null => {
    const players = parsed();
    const problems = playerProblems(players);
    errors.replaceChildren(
      ...(problems.length > 0 ? [...problems, 'Se conserva la última lista válida.'] : []).map(
        (text) => element('li', {}, text),
      ),
    );
    add.disabled = rows.length >= MAX_PLAYERS;
    count.textContent = `${rows.length} de ${MAX_PLAYERS} en la alineación.`;
    return problems.length === 0 ? players : null;
  };

  /** Guarda si la lista vale. */
  const commit = () => {
    const players = check();
    if (players) save(players);
  };

  const render = () => {
    list.replaceChildren(
      ...rows.map((row, index) => {
        const number = numberInput(undefined, 0, MAX_PLAYER_NUMBER);
        number.value = row.number;
        number.ariaLabel = `Dorsal, fila ${index + 1}`;
        number.addEventListener('input', () => {
          row.number = number.value;
          commit();
        });
        const name = element('input', {
          value: row.name,
          autocomplete: 'off',
          maxLength: MAX_NAME_LENGTH,
          ariaLabel: `Nombre, fila ${index + 1}`,
          placeholder: 'Nombre',
        });
        name.addEventListener('input', () => {
          row.name = name.value;
          commit();
        });
        const libero = element('input', { type: 'checkbox', checked: row.libero });
        libero.addEventListener('change', () => {
          row.libero = libero.checked;
          commit();
        });
        const captain = element('input', {
          type: 'checkbox',
          className: 'captain',
          checked: row.captain,
        });
        captain.addEventListener('change', () => {
          // Solo hay una capitanía por equipo: marcar una quita la anterior, sin redibujar la lista.
          for (const other of rows) other.captain = false;
          row.captain = captain.checked;
          for (const box of list.querySelectorAll<HTMLInputElement>('input.captain')) {
            if (box !== captain) box.checked = false;
          }
          commit();
        });
        const move = (label: string, offset: number) => {
          const target = index + offset;
          const button = element(
            'button',
            {
              type: 'button',
              className: 'button button--tinted',
              ariaLabel: `${label} la fila ${index + 1}`,
            },
            offset < 0 ? '↑' : '↓',
          );
          button.disabled = target < 0 || target >= rows.length;
          button.addEventListener('click', () => {
            [rows[index], rows[target]] = [rows[target]!, rows[index]!];
            render();
            commit();
          });
          return button;
        };
        const remove = element(
          'button',
          {
            type: 'button',
            className: 'button button--destructive',
            ariaLabel: `Quitar la fila ${index + 1}`,
          },
          'Quitar',
        );
        remove.addEventListener('click', () => {
          rows = rows.filter((other) => other !== row);
          render();
          commit();
        });
        return element(
          'li',
          { className: 'player-row' },
          number,
          name,
          element(
            'div',
            { className: 'player-actions' },
            choice(captain, 'Capitán/a'),
            choice(libero, 'Líbero'),
            move('Subir', -1),
            move('Bajar', 1),
            remove,
          ),
        );
      }),
    );
  };

  add.addEventListener('click', () => {
    const used = new Set(rows.map(({ number }) => Number(number)));
    let next = 1;
    while (used.has(next) && next < MAX_PLAYER_NUMBER) next++;
    rows.push({ number: String(next), name: '', libero: false, captain: false });
    render();
    commit();
    [...list.querySelectorAll<HTMLInputElement>('input[placeholder="Nombre"]')].at(-1)?.focus();
  });

  render();
  check();
  return element(
    'div',
    { className: 'players-editor ios-group', role: 'group', ariaLabel: `Alineación del equipo ${id}` },
    element('span', { className: 'ios-group__title' }, 'Alineación'),
    // El recuadro blanco es de todo el bloque, no de la lista: se ve igual sin nadie.
    element('div', { className: 'players-card' }, list, count, errors, add),
  );
}

interface LogoActions {
  /** Escudo nuevo, con su paleta. */
  loaded(logo: NonNullable<Team['logo']>, palette: string[]): void;
  removed(): void;
  /** «Tomar colores del escudo». */
  take(palette: string[]): void;
  /** La paleta del escudo actual; vacía sin escudo. */
  palette(palette: string[]): void;
  /** Si los colores ya no son los que dejó el escudo. */
  canTake(): boolean;
}

function logoControls(
  store: ProjectStore,
  id: TeamId,
  signal: AbortSignal,
  actions: LogoActions,
): { node: HTMLElement; palette: () => string[]; refresh: () => void } {
  const preview = element('img', { className: 'logo-preview', alt: `Escudo del equipo ${id}` });
  const none = element('p', { className: 'ios-row muted' }, 'Sin escudo.');
  const input = element('input', {
    type: 'file',
    accept: '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml',
  });
  const error = errorMessage(`team-${id}-logo-error`, input);
  const remove = element(
    'button',
    { type: 'button', className: 'button button--destructive' },
    'Quitar escudo',
  );
  const change = element(
    'button',
    { type: 'button', className: 'button button--tinted' },
    imageIcon(),
    'Cambiar escudo',
  );
  // Con escudo no se enseña el selector de archivos, que diría «ningún archivo» aunque haya uno.
  const picker = element(
    'label',
    { className: 'ios-row ios-row--stacked' },
    element('span', {}, 'Escudo (PNG, JPEG, WebP o SVG, hasta 10 MB)'),
    input,
  );

  const take = element(
    'button',
    { type: 'button', className: 'button button--tinted' },
    'Tomar colores del escudo',
  );

  // La fila entera, para que sin escudo no quede vacía.
  const box = element(
    'div',
    { className: 'logo ios-row' },
    preview,
    element('div', { className: 'logo-actions' }, take, remove, change),
  );
  let palette: string[] = [];
  /** «Tomar colores del escudo» solo se ofrece si se han cambiado los colores que dejó el escudo. */
  const refresh = () => {
    take.hidden = palette.length === 0 || !actions.canTake();
  };
  const setPalette = (colors: string[]) => {
    palette = colors;
    actions.palette(colors);
    refresh();
  };
  let url = '';
  const release = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
  };
  const show = () => {
    const logo = store.state.project!.teams[id].logo;
    release();
    if (logo) {
      url = URL.createObjectURL(new Blob([logo.png], { type: 'image/png' }));
      preview.src = url;
    }
    preview.hidden = !logo;
    none.hidden = !!logo;
    box.hidden = !logo;
    picker.hidden = !!logo;
  };
  signal.addEventListener('abort', release);

  /** Solo cuenta lo último que se ha pedido: una carga lenta no debe pisar lo posterior. */
  let requests = 0;

  // La paleta no se guarda: se saca del PNG del escudo al abrir «Equipos» (C5).
  const saved = store.state.project!.teams[id].logo;
  setPalette([]);
  if (saved) {
    const request = requests;
    logoPixels(saved)
      .then((pixels) => {
        if (!signal.aborted && request === requests) setPalette(logoPalette(pixels));
      })
      .catch((error: unknown) => console.error('No se ha podido sacar la paleta del escudo', error));
  }

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    // Para poder volver a elegir el mismo archivo.
    input.value = '';
    const request = ++requests;
    error('');
    const result = await loadLogo(file);
    // Al salir de la vista puede haber otro proyecto abierto.
    if (signal.aborted || request !== requests) return;
    if (!result.ok) {
      error(`«${file.name}»: ${result.error}`);
      return;
    }
    const colors = logoPalette(result.pixels);
    actions.loaded(result.logo, colors);
    setPalette(colors);
    show();
  });

  take.addEventListener('click', () => actions.take(palette));
  change.addEventListener('click', () => input.click());

  // Los colores se quedan como estaban (C5).
  remove.addEventListener('click', () => {
    requests++;
    error('');
    actions.removed();
    setPalette([]);
    show();
    input.focus();
  });

  show();
  const node = listGroup('Escudo', picker, error.node, box, none);
  return { node, palette: () => palette, refresh };
}
