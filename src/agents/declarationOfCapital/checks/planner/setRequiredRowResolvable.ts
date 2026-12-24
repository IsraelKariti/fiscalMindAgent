import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required: the target is a row of this client that may be resolved: an
 * unresolved row, or a row that was set not_required (a client correction
 * may reopen it). `row` = that row; absent when the id is not such a row.
 */
export function setRequiredRowResolvable(entry: { document_id: string }, row: object | undefined): string | null {
  return row ? null : failed('set_required_row_resolvable', `resolved_documents: document ${entry.document_id} is not a resolvable (unresolved/not_required) row of this client`);
}
