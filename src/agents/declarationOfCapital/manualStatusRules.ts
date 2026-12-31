import type { ClientRow, DocumentStatus, GoalStatus } from '../../db/types.js';
import { documentsStatusInputOf, dotStateOf, type DotState } from '../shared/mondayDocumentsStatus.js';
import { isListSettled, isSettledStatus } from './goalCompletion.js';

/**
 * The status a full admin sets by hand (openspec `manual-conversation-status`):
 * which request is accepted, and what it writes. Pure — manualStatus.ts makes
 * the write. The change is silent: nothing here, and nothing in the file that
 * applies it, sends a message, an email or a board label.
 */

/** The three states an admin may set. In progress is not one of them: that is a resume, and a resume is not silent. */
export const MANUAL_STATUS_TARGETS = ['complete', 'window_ended', 'refused'] as const;
export type ManualStatusTarget = (typeof MANUAL_STATUS_TARGETS)[number];

export function isManualStatusTarget(value: unknown): value is ManualStatusTarget {
  return typeof value === 'string' && (MANUAL_STATUS_TARGETS as readonly string[]).includes(value);
}

/** The keys of `clients.agent_fields` the change stamps with the time of the change, or removes. */
export type ManualStatusField = 'overdue_stopped_at' | 'overdue_notified_at' | 'declined_at' | 'status_set_by_hand_at';

/** The one UPDATE of a change by hand (queries/clients.ts `setStatusByHand`). */
export interface ManualStatusWrite {
  goalStatus: GoalStatus;
  /** True = pause the client; false = leave the flag as it is. */
  pause: boolean;
  stamp: ManualStatusField[];
  remove: ManualStatusField[];
}

export type ManualStatusRefusal =
  | { code: 'client_not_found' }
  | { code: 'already_complete' }
  | { code: 'list_not_settled'; unsettledRows: number };

export type ManualStatusDecision =
  | ({ kind: 'refused' } & ManualStatusRefusal)
  | { kind: 'unchanged'; from: DotState; to: DotState }
  | { kind: 'change'; from: DotState; to: DotState; write: ManualStatusWrite };

const DOT_OF_TARGET: Record<ManualStatusTarget, DotState> = {
  complete: 'done',
  window_ended: 'window_ended',
  refused: 'refused',
};

/**
 * What each state writes. Window ended and refused write the fields the
 * agent's own stops write (markOverdueStopped, markDeclined), so the dot, the
 * resume and the due-date route work with no change. Every state carries the
 * mark `status_set_by_hand_at`: the handoff notice skips a client that has it.
 */
const WRITE_OF_TARGET: Record<ManualStatusTarget, ManualStatusWrite> = {
  complete: { goalStatus: 'complete', pause: false, stamp: ['status_set_by_hand_at'], remove: ['overdue_stopped_at', 'declined_at'] },
  window_ended: {
    goalStatus: 'pending',
    pause: true,
    stamp: ['overdue_stopped_at', 'overdue_notified_at', 'status_set_by_hand_at'],
    remove: ['declined_at'],
  },
  refused: { goalStatus: 'pending', pause: true, stamp: ['declined_at', 'status_set_by_hand_at'], remove: ['overdue_stopped_at'] },
};

/** The dot state of a client row, by the rule the dot itself uses. */
export function dotStateOfClient(client: Pick<ClientRow, 'goal_status' | 'agent_fields'>): DotState {
  return dotStateOf(documentsStatusInputOf(client));
}

/**
 * Is the change accepted, and what does it write? In order: a deleted client
 * is not found; the state the client already has changes nothing; a complete
 * client is not changed by hand; complete needs a settled list (so a green
 * dot keeps meaning "every document is in", and no later change of a row
 * reopens the goal and wakes the agent).
 */
export function manualStatusChange(
  client: Pick<ClientRow, 'goal_status' | 'agent_fields' | 'deleted_at'>,
  documents: readonly { status: DocumentStatus }[],
  target: ManualStatusTarget,
): ManualStatusDecision {
  if (client.deleted_at !== null) return { kind: 'refused', code: 'client_not_found' };
  const from = dotStateOfClient(client);
  const to = DOT_OF_TARGET[target];
  if (from === to) return { kind: 'unchanged', from, to };
  if (client.goal_status === 'complete') return { kind: 'refused', code: 'already_complete' };
  if (target === 'complete' && !isListSettled(documents)) {
    return { kind: 'refused', code: 'list_not_settled', unsettledRows: documents.filter((d) => !isSettledStatus(d.status)).length };
  }
  return { kind: 'change', from, to, write: WRITE_OF_TARGET[target] };
}
