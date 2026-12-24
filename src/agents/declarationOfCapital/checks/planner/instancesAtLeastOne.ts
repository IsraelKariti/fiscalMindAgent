import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required (resolution required) and add_instance: the call names at
 * least one concrete instance. `what` names the change in the text. Runs
 * first of the instance rules.
 */
export function instancesAtLeastOne(what: string, instances: readonly unknown[], addTool: string, decision?: { tool: string; documentId: string }): string | null {
  if (instances.length > 0) return null;
  // A "required" decision with no item: the model must send the decision again, with its items.
  if (decision) {
    return failed(
      'instances_at_least_one',
      `${decision.tool} (resolution required) for document ${decision.documentId} was NOT applied: a required row needs at least one concrete item. Send this call again, and in the same turn call ${addTool} once for each item with anchor_document_id = ${decision.documentId}`,
    );
  }
  return failed('instances_at_least_one', `${what} needs at least one item`);
}
