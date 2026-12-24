import { failed } from '../../../shared/checkFailure.js';

/**
 * wait: a run that tied a file, changed the checklist or set a website
 * download step owes the client a message with the result. `state` is what the
 * run did before the call. The refusal names what the run did in words, never
 * by a tool name. A reminder tool called in the run does not stand in the way.
 * Runs after the team question check.
 */
export function endingWaitNotAfterChanges(tool: string, state: { tied: boolean; changesBefore: boolean; fetchSet: boolean }): string | null {
  const done = [
    ...(state.tied ? ['a file tie'] : []),
    ...(state.changesBefore ? ['a checklist change'] : []),
    ...(state.fetchSet ? ['a website download step'] : []),
  ];
  return done.length > 0 ? failed('ending_wait_not_after_changes', `${tool} refused: this run already made ${done.join(', ')} — the client must be told the result; end the run with a message`) : null;
}
