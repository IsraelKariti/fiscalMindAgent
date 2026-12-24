import { failed } from '../../../shared/checkFailure.js';

/**
 * remove_document_from_client_list: the document was not already removed
 * (status `retired`). A removed document has nothing left to remove.
 */
export function annualRemoveDocumentNotRemoved(tool: string, line: { name: string; status: string }): string | null {
  return line.status === 'retired' ? failed('annual_remove_document_not_removed', `${tool}: "${line.name}" was already removed — nothing to do`) : null;
}
