import { maskId } from '../../../shared/gateChecks.js';

/**
 * verify_extraction, `spouse_adopted`: reports that the id printed beside an
 * owner was registered as the id of the spouse from this document. Never
 * fails. Returns the value it reports: the id, with all digits but the last
 * three hidden.
 */
export function spouseAdopted(adopt: { idNumber: string }): string {
  return maskId(adopt.idNumber);
}
