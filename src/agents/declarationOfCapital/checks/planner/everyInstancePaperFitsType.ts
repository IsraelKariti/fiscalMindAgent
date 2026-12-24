import { instancePaperFault } from '../../catalog.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required (resolution required) and add_instance: every instance of the
 * call passes the paper rule of its document type (`instance_paper_fits_type`).
 * `typeKey` = the catalog type of the row or of the anchor. The text is the
 * fault of the first instance that breaks the rule.
 */
export function everyInstancePaperFitsType(what: string, instances: readonly { paperKey: string | null }[], typeKey: string | null): string | null {
  for (const instance of instances) {
    const fault = instancePaperFault(instance.paperKey, typeKey);
    if (fault) return failed('every_instance_paper_fits_type', `${what}: ${fault}`);
  }
  return null;
}
