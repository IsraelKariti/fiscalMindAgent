import { failed } from '../../../shared/checkFailure.js';

/**
 * client_declined is the whole run (openspec `client-decline`): refused when
 * the run already did anything else — tied a file, changed the checklist,
 * asked the team or set a website download step. `state` is what the run did
 * before the call. The refusal names what the run did in words, never by a
 * tool name. Runs after the ending rule.
 */
export function endingDeclineIsWholeRun(tool: string, state: { tied: boolean; changesBefore: boolean; asked: boolean; fetchSet: boolean }): string | null {
  const done = [
    ...(state.tied ? ['a file tie'] : []),
    ...(state.changesBefore ? ['a checklist change'] : []),
    ...(state.asked ? ['a team question'] : []),
    ...(state.fetchSet ? ['a website download step'] : []),
  ];
  return done.length > 0 ? failed('ending_decline_is_whole_run', `${tool} is the whole run — this run already made ${done.join(', ')}; end it with a message instead`) : null;
}
