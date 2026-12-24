import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance: one unit holds one addition per anchor row. `seen` = the ids
 * of the anchors of the earlier additions of the unit.
 */
export function addInstanceAnchorOnce(entry: { anchor_document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.anchor_document_id) ? failed('add_instance_anchor_once', `added_instances anchors on document ${entry.anchor_document_id} twice — merge the entries`) : null;
}
