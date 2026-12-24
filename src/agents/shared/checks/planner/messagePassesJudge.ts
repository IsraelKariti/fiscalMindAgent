/**
 * validate_message, on a message the planner wrote (openspec `message-judge`,
 * "A failed judgment refuses the message in blocking mode"): the message judge
 * failed no judgment. The text is the refusal the planner reads as the result
 * of its message call: every failed judgment by its key, with the reason and
 * the quote of the judge. Runs only when the judge ran and its answer passed
 * validate_message_judge.
 */
export function messagePassesJudge(tool: string, failed: readonly { key: string; reason: string; evidence: string }[]): string | null {
  if (failed.length === 0) return null;
  const faults = failed.map((f) => `${f.key}: ${f.reason.trim()} (quote: "${f.evidence.trim()}")`).join('; ');
  return `${tool}: the message judge failed ${faults} — nothing was sent; write the message again without this fault`;
}
