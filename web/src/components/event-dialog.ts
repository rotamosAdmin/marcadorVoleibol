// Diálogo para editar o insertar un evento de la cronología.
import { EVENT_LABELS } from '../domain/event-labels';
import type { NewEvent } from '../domain/event-list';
import type { PerTeam, Score, Team, TeamId } from '../domain/project';
import { formatTime, parseTime } from '../domain/video-time';
import { isShirtNumber } from '../domain/court-rotation';
import { MAX_PLAYER_NUMBER } from '../domain/presentation';
import { isValidScore, MAX_TIMEOUTS, validateSetStart } from '../domain/volleyball-rules';
import { element } from '../util/element';
import { choice, field, group, numberInput, readNumber, segmented } from './field';

const TEAMS: readonly TeamId[] = ['A', 'B'];

export interface EventDialogOptions {
  readonly title: string;
  readonly teams: PerTeam<Team>;
  /** Los valores de partida de cada tipo que se puede elegir; con uno solo, el tipo no cambia. */
  readonly drafts: readonly NewEvent[];
  /** Si se cancela, se cierra el diálogo. */
  readonly signal: AbortSignal;
}

/** Resuelve con el evento escrito, o con `null` si se cancela. */
export function eventDialog({ title, teams, drafts, signal }: EventDialogOptions): Promise<NewEvent | null> {
  const first = drafts[0]!;

  const type = element(
    'select',
    {},
    ...drafts.map((draft) => element('option', { value: draft.type }, EVENT_LABELS[draft.type])),
  );
  const time = element('input', {
    autocomplete: 'off',
    placeholder: '18:30',
    value: first.videoTimeMs === null ? '' : formatTime(first.videoTimeMs),
  });
  const error = element('p', { className: 'error', role: 'alert' });
  const fields = element('div', { className: 'form' });

  /** Los campos del tipo elegido y cómo leerlos; devuelve el motivo si no son válidos. */
  let read: (videoTimeMs: number | null) => NewEvent | string;

  const showFields = () => {
    const draft = drafts.find((candidate) => candidate.type === type.value)!;
    error.textContent = '';
    fields.replaceChildren();

    switch (draft.type) {
      case 'point': {
        const team = teamChoice('Anota', draft.team);
        const serviceError = element('input', { type: 'checkbox', checked: draft.payload.serviceError === true });
        fields.append(team.node, choice(serviceError, 'Fallo de saque'));
        read = (videoTimeMs) => ({
          ...draft,
          videoTimeMs,
          team: team.read(),
          payload: serviceError.checked ? { serviceError: true } : {},
        });
        break;
      }
      case 'timeout':
      case 'serve_change': {
        const labels = { timeout: 'Lo pide', serve_change: 'Pasa a sacar' };
        const team = teamChoice(labels[draft.type], draft.team);
        fields.append(team.node);
        read = (videoTimeMs) => ({ ...draft, videoTimeMs, team: team.read() });
        break;
      }
      case 'score_correction': {
        const score = scoreFields('Marcador del set', draft.payload.score);
        fields.append(score.node);
        read = (videoTimeMs) => {
          const value = score.read();
          if (!isValidScore(value)) {
            return 'Los puntos deben ser números enteros mayores o iguales que 0.';
          }
          return { ...draft, videoTimeMs, payload: { score: value } };
        };
        break;
      }
      case 'set_start': {
        const { payload } = draft;
        const setNumber = numberInput(payload.setNumber, 1);
        const serving = teamChoice('Saca', payload.serving);
        const score = scoreFields('Marcador inicial', payload.score);
        const targetPoints = numberInput(payload.targetPoints, 1);
        const minLead = numberInput(payload.minLead, 1);
        const maxTimeouts = numberInput(payload.maxTimeouts, 0, MAX_TIMEOUTS);
        const timeouts = scoreFields('Tiempos muertos ya pedidos', payload.timeouts);
        fields.append(
          field('Número de set', setNumber),
          serving.node,
          score.node,
          timeouts.node,
          group(
            'Reglas',
            field('Puntos', targetPoints),
            field('Diferencia', minLead),
            field('Tiempos muertos', maxTimeouts),
          ),
        );
        read = (videoTimeMs) => {
          const value = {
            ...payload,
            setNumber: readNumber(setNumber),
            serving: serving.read(),
            score: score.read(),
            targetPoints: readNumber(targetPoints),
            minLead: readNumber(minLead),
            maxTimeouts: readNumber(maxTimeouts),
            timeouts: timeouts.read(),
          };
          const reasons = validateSetStart(value);
          return reasons.length ? reasons.join(' ') : { ...draft, videoTimeMs, payload: value };
        };
        break;
      }
      case 'substitution': {
        const out = numberInput(draft.payload.out, 0, MAX_PLAYER_NUMBER);
        const entering = numberInput(draft.payload.in, 0, MAX_PLAYER_NUMBER);
        fields.append(group(`Cambio de ${teams[draft.team].name}`, field('Sale', out), field('Entra', entering)));
        read = (videoTimeMs) => {
          const payload = { out: readNumber(out), in: readNumber(entering) };
          if (![payload.out, payload.in].every(isShirtNumber)) {
            return `Los dorsales deben ser números enteros entre 0 y ${MAX_PLAYER_NUMBER}.`;
          }
          if (payload.out === payload.in) return 'Quien sale y quien entra deben tener dorsales distintos.';
          return { ...draft, videoTimeMs, payload };
        };
        break;
      }
      case 'lineup':
      case 'set_end':
      case 'match_end':
        read = (videoTimeMs) => ({ ...draft, videoTimeMs });
        break;
    }
  };

  const cancel = element('button', { type: 'button', className: 'button button--tinted' }, 'Cancelar');
  const typeField = field('Tipo', type);
  typeField.hidden = drafts.length === 1;
  const form = element(
    'form',
    { className: 'form', noValidate: true },
    element('h3', {}, title),
    typeField,
    field('Tiempo del vídeo (vacío: pendiente)', time),
    fields,
    error,
    element('div', { className: 'actions' }, cancel, element('button', { className: 'button button--filled' }, 'Guardar')),
  );
  const dialog = element('dialog', { className: 'event-dialog' }, form);

  type.addEventListener('change', showFields);
  showFields();
  document.body.append(dialog);

  return new Promise((resolve) => {
    let result: NewEvent | null = null;
    const close = () => dialog.close();

    form.addEventListener('submit', (submit) => {
      submit.preventDefault();
      const parsed = time.value.trim() ? parseTime(time.value) : null;
      if (parsed && !parsed.ok) {
        error.textContent = parsed.error;
        time.focus();
        return;
      }
      const value = read(parsed?.ms ?? null);
      if (typeof value === 'string') {
        error.textContent = value;
        return;
      }
      result = value;
      close();
    });
    cancel.addEventListener('click', close);
    signal.addEventListener('abort', close);
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      dialog.remove();
      resolve(result);
    });
    dialog.showModal();
    time.focus();
  });

  function teamChoice(label: string, selected: TeamId) {
    const control = segmented(
      label,
      'event-team',
      TEAMS.map((team) => [team, teams[team].name] as const),
      selected,
    );
    return {
      node: element('div', { className: 'form' }, element('span', { ariaHidden: 'true' }, label), control.node),
      read: (): TeamId => control.value,
    };
  }

  function scoreFields(label: string, value: Score) {
    const inputs = { A: numberInput(value.A, 0), B: numberInput(value.B, 0) };
    return {
      node: group(label, ...TEAMS.map((team) => field(teams[team].name, inputs[team]))),
      read: (): Score => ({ A: readNumber(inputs.A), B: readNumber(inputs.B) }),
    };
  }
}
