import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required with `proven_by_file_id` (and the annual report's
 * add_required_document_to_client_list): a file settles an open row only when
 * it is a self-evident file of this client. `kind` = the change the file is
 * cited for; `proof` = what the file proves as a self-evident file, absent
 * when it is not one. Any other file settles no row: the client is asked.
 */
export function settlingFileIsSelfEvident(what: string, fileId: string, kind: 'retire' | 'add' | 'resolve', proof: object | undefined): string | null {
  if (kind !== 'resolve' || proof) return null;
  return failed('settling_file_is_self_evident', `${what}: proven_by_file_id "${fileId}" is not a self-evident file of this client (a report of a known institution in the client's or spouse's name, marked "self-evident" in its content analysis) — a file alone settles no row; ask the client and quote their words`);
}
