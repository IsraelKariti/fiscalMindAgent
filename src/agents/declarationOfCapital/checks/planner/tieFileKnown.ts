import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie of a new list item: the file id the model named is a file this
 * client sent. Runs first, for every file a call names for an item it adds.
 * The result is the code the step of the call shows.
 */
export function tieFileKnown(known: boolean): 'unknown_file' | null {
  return known ? null : failed('tie_file_known', 'unknown_file');
}
