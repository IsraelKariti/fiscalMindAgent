import { failed } from '../../../shared/checkFailure.js';

/**
 * add_required_document_to_client_list: the client has a document list. The
 * first check of the tool: it runs before any value of the call is read.
 * `intake` = the part of the run's context that is built from the list; absent
 * for a client with no list.
 */
export function annualAddClientHasDocumentList(tool: string, intake: object | undefined): string | null {
  return intake ? null : failed('annual_add_client_has_document_list', `${tool}: this client has no document list`);
}
