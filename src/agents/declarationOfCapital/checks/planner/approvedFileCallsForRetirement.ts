import { failed } from '../../../shared/checkFailure.js';

/** The papers a private seller's approved contract makes redundant. */
const PAPERS_RETIRED_BY_PRIVATE_SELLER = new Set(['payments_appendix', 'builder_payments_report']);

/**
 * retire_document with `proven_by_file_id`: the retirement is the consequence
 * of what the approved property paper proved. A private seller retires the
 * payments appendix or the builder report, and nothing else. `change.row` =
 * the row the call retires.
 */
export function approvedFileCallsForRetirement(what: string, approved: { sellerKind: string | null }, change: { row: { id: string; paperKey?: string | null } }): string | null {
  const paper = change.row.paperKey ?? null;
  if (approved.sellerKind !== 'private' || paper === null || !PAPERS_RETIRED_BY_PRIVATE_SELLER.has(paper)) {
    return failed('approved_file_calls_for_retirement', `${what}: the approved file proves nothing that calls for retiring document ${change.row.id} — a private seller retires only a payments appendix or a builder report`);
  }
  return null;
}
