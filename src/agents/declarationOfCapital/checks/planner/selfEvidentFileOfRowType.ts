import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required and add_instance with `proven_by_file_id`: a self-evident file
 * settles or adds to the row of its own document type only. `proof` = what
 * the file proves; `row` = the row the call targets.
 */
export function selfEvidentFileOfRowType(what: string, fileId: string, proof: { typeKey: string }, row: { typeKey: string | null }): string | null {
  if (row.typeKey === proof.typeKey) return null;
  return failed('self_evident_file_of_row_type', `${what}: the self-evident file ${fileId} is a ${proof.typeKey} document — it may only settle or add to the ${proof.typeKey} row, not to this ${row.typeKey ?? 'ad-hoc'} row`);
}
