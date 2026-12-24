import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required with resolution not_required: the row is still unresolved. A
 * row that is already not_required may only be reopened to required.
 */
export function notRequiredRowIsUnresolved(tool: string, entry: { document_id: string }, row: { status: string }): string | null {
  return row.status !== 'unresolved' ? failed('not_required_row_is_unresolved', `${tool}: document ${entry.document_id} is already not_required — there is nothing to change`) : null;
}
