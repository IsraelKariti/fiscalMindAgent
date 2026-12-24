import { isSplitParent } from '../../../shared/fileEvidence.js';
import type { ClientFileRow } from '../../../../db/types.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * attach_received_file_to_required_document: the file is not a file that held
 * several documents and was cut into parts. Such a file is kept only as the
 * original the client sent; each of its parts is attached on its own.
 */
export function annualAttachFileNotCut(tool: string, fileId: string, file: ClientFileRow): string | null {
  return isSplitParent(file) ? failed('annual_attach_file_not_cut', `${tool}: file ${fileId} holds several documents and was cut into parts — attach each part on its own`) : null;
}
