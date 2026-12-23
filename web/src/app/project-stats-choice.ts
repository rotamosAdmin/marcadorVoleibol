// Botón «Estadísticas» de «Marcador» (`estadisticas-en-el-estudio`, D7 y D8): qué set o el partido
// entero y, si el proyecto no empieza en el set 1, qué proyecto tiene cada set anterior. Al terminar se
// navega a la dirección de las estadísticas; cancelar deja en «Marcador».
import { choiceDialog } from '../components/choice-dialog';
import { element } from '../util/element';
import { UNTITLED_NAME } from '../domain/create-project';
import type { Project } from '../domain/project';
import {
  combineStats,
  missingSetsWarning,
  proposedCandidate,
  resultMismatch,
  setCandidates,
  statsOptions,
  type SetCandidate,
} from '../domain/project-stats';
import type { ProjectStore } from '../services/project-store';
import { projectStatsHash, type StatsSelection } from '../routes/routes';

const WHOLE_MATCH = 'match';

/** Pregunta lo que haga falta y abre las estadísticas. */
export async function askForStats(project: Project, store: ProjectStore, signal: AbortSignal): Promise<void> {
  const selection = await chooseStats(project, store, signal);
  if (selection && !signal.aborted) location.hash = projectStatsHash(project.id, selection);
}

async function chooseStats(project: Project, store: ProjectStore, signal: AbortSignal): Promise<StatsSelection | null> {
  const { sets, wholeMatch, direct } = statsOptions(project);
  if (direct !== null) return { kind: 'set', number: direct };
  const options = [
    ...sets.map((number) => ({ value: String(number), label: `Set ${number}` })),
    ...(wholeMatch ? [{ value: WHOLE_MATCH, label: 'Partido entero', className: 'button--filled' }] : []),
  ];
  const answer = await choiceDialog('¿De qué?', options, { title: 'Estadísticas', signal });
  if (answer === 'cancel') return null;
  if (answer !== WHOLE_MATCH) return { kind: 'set', number: Number(answer) };
  const previous = project.initialState.setNumber - 1;
  if (previous === 0) return { kind: 'match', picks: [] };
  const projects = await store.list();
  if (signal.aborted) return null;
  return choosePreviousSets(project, projects, signal);
}

/** Un proyecto por set anterior y, si alguno queda sin datos, el aviso; de él se vuelve a la elección. */
async function choosePreviousSets(
  main: Project,
  projects: readonly Project[],
  signal: AbortSignal,
): Promise<StatsSelection | null> {
  const candidates = Array.from({ length: main.initialState.setNumber - 1 }, (_, index) =>
    setCandidates(main, projects, index + 1),
  );
  let picks = candidates.map((list, index) => proposedCandidate(main, list, index + 1));
  for (;;) {
    const chosen = await previousSetsDialog(main, candidates, picks, signal);
    if (!chosen) return null;
    picks = chosen;
    const warning = missingSetsWarning(combineStats(main, picks).stats.sets);
    if (!warning) break;
    const answer = await choiceDialog(warning, [{ value: 'go', label: 'Seguir', className: 'button--filled' }], {
      title: 'Sets sin datos',
      cancelLabel: 'Volver',
      signal,
    });
    if (signal.aborted) return null;
    if (answer === 'go') break;
  }
  return { kind: 'match', picks: picks.map((project) => project?.id ?? null) };
}

/** Un desplegable por set anterior, con «Sin datos» y los proyectos que lo tienen terminado. */
function previousSetsDialog(
  main: Project,
  candidates: readonly (readonly SetCandidate[])[],
  initial: readonly (Project | null)[],
  signal: AbortSignal,
): Promise<(Project | null)[] | null> {
  const rows = candidates.map((list, index) => {
    const number = index + 1;
    const select = element(
      'select',
      {},
      element('option', { value: '' }, 'Sin datos'),
      ...list.map(({ project, score }) =>
        element('option', { value: project.id }, `${project.match.name || UNTITLED_NAME} · ${score.A}-${score.B}`),
      ),
    );
    select.value = initial[index]?.id ?? '';
    const note = element('p', { className: 'notice previous-set-note', role: 'status' });
    const chosen = () => list.find(({ project }) => project.id === select.value) ?? null;
    const showNote = () => {
      const pick = chosen();
      note.textContent = pick ? (resultMismatch(main, number, pick.score) ?? '') : '';
      note.hidden = note.textContent === '';
    };
    select.addEventListener('change', showNote);
    showNote();
    const label = element('label', { className: 'previous-set' }, element('span', {}, `Set ${number}`), select);
    return { node: element('div', {}, label, note), chosen };
  });

  const cancel = element('button', { value: 'cancel', className: 'button button--tinted' }, 'Cancelar');
  const confirm = element('button', { value: 'ok', className: 'button button--filled', autofocus: true }, 'Ver estadísticas');
  const dialog = element(
    'dialog',
    { ariaLabel: 'Sets anteriores', className: 'previous-sets-dialog' },
    element(
      'form',
      { method: 'dialog' },
      element('h2', {}, 'Sets anteriores'),
      element('p', {}, '¿Qué proyecto tiene cada set?'),
      ...rows.map(({ node }) => node),
      element('div', { className: 'actions' }, cancel, confirm),
    ),
  );
  document.body.append(dialog);

  return new Promise((resolve) => {
    const close = () => dialog.close();
    signal.addEventListener('abort', close);
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      dialog.remove();
      resolve(dialog.returnValue === 'ok' && !signal.aborted ? rows.map(({ chosen }) => chosen()?.project ?? null) : null);
    });
    dialog.showModal();
  });
}
