import { failed } from '../../../shared/checkFailure.js';

/**
 * set_required, set_company, retire_document, state_cost, state_vehicle: a
 * turn calls each of these tools once per row. `targets` holds the rows the
 * earlier calls of the turn named, as "<tool>:<row id>"; the second call of
 * the same tool on the same row is refused by name. Runs before the rules of
 * the tool itself, and only for a call that names a row.
 */
export function runOneCallPerRow(tool: string, targetId: string, targets: ReadonlySet<string>): string | null {
  return targets.has(`${tool}:${targetId}`) ? failed('run_one_call_per_row', `${tool} targets document ${targetId} twice in this turn — one call per row`) : null;
}
