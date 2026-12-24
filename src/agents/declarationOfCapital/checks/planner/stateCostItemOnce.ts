import { failed } from '../../../shared/checkFailure.js';

/**
 * state_cost: one unit states the cost of an existing item once. `seen` = the
 * ids of the items the earlier stated costs of the unit target.
 */
export function stateCostItemOnce(entry: { document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.document_id) ? failed('state_cost_item_once', `stated_costs targets document ${entry.document_id} twice`) : null;
}
