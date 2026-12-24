import { failed } from '../../../shared/checkFailure.js';

/**
 * retire_document: the target is one of the client's already-resolved catalog
 * rows. `row` = that row; absent when the id is not such a row. A row that
 * was already collected or approved is a valid target.
 */
export function retireDocumentRowIsResolved(tool: string, entry: { document_id: string }, row: object | undefined): string | null {
  return row ? null : failed('retire_document_row_is_resolved', `${tool}: document ${entry.document_id} is not an already-resolved catalog row of this client`);
}
