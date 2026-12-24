import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required: one unit resolves a row once. `seen` = the ids of the rows
 * the earlier resolutions of the unit target.
 */
export function setRequiredRowOnce(entry: { document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.document_id) ? failed('set_required_row_once', `resolved_documents targets document ${entry.document_id} twice`) : null;
}
