import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie of a new list item: the file is not a file that holds several
 * documents and was cut into parts. Each part is tied on its own.
 */
export function tieFileNotSplitParent(splitParent: boolean): 'split_parent' | null {
  return splitParent ? failed('tie_file_not_split_parent', 'split_parent') : null;
}
