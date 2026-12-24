import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required with resolution not_required: a row is settled as not needed
 * on the client's own words, never on a file. Fails when the call gives a
 * file id (`proven_by_file_id`) and no quote.
 */
export function notRequiredNotOnFile(tool: string, entry: { document_id: string; evidence: object | null }, provenByFileId: string): string | null {
  if (entry.evidence === null && provenByFileId !== '') {
    return failed('not_required_not_on_file', `${tool} (not_required) of ${entry.document_id}: a file never settles a row as not needed — quote the client's own words`);
  }
  return null;
}
