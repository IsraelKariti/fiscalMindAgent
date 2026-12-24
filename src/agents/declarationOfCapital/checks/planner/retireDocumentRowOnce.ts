import { failed } from '../../../shared/checkFailure.js';

/**
 * retire_document: one unit retires a row once. `seen` = the ids of the rows
 * the earlier retirements of the unit target.
 */
export function retireDocumentRowOnce(tool: string, entry: { document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.document_id) ? failed('retire_document_row_once', `${tool}: two calls of this turn remove document ${entry.document_id} — send one call per document`) : null;
}
