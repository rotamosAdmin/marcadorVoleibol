// Inconsistencias de la cronología, por evento.
import { replay, type MatchLog, type MatchStep, type RuleIssue } from './match-state';
import type { MatchInfo, Milliseconds } from './project';
import { formatTime } from './video-time';

type TimeIssueCode =
  | 'time_missing'
  | 'time_negative'
  | 'time_out_of_order'
  | 'time_after_video_end';

interface TimeIssue {
  readonly code: TimeIssueCode;
  readonly message: string;
}

export type EventIssue = RuleIssue | TimeIssue;

export type CheckedStep = Omit<MatchStep, 'issues'> & { readonly issues: readonly EventIssue[] };

/** Los pasos del partido con todas sus inconsistencias: primero las de tiempo. */
export function checkEvents(
  log: MatchLog & { readonly match: Pick<MatchInfo, 'videoDurationMs'> },
): CheckedStep[] {
  const { videoDurationMs } = log.match;
  let previous: Milliseconds | null = null;
  return replay(log).map((step) => {
    const time = step.event.videoTimeMs;
    const issues = timeIssues(time, previous, videoDurationMs);
    previous = time ?? previous;
    return { ...step, issues: [...issues, ...step.issues] };
  });
}

/** `previous` es el tiempo del evento anterior que lo tiene. */
function timeIssues(
  time: Milliseconds | null,
  previous: Milliseconds | null,
  duration: Milliseconds | null,
): TimeIssue[] {
  if (time === null) return [{ code: 'time_missing', message: 'Falta el tiempo.' }];
  const issues: TimeIssue[] = [];
  if (time < 0) issues.push({ code: 'time_negative', message: 'El tiempo es negativo.' });
  if (previous !== null && time < previous) {
    issues.push({
      code: 'time_out_of_order',
      message: `El tiempo es anterior al del evento que le precede (${formatTime(previous)}).`,
    });
  }
  if (duration !== null && time > duration) {
    issues.push({
      code: 'time_after_video_end',
      message: `El tiempo es posterior al final del vídeo (${formatTime(duration)}).`,
    });
  }
  return issues;
}
