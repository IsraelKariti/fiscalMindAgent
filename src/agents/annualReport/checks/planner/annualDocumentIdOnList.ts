import { failed } from '../../../shared/checkFailure.js';

/**
 * attach_received_file_to_required_document,
 * mark_document_as_received_outside_whatsapp,
 * mark_document_type_as_not_required and remove_document_from_client_list:
 * `document_id` is the id of a line of this client's list. `line` = the line
 * with that id; absent when the list has none.
 */
export function annualDocumentIdOnList(tool: string, documentId: string, line: object | undefined): string | null {
  return line ? null : failed('annual_document_id_on_list', `${tool}: document ${documentId} is not a line of this client's list`);
}
