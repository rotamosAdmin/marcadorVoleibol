import { describe, expect, it } from 'vitest';
import { createProject } from '../domain/create-project';
import { appendEvent, createEvent } from '../domain/event-list';
import { currentState } from '../domain/match-state';
import type { Project, TeamId } from '../domain/project';
import { proposeSet } from '../domain/volleyball-rules';
import { draftsAt } from './timeline-view';

/** Un set 1 que empieza con ese saque y termina; el resto, por defecto. */
const firstSetStartedBy = (serving: TeamId): Project => {
  let project = createProject({ name: 'Final' });
  const payload = { ...proposeSet(project, 1), serving };
  const add = (event: Parameters<typeof createEvent>[0]) => {
    project = { ...project, events: appendEvent(project, createEvent(event)) };
  };
  add({ type: 'set_start', videoTimeMs: 0, payload });
  for (let i = 0; i < 25; i++) add({ type: 'point', team: 'A', videoTimeMs: 0, payload: {} });
  add({ type: 'set_end', videoTimeMs: 0, payload: {} });
  return project;
};

const insertedStart = (project: Project) => {
  const draft = draftsAt(project, project.events.length).find((event) => event.type === 'set_start');
  if (draft?.type !== 'set_start') throw new Error('Sin borrador de inicio de set');
  return draft.payload;
};

describe('propuesta de saque', () => {
  it('«Marcador» propone el set 2 con el saque contrario al del set 1', () => {
    const project = firstSetStartedBy('A');
    expect(proposeSet(project, currentState(project).nextSet!).serving).toBe('B');
  });

  it('el inicio de set insertado tras un set que empezó B propone A', () => {
    const payload = insertedStart(firstSetStartedBy('B'));
    expect(payload).toMatchObject({ setNumber: 2, serving: 'A' });
  });

  it('insertarlo antes del primer inicio de set propone el saque del estado inicial', () => {
    const project = firstSetStartedBy('B');
    expect(insertedStart({ ...project, events: [] }).serving).toBe(project.initialState.serving);
  });
});
