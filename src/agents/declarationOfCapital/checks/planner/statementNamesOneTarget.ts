import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, the calls of one turn put together: a stated cost or a
 * vehicle statement names exactly one target. It is either the id of an
 * existing list item, or the name of an item that an add_instance call of
 * the same turn adds; not both, and not none. `tool` is state_cost or
 * state_vehicle.
 */
export function statementNamesOneTarget(tool: string, documentId: string, instanceName: string): string | null {
  if ((documentId === '') !== (instanceName === '')) return null;
  return failed('statement_names_one_target', `${tool} names exactly one target: document_id for an existing item, or instance_name for an item added in this turn`);
}
