import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required (resolution required) and add_instance: the call names at
 * least one concrete instance. `what` names the change in the text. Runs
 * first of the instance rules.
 */
export function instancesAtLeastOne(what: string, instances: readonly unknown[], addTool: string): string | null {
  return instances.length === 0 ? failed('instances_at_least_one', `${what} needs at least one item — call ${addTool} for each concrete item in the same turn, with anchor_document_id = this row`) : null;
}
