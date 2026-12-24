import { failed } from '../../../shared/checkFailure.js';

/**
 * add_required_document_to_client_list: when a file stands as the proof
 * instead of the client's quote, it is a self-evident file. `source` = the
 * kind of proof the shared rule accepted; null for a quote of the client.
 * Runs after the shared rule that reads `proven_by_file_id`
 * (decisionSchema.ts `validateProvenByFile`).
 *
 * No input reaches the failure today: for this tool the shared rule accepts a
 * self-evident file only, and refuses every other file with its own text.
 */
export function annualAddFileProvesDocumentType(what: string, provenBy: string, source: string | null): string | null {
  return source !== null && source !== 'self_evident_file' ? failed('annual_add_file_proves_document_type', `${what}: file ${provenBy} proves no document of this type — quote the client instead`) : null;
}
