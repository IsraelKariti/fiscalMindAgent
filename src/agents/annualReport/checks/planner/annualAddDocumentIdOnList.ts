import { failed } from '../../../shared/checkFailure.js';

/**
 * add_required_document_to_client_list: `document_id` is the id of a line of
 * this client's list. The call names any line of the document type it adds a
 * document to. `line` = the line with that id; absent when the list has none.
 */
export function annualAddDocumentIdOnList(tool: string, documentId: string, line: object | undefined): string | null {
  return line ? null : failed('annual_add_document_id_on_list', `${tool}: document ${documentId} is not a line of this client's list — give the id of a line of the document type`);
}
