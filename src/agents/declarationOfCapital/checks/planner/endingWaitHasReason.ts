import { failed } from '../../../shared/checkFailure.js';

/**
 * wait (openspec `wait-for-team-answer`): the run ends with no message only
 * with a reason. `reason` is trimmed; it is not judged beyond being there.
 * Runs after the ending rule.
 */
export function endingWaitHasReason(tool: string, reason: string): string | null {
  return reason === '' ? failed('ending_wait_has_reason', `${tool}: the reason is empty — say in one short sentence why no message is needed`) : null;
}
