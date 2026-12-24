import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, `tool_calls`: the call names a tool of the list that was
 * sent with the request. Runs for every call of a turn, before anything else.
 * The text lists the tools; a call of `conclude` also gets the hint that a run
 * ends on a terminal tool.
 */
export function toolIsOffered(call: { name: string }, tools: readonly { name: string }[], terminalTools: readonly string[]): string | null {
  if (tools.some((t) => t.name === call.name)) return null;
  const hint = call.name === 'conclude' ? ` — there is no conclude: the run ends on a terminal tool (${terminalTools.join(', ')})` : '';
  return failed('tool_is_offered', `tool "${call.name}" is not offered in this request${hint} — the tools are: ${tools.map((t) => t.name).join(', ')}`);
}
