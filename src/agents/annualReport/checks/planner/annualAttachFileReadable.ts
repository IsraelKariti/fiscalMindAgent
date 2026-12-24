import { isQuarantined } from '../../../shared/fileEvidence.js';
import type { ClientFileRow } from '../../../../db/types.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * attach_received_file_to_required_document: the file could be read safely.
 * A file the security screen blocked, a file whose content analysis suspects
 * instructions to the system, and a file that is not legible count as no
 * document.
 */
export function annualAttachFileReadable(tool: string, fileId: string, file: ClientFileRow): string | null {
  return isQuarantined(file) ? failed('annual_attach_file_readable', `${tool}: file ${fileId} could not be read safely, so it counts as no document — ask the client to send it again`) : null;
}
