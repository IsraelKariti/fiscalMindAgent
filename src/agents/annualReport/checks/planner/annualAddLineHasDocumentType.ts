import { failed } from '../../../shared/checkFailure.js';

/**
 * add_required_document_to_client_list: the line the call names belongs to a
 * document type. A line the office added by hand belongs to none, so no
 * document can be added beside it.
 */
export function annualAddLineHasDocumentType(tool: string, line: { name: string; typeKey: string | null }): string | null {
  return line.typeKey === null ? failed('annual_add_line_has_document_type', `${tool}: "${line.name}" belongs to no document type — give the id of a line of the document type`) : null;
}
