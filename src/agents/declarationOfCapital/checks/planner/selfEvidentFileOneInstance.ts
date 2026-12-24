import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required and add_instance with `proven_by_file_id`: a self-evident file
 * proves exactly one item, so the call names exactly one instance for it.
 * `change` = the change of the call, with its instances.
 */
export function selfEvidentFileOneInstance(what: string, fileId: string, change: { instances: readonly unknown[] }): string | null {
  return change.instances.length !== 1 ? failed('self_evident_file_one_instance', `${what}: the self-evident file ${fileId} proves exactly one item — ${change.instances.length} instances were given; name one instance for the file`) : null;
}
