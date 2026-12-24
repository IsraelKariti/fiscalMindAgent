import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance and retire_document with `proven_by_file_id`: the cited file is
 * an approved property paper of this client. `approved` = the approved paper
 * with that file id; absent when the client has none.
 */
export function citedFileIsApprovedPropertyPaper(what: string, fileId: string, approved: object | undefined): string | null {
  return approved ? null : failed('cited_file_is_approved_property_paper', `${what}: proven_by_file_id "${fileId}" is not an approved property paper of this client — only an APPROVED file may be cited; quote the client instead`);
}
