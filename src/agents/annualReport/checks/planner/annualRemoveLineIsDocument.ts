import { failed } from '../../../shared/checkFailure.js';

/**
 * remove_document_from_client_list: the line is a document, not an open line
 * (status `unresolved`). An open line was never a document: it is settled
 * with the not-required tool instead.
 */
export function annualRemoveLineIsDocument(tool: string, line: { name: string; status: string }): string | null {
  return line.status === 'unresolved' ? failed('annual_remove_line_is_document', `${tool}: "${line.name}" is an open line, not a document — settle it with mark_document_type_as_not_required`) : null;
}
