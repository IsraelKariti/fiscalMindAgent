import { failed } from '../../../shared/checkFailure.js';

/**
 * mark_document_as_received_outside_whatsapp: the line is a document the
 * client was asked for. An open line and a line marked not required are not
 * documents yet: the document is added first, as one the office already has.
 */
export function annualOutsideLineIsDocument(tool: string, line: { name: string; status: string }): string | null {
  if (line.status === 'unresolved' || line.status === 'not_required') {
    return failed('annual_outside_line_is_document', `${tool}: "${line.name}" is not a document the client was asked for — add it with add_required_document_to_client_list and already_provided true`);
  }
  return null;
}
