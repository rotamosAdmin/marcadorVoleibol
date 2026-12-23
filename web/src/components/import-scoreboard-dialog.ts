// Confirmación antes de llevar un marcador importado al proyecto abierto.
import { hasDefaultTeamNames, type ApplyOptions } from '../domain/apply-scoreboard';
import type { Project, TeamId } from '../domain/project';
import { element } from '../util/element';
import { choice } from './field';

export interface ImportScoreboardOptions {
  /** El proyecto abierto. */
  readonly project: Project;
  readonly imported: Project;
  /** Si se cancela, se cierra el diálogo. */
  readonly signal: AbortSignal;
}

const TEAMS: readonly TeamId[] = ['A', 'B'];

/** Resuelve con lo elegido, o con `null` si se cancela. */
export function importScoreboardDialog({
  project,
  imported,
  signal,
}: ImportScoreboardOptions): Promise<ApplyOptions | null> {
  const swapTeams = element('input', { type: 'checkbox' });
  const useTeamNames = element('input', { type: 'checkbox', checked: hasDefaultTeamNames(project) });

  const teams = element('ul', { className: 'import-teams' });
  const showTeams = () => {
    teams.replaceChildren(
      ...TEAMS.map((team) => {
        const target = swapTeams.checked ? (team === 'A' ? 'B' : 'A') : team;
        return element(
          'li',
          {},
          element('strong', {}, imported.teams[team].name),
          ' → ',
          element('strong', {}, project.teams[target].name),
        );
      }),
    );
  };
  swapTeams.addEventListener('change', showTeams);
  showTeams();

  const replaced = project.events.length;
  const warning = element(
    'p',
    { className: 'notice' },
    replaced === 1
      ? '⚠ Se sustituye el evento que ya hay anotado y no se puede deshacer.'
      : `⚠ Se sustituyen los ${replaced} eventos que ya hay anotados y no se puede deshacer.`,
  );

  const cancel = element('button', { value: 'cancel', autofocus: true, className: 'button button--tinted' }, 'Cancelar');
  const confirm = element(
    'button',
    { value: 'import', className: `button ${replaced ? 'button--destructive' : 'button--filled'}` },
    'Importar',
  );
  const dialog = element(
    'dialog',
    { className: 'event-dialog' },
    element(
      'form',
      { method: 'dialog', className: 'form' },
      element('h3', {}, 'Importar marcador'),
      element('p', {}, 'Cada equipo importado pasa a este equipo del proyecto:'),
      teams,
      choice(swapTeams, 'Intercambiar los equipos'),
      choice(useTeamNames, 'Usar los nombres y colores del partido importado'),
      ...(replaced ? [warning] : []),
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
      resolve(
        dialog.returnValue === 'import' && !signal.aborted
          ? { swapTeams: swapTeams.checked, useTeamNames: useTeamNames.checked }
          : null,
      );
    });
    dialog.showModal();
  });
}
