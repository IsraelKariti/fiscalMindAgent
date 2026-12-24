import { failed } from '../../../shared/checkFailure.js';

/**
 * add_required_document_to_client_list: a document type that allows one
 * document only does not have its document yet. `multiInstance` = the type
 * allows more than one document. `documents` = the lines of the type that are
 * documents: not an open line, not marked not required, not removed. Runs
 * before the evidence of the call is read.
 */
export function annualAddOneDocumentPerType(tool: string, multiInstance: boolean, documents: readonly { id: string; name: string }[]): string | null {
  if (!multiInstance && documents.length > 0) {
    return failed('annual_add_one_document_per_type', `${tool}: this document type allows one document only, and the list already has it: "${documents[0]!.name}", id ${documents[0]!.id}`);
  }
  return null;
}
