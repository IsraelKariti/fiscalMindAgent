import { failed } from '../../../shared/checkFailure.js';

/**
 * remove_document_from_client_list: the line belongs to a document type. A
 * line of no type was added by the office, and only the office removes it.
 */
export function annualRemoveLineHasDocumentType(tool: string, line: { name: string; typeKey: string | null }): string | null {
  return line.typeKey === null ? failed('annual_remove_line_has_document_type', `${tool}: "${line.name}" belongs to no document type, the office added it — only the office removes it`) : null;
}
