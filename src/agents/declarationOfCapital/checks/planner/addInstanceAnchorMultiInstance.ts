import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance: the document type of the anchor allows more than one concrete
 * instance. A type that allows one instance only takes no addition.
 */
export function addInstanceAnchorMultiInstance(tool: string, entry: { anchor_document_id: string }, anchor: { multiInstance: boolean }): string | null {
  return !anchor.multiInstance ? failed('add_instance_anchor_multi_instance', `${tool}: the type of document ${entry.anchor_document_id} allows a single instance only — no item can be added under it`) : null;
}
