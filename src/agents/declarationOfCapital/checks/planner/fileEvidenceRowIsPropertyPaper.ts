import { failed } from '../../../shared/checkFailure.js';

/**
 * add_instance and retire_document with `proven_by_file_id`: a file that is
 * not self-evident stands as evidence only for a row of a property
 * (`real_estate`), for its payments appendix (openspec
 * `real-estate-goal-driven-clarification`). `row` = the row the call targets.
 */
export function fileEvidenceRowIsPropertyPaper(what: string, fileId: string, row: { typeKey: string | null }): string | null {
  if (row.typeKey === 'real_estate') return null;
  return failed('file_evidence_row_is_property_paper', `${what}: proven_by_file_id "${fileId}" is not a self-evident file of this client (marked "self-evident" in its content analysis), and a file may otherwise stand as evidence only for a property's payments appendix — this row is not a property paper; ask the client and quote their words`);
}
