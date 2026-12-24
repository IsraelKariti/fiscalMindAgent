import { failed } from '../../../shared/checkFailure.js';

/**
 * A file tie of a new list item: the file passed the injection scan and its
 * analysis found it legible. A file that could not be read safely counts as
 * no document.
 */
export function tieFileVerifiedLegible(verifiedLegible: boolean): 'not_verified_legible' | null {
  return verifiedLegible ? null : failed('tie_file_verified_legible', 'not_verified_legible');
}
