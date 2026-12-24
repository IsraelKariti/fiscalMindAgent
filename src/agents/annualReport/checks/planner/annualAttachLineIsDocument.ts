import { failed } from '../../../shared/checkFailure.js';

/**
 * attach_received_file_to_required_document: the line the file is attached to
 * is a document the client was asked for. An open line and a line marked not
 * required are not documents yet: the document is added first, with the file
 * named in the same call.
 */
export function annualAttachLineIsDocument(tool: string, line: { name: string; status: string }): string | null {
  if (line.status === 'unresolved' || line.status === 'not_required') {
    const why = line.status === 'unresolved' ? 'the line is still open' : 'it is marked not required';
    return failed('annual_attach_line_is_document', `${tool}: "${line.name}" is not a document the client was asked for (${why}) — add the document with add_required_document_to_client_list and name this file in file_ids`);
  }
  return null;
}
