import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required: the target is a row of this client that may be resolved: an
 * unresolved row, or a row that was set not_required (a client correction
 * may reopen it). `row` = that row; absent when the id is not such a row.
 */
export function setRequiredRowResolvable(tool: string, entry: { document_id: string }, row: object | undefined): string | null {
  return row ? null : failed('set_required_row_resolvable', `${tool}: document ${entry.document_id} is not a row this tool can decide — it takes only an unresolved or not_required document type row of this client`);
}
