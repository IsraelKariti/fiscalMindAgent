import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance: the anchor is one of the client's already-resolved catalog
 * rows. `anchor` = that row; absent when the id is not such a row. An
 * unresolved row is resolved with set_required instead.
 */
export function addInstanceAnchorIsResolvedRow(entry: { anchor_document_id: string }, anchor: object | undefined): string | null {
  if (anchor) return null;
  return failed('add_instance_anchor_is_resolved_row', `added_instances: document ${entry.anchor_document_id} is not an already-resolved catalog row of this client — unresolved rows go through resolved_documents`);
}
