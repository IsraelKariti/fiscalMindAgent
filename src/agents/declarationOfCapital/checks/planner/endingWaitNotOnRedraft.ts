import { failed } from '../../../shared/checkFailure.js';

/**
 * wait: refused when the accountant asked for a message with the manual
 * redraft. `trigger` is what started the run; any other start accepts the
 * call. The last rule of the tool.
 */
export function endingWaitNotOnRedraft(tool: string, trigger: string | null): string | null {
  return trigger === 'admin_redraft' ? failed('ending_wait_not_on_redraft', `${tool} refused: the accountant asked for a message now — end the run with a message`) : null;
}
