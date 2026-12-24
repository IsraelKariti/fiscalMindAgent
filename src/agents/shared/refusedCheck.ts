import { CODE_CHECKS } from './codeChecks.js';

/**
 * The code check that refused a tool call, as the step modal shows it
 * (openspec `conversation-trace`, "The modal of a tool-call step shows the
 * call, the answer and the refusal"). The step stores only the id of the check
 * (`refusedBy`, written with the step from checkFailure.ts); the Hebrew name
 * and line come from the list of code checks when the step is served, so a
 * wording change of a check shows on the steps stored before it too.
 */
export interface RefusedCheck {
  id: string;
  /** Hebrew: the short name of what must hold. null when the id is no longer in the list. */
  nameHe: string | null;
  /** Hebrew: one line on what the check checks. null when the id is no longer in the list. */
  checksHe: string | null;
  /** The agent type of the step's instance: the page of the check is `#/agents/<agentType>/checks/<id>`. */
  agentType: string | null;
}

const BY_ID = new Map(CODE_CHECKS.map((check) => [check.id, check]));

/** The check a step names in `refusedBy`, or null when the step names none. */
export function refusedCheckOf(detail: Record<string, unknown>, agentType: string | null): RefusedCheck | null {
  const id = detail['refusedBy'];
  if (typeof id !== 'string' || id === '') return null;
  const check = BY_ID.get(id);
  return { id, nameHe: check?.nameHe ?? null, checksHe: check?.checksHe ?? null, agentType };
}
