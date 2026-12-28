import { colorButton } from '../components/color-picker';
import { element } from '../util/element';
import { choice, listGroup, row, segmented, segmentedRow } from '../components/field';
import { createStartedMatch } from '../components/started-match';
import { withPlayAllSets } from '../domain/create-project';
import type { PreparedMatch } from '../domain/live-cloud';
import { createLiveMatch, DEFAULT_TEAM_NAMES, defaultLiveRules, matchStart, type NewLiveMatch } from '../domain/live-match';
import type { BestOf, MatchRules, TeamId } from '../domain/project';
import { parseBestOf } from '../domain/volleyball-rules';
import { requestPersistentStorage } from '../services/persistent-storage';
import type { LiveOptionsStorage } from '../storage/live-options';
import type { LiveMatchRepository } from '../storage/repositories';
import { createLiveMatchList } from './live-match-list';
import { HOME_HASH, liveHash } from '../routes/routes';

const DEFAULT_COLORS = { A: '#1d4ed8', B: '#b91c1c' } as const;

export interface LiveStartFormOptions {
  readonly options: LiveOptionsStorage;
  readonly signal: AbortSignal;
  /** Lo que ya sale puesto, si el partido lo ha preparado un club. */
  readonly prepared?: PreparedMatch;
  /**
   * Empieza el partido con lo elegido. Devuelve por qué no se ha podido, para mostrarlo y dejar
   * reintentar, o `null` si se ha cambiado de pantalla. `progress` muestra un texto mientras tanto.
   */
  readonly onStart: (input: NewLiveMatch, progress: (text: string) => void) => Promise<string | null>;
}

/**
 * Datos para empezar a anotar: nombres (opcionales), colores, al mejor de 3, de 5 o amistoso, quién saca (L1), de quién se
 * lleva la rotación y, si el partido ya ha empezado, desde dónde (D2 de `empezar-partido-ya-comenzado`).
 */
export function createLiveStartForm({ options, signal, prepared, onStart }: LiveStartFormOptions): HTMLFormElement {
  const teamControls = (team: TeamId, label: string) => {
    const name = element('input', {
      name: `name-${team}`,
      autocomplete: 'off',
      placeholder: DEFAULT_TEAM_NAMES[team],
      className: 'live-start__name',
      value: prepared?.teams[team].name ?? '',
    });
    // Muestra que abre el selector propio; el campo oculto lleva el valor en el formulario.
    const color = colorButton(prepared?.teams[team].color ?? DEFAULT_COLORS[team], `Color del ${label}`, signal, `color-${team}`);
    const colorRow = row(`Color del ${label}`, color.button);
    colorRow.append(color.input);
    // Sin divisor entre el nombre y el color: la raya separa un equipo del otro.
    colorRow.classList.add('live-start__team-end');
    const fields = [row(`Nombre del equipo ${label}`, name), colorRow];
    return { name, color, fields };
  };

  const local = teamControls('A', 'local');
  const visitor = teamControls('B', 'visitante');

  const bestOf = segmented(
    'Se juega',
    'best-of',
    [
      ['5', 'Al mejor de 5 sets'],
      ['3', 'Al mejor de 3 sets'],
      ['friendly', 'Amistoso'],
    ],
    prepared ? (String(prepared.bestOf) as `${BestOf}`) : '5',
  );
  // «Jugar todos los sets»: solo en 3 y 5; en un amistoso no se ofrece.
  const allSets = element('input', { type: 'checkbox', name: 'play-all-sets', checked: prepared?.playAllSets === true });
  const allSetsRow = choice(allSets, 'Jugar todos los sets');
  const showAllSets = () => {
    allSetsRow.hidden = bestOf.value === 'friendly';
    if (allSetsRow.hidden) allSets.checked = false;
  };
  const firstServe = segmented<TeamId>(
    'Saca primero',
    'serve',
    [
      ['A', 'El local'],
      ['B', 'El visitante'],
    ],
    'A',
  );

  const serveRow = segmentedRow('Saca primero', firstServe);
  // Separado de «Se juega» por espacio, sin raya.
  serveRow.classList.add('live-start__spaced');

  const names = () => ({
    A: { name: local.name.value.trim() || DEFAULT_TEAM_NAMES.A },
    B: { name: visitor.name.value.trim() || DEFAULT_TEAM_NAMES.B },
  });
  const rules = (): MatchRules => withPlayAllSets(defaultLiveRules(parseBestOf(bestOf.value)), allSets.checked);
  const started = createStartedMatch({
    teams: names(),
    rules: rules(),
    initial: matchStart('A'),
    started: false,
    name: 'live',
    onToggle: (on) => {
      const label = on ? 'Saca ahora' : 'Saca primero';
      firstServe.node.querySelector('legend')!.textContent = label;
      serveRow.firstElementChild!.textContent = label;
    },
  });
  for (const { name } of [local, visitor]) name.addEventListener('input', () => started.setTeams(names()));
  bestOf.node.addEventListener('change', () => {
    showAllSets();
    started.setRules(rules());
  });

  // De qué equipo se lleva la rotación: se propone lo último elegido en el dispositivo (D4).
  const rotation = segmented<TeamId | 'none'>(
    'Rotación',
    'rotation',
    [
      ['none', 'No'],
      ['A', 'Local'],
      ['B', 'Visitante'],
    ],
    options.load().rotationTeam ?? 'none',
  );
  const rotationRow = segmentedRow('Rotación', rotation);
  rotationRow.classList.add('live-start__spaced');
  const readRotation = () => (rotation.value === 'none' ? null : rotation.value);

  showAllSets();
  const submit = element('button', { className: 'button button--filled' }, 'Empezar a anotar');
  const problem = element('p', { className: 'error', role: 'alert' });

  const form = element(
    'form',
    { className: 'form', noValidate: true },
    listGroup('Equipos', ...local.fields, ...visitor.fields),
    listGroup('Partido', segmentedRow('Se juega', bestOf), allSetsRow, ...started.rows, serveRow, rotationRow),
    problem,
    submit,
  );

  const read = (): NewLiveMatch => ({
    teams: {
      A: { name: local.name.value, color: local.color.value() },
      B: { name: visitor.name.value, color: visitor.color.value() },
    },
    bestOf: parseBestOf(bestOf.value),
    ...(bestOf.value !== 'friendly' && allSets.checked && { playAllSets: true }),
    firstServe: firstServe.value,
    ...(started.started && { initialState: { ...started.read(), serving: firstServe.value } }),
    ...(rotation.value !== 'none' && { rotation: { team: rotation.value } }),
  });

  const start = async (input: NewLiveMatch) => {
    submit.disabled = true;
    // Pedido justo tras el toque; el partido se crea lo conceda o no el navegador.
    requestPersistentStorage(navigator.storage);
    let failure: string | null;
    try {
      failure = await onStart(input, (text) => (problem.textContent = text));
    } catch (error) {
      console.error('No se ha podido guardar el partido en el móvil', error);
      failure =
        'No se ha podido guardar el partido en este dispositivo. Revisa que el navegador permita guardar datos.';
    }
    if (failure === null) return;
    problem.textContent = failure;
    submit.disabled = false;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    problem.textContent = '';
    if (started.started && !started.check(rules(), firstServe.value)) return;
    options.save({ ...options.load(), rotationTeam: readRotation() });
    void start(read());
  });
  return form;
}

/** Empezar un partido nuevo, con los ya anotados en el dispositivo debajo. */
export function createLiveStartView(
  live: LiveMatchRepository,
  options: LiveOptionsStorage,
  signal: AbortSignal,
): HTMLElement {
  const onStart = async (input: NewLiveMatch) => {
    const match = createLiveMatch(input);
    await live.save(match);
    location.hash = liveHash(match.id);
    return null;
  };
  return element(
    'div',
    { className: 'live-start' },
    element('h2', {}, 'Anotar un partido en directo'),
    createLiveStartForm({ options, signal, onStart }),
    createLiveMatchList(live, signal),
    element('a', { className: 'button button--plain', href: HOME_HASH }, '‹ Volver'),
  );
}
