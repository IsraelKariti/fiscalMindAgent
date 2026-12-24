/** One tool call of a planner run, with the result text the planner received for it. */
export interface RunCallLine {
  /** The turn of the run that made the call (1-based). */
  turn: number;
  /** The tool name the model called. */
  name: string;
  args: Record<string, unknown>;
  result: string;
}

/**
 * Builds the CALLS OF THE RUN section of the message judge's input: one block
 * per tool call the planner made in this run before the message, in order,
 * with its arguments and the result the planner received. A run with no
 * earlier call gives one fixed line.
 */
export function runCallLines(calls: readonly RunCallLine[]): string {
  if (calls.length === 0) return '(the planner made no tool call in this run before the message)';
  return calls.map((call) => `turn ${call.turn} · ${call.name}\narguments: ${JSON.stringify(call.args)}\nresult: ${call.result}`).join('\n\n');
}
