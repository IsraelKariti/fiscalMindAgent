/**
 * wait (openspec `wait-for-team-answer`): the run ends with no message only
 * with a reason. `reason` is trimmed; it is not judged beyond being there.
 * `calledAs` is the name the model called the tool by, when the agent type
 * gives its tools names of their own: the refusal then asks why no message is
 * needed. Runs after the ending rule.
 */
export function endingWaitHasReason(tool: string, reason: string, calledAs: string | undefined): string | null {
  return reason === '' ? `${tool}: the reason is empty — say in one short sentence ${calledAs ? 'why no message is needed' : 'what you are waiting for'}` : null;
}
