import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, a step of an agent whose tools each work alone: the list
 * line a call changes is still as the check of the call saw it. Runs at the
 * write: when the line changed between the check and the write (another run,
 * or the office), the call does nothing and the model is told to look again.
 */
export function listUnchangedSinceCheck(called: string, written: boolean): string | null {
  if (written) return null;
  return failed('list_unchanged_since_check', `the list changed in the meantime, so ${called} did nothing — nothing was lost; look at the line again before you repeat the call`);
}
