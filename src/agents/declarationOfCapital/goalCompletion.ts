import type { DocumentStatus, GoalStatus } from '../../db/types.js';

/**
 * When the declaration goal is complete (openspec `declaration-completion`):
 * every row of the list is settled. No confirmation from the client is part
 * of the rule. Pure — shared by the planner (plan.ts, `goal_complete`) and by
 * the accountant's manual change (router.ts, `onDocumentsChanged`).
 */

/** A settled row: approved, stated in the chat, not needed, or retired. The verification pipeline (or the client's checked statement), not receipt, is what closes a document. */
export function isSettledStatus(status: DocumentStatus): boolean {
  return status === 'approved' || status === 'stated' || status === 'not_required' || status === 'retired';
}

/** Every row is settled; a client with no rows is never "settled" by this rule. */
export function isListSettled(documents: readonly { status: DocumentStatus }[]): boolean {
  return documents.length > 0 && documents.every((d) => isSettledStatus(d.status));
}

/** What a manual change of the list does to the goal: complete it, reopen it, or leave it. */
export type GoalTransition = 'complete' | 'reopen' | 'none';

export function goalTransitionAfterChange(documents: readonly { status: DocumentStatus }[], goalStatus: GoalStatus): GoalTransition {
  const settled = isListSettled(documents);
  if (settled && goalStatus === 'pending') return 'complete';
  if (!settled && goalStatus === 'complete') return 'reopen';
  return 'none';
}
