import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, the calls of one turn put together: a list line is
 * resolved by one set_required call only. Runs when the calls of a checklist
 * unit are put together; a second call for the same line refuses the unit.
 */
export function setRequiredOncePerRow(tool: string, id: string, seen: boolean): string | null {
  if (!seen) return null;
  return failed('set_required_once_per_row', `${tool} was called twice for document ${id} in this turn — resolve each row once`);
}
