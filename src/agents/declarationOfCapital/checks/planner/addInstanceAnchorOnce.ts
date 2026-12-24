import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance: one unit holds one addition per anchor row. `seen` = the ids
 * of the anchors of the earlier additions of the unit.
 */
export function addInstanceAnchorOnce(tool: string, entry: { anchor_document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.anchor_document_id) ? failed('add_instance_anchor_once', `${tool}: document ${entry.anchor_document_id} is the anchor of two groups of items in this turn — send the items of one document together`) : null;
}
