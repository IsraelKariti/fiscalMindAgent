import { failed } from '../../../shared/checkFailure.js';

/**
 * retire_document: the row is not retired yet.
 */
export function retireDocumentNotRetired(tool: string, entry: { document_id: string }, row: { status: string }): string | null {
  return row.status === 'retired' ? failed('retire_document_not_retired', `${tool}: document ${entry.document_id} is already retired — there is nothing to remove`) : null;
}
