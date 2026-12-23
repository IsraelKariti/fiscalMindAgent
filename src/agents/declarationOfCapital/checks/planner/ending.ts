/**
 * validate_message, `ending`: a planner run ends with exactly one accepted
 * terminal call (a message, goal_complete, client_declined or wait). Runs when
 * the tool loop stops. A run that reached the turn cap, or made two turns in
 * a row without a tool call, has no ending: the run fails loudly, and what it
 * already applied stands.
 */
export function ending(ended: 'terminal' | 'cap' | 'no_ending', turns: number): string | null {
  if (ended === 'terminal') return null;
  return ended === 'cap'
    ? `the run made ${turns} turns without an accepted terminal call (the turn cap)`
    : 'two turns without a tool call: the run has no ending (no message, no goal_complete, no client_declined, no wait)';
}
