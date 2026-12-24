import { failed } from '../../checkFailure.js';

/**
 * validate_message, on a message the planner wrote (openspec `message-judge`,
 * "A failed judgment refuses the message in blocking mode"): the message judge
 * failed no judgment. The text is the refusal the planner reads as the result
 * of its message call: every failed judgment by its key, with the reason and
 * the quote of the judge. Runs only when the judge ran and its answer passed
 * validate_message_judge.
 */
export function messagePassesJudge(tool: string, judgments: readonly { key: string; reason: string; evidence: string }[]): string | null {
  if (judgments.length === 0) return null;
  const faults = judgments.map((f) => `${f.key}: ${f.reason.trim()} (quote: "${f.evidence.trim()}")`).join('; ');
  return failed('message_passes_judge', `${tool}: the message judge failed ${faults} — nothing was sent; write the message again without this fault`);
}
