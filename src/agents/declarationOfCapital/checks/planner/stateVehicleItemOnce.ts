import { failed } from '../../../shared/checkFailure.js';

/**
 * state_vehicle: one unit states the facts of an existing item once; several
 * facts of one vehicle go in one call. `seen` = the ids of the items the
 * earlier vehicle statements of the unit target.
 */
export function stateVehicleItemOnce(tool: string, entry: { document_id: string }, seen: ReadonlySet<string>): string | null {
  return seen.has(entry.document_id) ? failed('state_vehicle_item_once', `${tool}: two calls of this turn state vehicle details for document ${entry.document_id} — put all the details in one call`) : null;
}
