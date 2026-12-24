import { paperStatedBy } from '../../catalog.js';
import type { TypedRow } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/** A pending cost-declaration row a cost may be stated on, or the reason it may not. */
/** The names the type offers the two statement tools under: the refusals name them as the model knows them. */
export interface StatementToolNames {
  cost: string;
  vehicle: string;
}

function statedCostTargetFault(row: TypedRow | undefined, documentId: string, names: StatementToolNames): string | null {
  if (!row) return `document ${documentId} is not an already-resolved catalog row of this client`;
  const tool = paperStatedBy(row.paperKey);
  if (tool === 'state_vehicle') {
    return `document ${documentId} is the client's vehicle declaration — a vehicle is stated with ${names.vehicle}, not ${names.cost}`;
  }
  if (tool !== 'state_cost') {
    return `document ${documentId} is not a cost declaration (paper ${row.paperKey ?? 'none'}) — only a cost declaration may be stated in the chat; every other item needs the document itself`;
  }
  if (row.status !== 'pending') return `document ${documentId} is ${row.status}, not pending — a stated cost closes an awaited item only`;
  return null;
}

/**
 * state_cost (openspec `chat-stated-cost`): the target of a stated cost is a
 * cost declaration that is still awaited. `target` is one of two: an existing
 * item (`row` = the row with that id, absent when the client has none), which
 * must be a pending cost-declaration row; or an instance added in the same
 * turn, whose paper must be a cost declaration. A vehicle declaration is
 * stated with state_vehicle. Runs first for every stated cost.
 */
export function statedCostItemAllows(what: string, target: { documentId: string; row: TypedRow | undefined } | { instance: { paperKey: string | null } }, names: StatementToolNames): string | null {
  if ('instance' in target) {
    const { instance } = target;
    const tool = paperStatedBy(instance.paperKey);
    const allowed = tool === 'state_cost';
    const fault = allowed
      ? null
      : tool === 'state_vehicle'
        ? `${what}: paper vehicle_declaration is the client's vehicle declaration — a vehicle is stated with ${names.vehicle}, not ${names.cost}`
        : `${what}: paper ${instance.paperKey ?? 'none'} is not a cost declaration — only a cost declaration may be stated in the chat`;
    return failed('stated_cost_item_allows', fault);
  }
  const fault = statedCostTargetFault(target.row, target.documentId, names);
  return failed('stated_cost_item_allows', fault && `${what}: ${fault}`);
}
