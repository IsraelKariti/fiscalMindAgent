import type { TurnActivity } from './turnActivity.js';

/**
 * How a paused client is shown (openspec `conversation-pause`). Pure: the page
 * passes the client read and the clock; tests run it without React.
 *
 * A paused client shows one line at the end of the timeline and nothing of its
 * preserved message. The message and its timing are read in the modal that
 * Resume opens.
 */

/** What the paused line says; null = no line. */
export type PausedLine = 'paused' | 'overdue' | 'declined' | null;

/**
 * The line a paused client's timeline ends with, whether or not a message is
 * preserved. A client stopped by the due date (openspec `collection-window`)
 * or by a decline (openspec `client-decline`) keeps that stop's explanation.
 * No line while a notice of the agent's turn is shown: the drafting or
 * failed-draft notice of a held first message (openspec `first-message-approval`).
 */
export function pausedLine(input: {
  paused: boolean;
  goalStatus: string;
  activity: TurnActivity;
  overdueStopped: boolean;
  declined: boolean;
}): PausedLine {
  if (!input.paused || input.goalStatus !== 'pending' || input.activity != null) return null;
  if (input.declined) return 'declined';
  if (input.overdueStopped) return 'overdue';
  return 'paused';
}

/**
 * Which timing the resume modal states for the preserved message:
 * - 'awaiting_approval': the message waits for the admin (openspec
 *   `review-wait-visibility`). The resume sends nothing, whatever the clock
 *   says, so this wins over the two below.
 * - 'send_now': the planned time has passed — the resume sends the message at once.
 * - 'scheduled': the planned time is ahead — the resume sends it at that time.
 */
export type ResumeTiming = 'scheduled' | 'send_now' | 'awaiting_approval';

export function resumeTiming(input: { scheduledFor: string; reviewPending: boolean; now: number }): ResumeTiming {
  if (input.reviewPending) return 'awaiting_approval';
  return Date.parse(input.scheduledFor) > input.now ? 'scheduled' : 'send_now';
}
