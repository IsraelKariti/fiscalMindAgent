import { failed } from '../../../shared/checkFailure.js';

/**
 * state_cost: one unit states the cost of an existing item once. `seen` = the
 * ids of the items the earlier stated costs of the unit target.
 */
export function stateCostItemOnce(tool: string, entry: { document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.document_id) ? failed('state_cost_item_once', `${tool}: two calls of this turn state a cost for document ${entry.document_id} — send one call per document`) : null;
}
