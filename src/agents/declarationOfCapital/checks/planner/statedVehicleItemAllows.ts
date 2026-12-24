import { paperStatedBy } from '../../catalog.js';
import type { TypedRow } from '../../decisionSchema.js';
import type { StatementToolNames } from './statedCostItemAllows.js';
import { failed } from '../../../shared/checkFailure.js';

/** A vehicle-declaration row a statement may fill, or the reason it may not. */
function statedVehicleTargetFault(row: TypedRow | undefined, documentId: string, names: StatementToolNames): string | null {
  if (!row) return `document ${documentId} is not an already-resolved catalog row of this client`;
  const tool = paperStatedBy(row.paperKey);
  if (tool === 'state_cost') return `document ${documentId} is a property cost declaration — state it with ${names.cost}, not ${names.vehicle}`;
  if (tool !== 'state_vehicle') {
    return `document ${documentId} is not the client's vehicle declaration (paper ${row.paperKey ?? 'none'}) — only a vehicle declaration may be stated with ${names.vehicle}; every other item needs the document itself`;
  }
  if (row.status !== 'pending' && row.status !== 'stated') {
    return `document ${documentId} is ${row.status} — a vehicle statement fills an awaited or already stated declaration only`;
  }
  return null;
}

/**
 * state_vehicle (openspec `vehicle-declaration`): the target of a vehicle
 * statement is the client's vehicle declaration. `target` is one of two: an
 * existing item (`row` = the row with that id, absent when the client has
 * none), which must be a vehicle-declaration row that is pending or already
 * stated; or an instance added in the same turn, whose paper must be the
 * vehicle declaration. Runs first for every vehicle statement.
 */
export function statedVehicleItemAllows(what: string, target: { documentId: string; row: TypedRow | undefined } | { instance: { paperKey: string | null } }, names: StatementToolNames): string | null {
  if ('instance' in target) {
    const { instance } = target;
    const allowed = paperStatedBy(instance.paperKey) === 'state_vehicle';
    const fault = allowed
      ? null
      : `${what}: paper ${instance.paperKey ?? 'none'} is not the client's vehicle declaration — only a vehicle_declaration instance may carry vehicle facts`;
    return failed('stated_vehicle_item_allows', fault);
  }
  const fault = statedVehicleTargetFault(target.row, target.documentId, names);
  return failed('stated_vehicle_item_allows', fault && `${what}: ${fault}`);
}
