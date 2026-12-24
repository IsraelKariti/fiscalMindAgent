import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie of a new list item: the file was not given to another new item
 * of the same turn. A file goes to one item only, the first that names it.
 */
export function tieFileNotTaken(taken: boolean): 'file_already_taken' | null {
  return taken ? failed('tie_file_not_taken', 'file_already_taken') : null;
}
