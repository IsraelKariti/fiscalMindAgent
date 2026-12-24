import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie of a new list item: the file is not attached to another list
 * item already.
 */
export function tieFileNotAttached(attachedTo: string | null): 'already_attached' | null {
  return attachedTo === null ? null : failed('tie_file_not_attached', 'already_attached');
}
