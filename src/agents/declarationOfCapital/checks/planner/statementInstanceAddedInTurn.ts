import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, the calls of one turn put together: a stated cost or a
 * vehicle statement that names a new item by its name finds an add_instance
 * call of the same turn with exactly that name. `tool` is state_cost or
 * state_vehicle.
 */
export function statementInstanceAddedInTurn(tool: string, instanceName: string, found: boolean, addTool: string): string | null {
  if (found) return null;
  return failed('statement_instance_added_in_turn', `${tool} names instance "${instanceName}" but no ${addTool} call of this turn has that name — use the exact name of the ${addTool} call of the same turn, or the document id an earlier turn's ${addTool} result returned`);
}
