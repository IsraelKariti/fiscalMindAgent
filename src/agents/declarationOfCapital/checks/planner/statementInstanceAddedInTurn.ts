/**
 * validate_message, the calls of one turn put together: a stated cost or a
 * vehicle statement that names a new item by its name finds an add_instance
 * call of the same turn with exactly that name. `tool` is state_cost or
 * state_vehicle.
 */
export function statementInstanceAddedInTurn(tool: string, instanceName: string, found: boolean): string | null {
  if (found) return null;
  return `${tool} names instance "${instanceName}" but no add_instance call of this turn has that name — use the exact name of the add_instance call of the same turn, or the document id an earlier turn's add_instance result returned`;
}
