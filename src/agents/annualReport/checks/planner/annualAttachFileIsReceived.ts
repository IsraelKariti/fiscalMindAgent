import { failed } from '../../../shared/checkFailure.js';

/**
 * attach_received_file_to_required_document: `file_id` is the id of a file
 * this client sent. The first check of the tool. `file` = the received file
 * with that id; absent when the client has none.
 */
export function annualAttachFileIsReceived(tool: string, fileId: string, file: object | undefined): string | null {
  return file ? null : failed('annual_attach_file_is_received', `${tool}: file ${fileId} is not a received file of this client`);
}
