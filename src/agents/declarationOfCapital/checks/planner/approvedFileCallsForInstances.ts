import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance with `proven_by_file_id`: the addition is the consequence of
 * what the approved property paper proved. A builder seller adds the payments
 * appendix, and nothing else. `change.instances` = the instances of the call.
 */
export function approvedFileCallsForInstances(what: string, approved: { sellerKind: string | null }, change: { instances: readonly { paperKey: string | null }[] }): string | null {
  if (approved.sellerKind !== 'builder' || change.instances.some((i) => i.paperKey !== 'payments_appendix')) {
    return failed('approved_file_calls_for_instances', `${what}: the approved file proves nothing that calls for these instances — a builder seller adds only the payments appendix`);
  }
  return null;
}
