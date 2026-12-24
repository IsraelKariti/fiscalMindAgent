/**
 * What the agent is doing for a client right now, as the conversation
 * timeline shows it (openspec `turn-activity-states`). Pure: the page passes
 * the client read and the clock; tests run it without React.
 *
 * - 'held'       — a provider outage holds the client's work (calm notice, no retry)
 * - 'failed'     — the last planning attempt threw (notice + Retry)
 * - 'processing' — the turn's inputs are being analyzed (fresh processing stamp)
 * - 'drafting'   — a planner run is writing the message (fresh drafting stamp)
 * - 'stuck'      — a stamp went stale, or nothing is queued, scheduled or
 *                  happening for the stale limit (notice + Retry)
 * - 'waiting'    — a planner run is queued for later (quiet window, after-send
 *                  wait): the timeline shows nothing
 * - 'chosen_wait' — the agent's last run ended waiting by its own choice
 *                  (openspec `wait-for-team-answer`): a calm notice with the
 *                  reason, never 'stuck', however long it lasts
 * - 'idle'       — nothing queued or stamped, but too recent to call stuck:
 *                  the timeline shows nothing
 * - null         — the goal is not open, the client is deleted, paused and
 *                  handed off (due date passed, or declined), or paused with
 *                  no held first draft: the other notices (handed off, paused,
 *                  complete) apply
 */
export type TurnActivity = 'held' | 'failed' | 'processing' | 'drafting' | 'stuck' | 'waiting' | 'chosen_wait' | 'idle' | null;

/** A stamp older than this is an attempt that died mid-flight (one planner call, a file, a verification each take far less). */
export const ACTIVITY_STALE_MS = 3 * 60_000;

export interface TurnActivityInput {
  client: {
    goal_status: string;
    paused: boolean;
    /** Paused because the client was handed to the accountant: the due date passed (openspec `collection-window`) or the client declined (openspec `client-decline`). */
    handedOff: boolean;
    deletedAt: string | null;
    drafting_since: string | null;
    processing_since?: string | null;
    draft_failed_at: string | null;
    outage_held_at: string | null;
    /** The last planner run ended on `wait`, and nothing has run since. */
    waiting_since?: string | null;
  };
  /** A send is scheduled: the agent is between turns, nothing to show here. */
  hasScheduled: boolean;
  /** When the queued planner run is due; null = none queued. */
  planWaitUntil: string | null;
  /** The newest timeline activity (last message), for the lost-run stale check; null when the thread is empty. */
  lastActivityAt: string | null;
  now: number;
}

export function resolveTurnActivity(input: TurnActivityInput): TurnActivity {
  const { client, now } = input;
  if (client.deletedAt != null || client.goal_status !== 'pending' || input.hasScheduled) return null;
  const drafting = client.drafting_since != null;
  const processing = client.processing_since != null;
  const failed = client.draft_failed_at != null;
  // A handed-off client shows its handed-off notice (with Resume) whatever a
  // planner attempt left behind: a stale failure, a stale stamp or an outage
  // hold would otherwise outrank it and offer a Retry the server refuses.
  if (client.paused && client.handedOff) return null;
  // A paused client has nothing to show — except a never-contacted client whose
  // first message is being drafted and held (openspec `first-message-approval`).
  if (client.paused && !drafting && !failed) return null;
  if (client.outage_held_at != null) return 'held';
  if (failed) return 'failed';
  const ageOf = (iso: string): number => now - new Date(iso).getTime();
  if (drafting) return ageOf(client.drafting_since!) > ACTIVITY_STALE_MS ? 'stuck' : 'drafting';
  if (processing) return ageOf(client.processing_since!) > ACTIVITY_STALE_MS ? 'stuck' : 'processing';
  if (input.planWaitUntil != null) return 'waiting';
  // The agent chose to wait: not a lost run, whatever the age of the last message.
  if (client.waiting_since != null) return 'chosen_wait';
  // Nothing stamped, queued or scheduled: a lost run once it has been quiet long enough.
  if (input.lastActivityAt != null && ageOf(input.lastActivityAt) > ACTIVITY_STALE_MS) return 'stuck';
  return 'idle';
}

/**
 * Whether the conversation header shows its own pause control (openspec
 * `conversation-pause`): the goal is open, the client is not paused, the view
 * is not read-only (a deleted client) and no scheduled bubble carries the
 * control — a scheduled message has its own pause button, and a scheduled
 * draft held for admin review deliberately has none (openspec
 * `review-wait-visibility`), so the header shows none either.
 */
/** What the turn being processed holds: one message, several messages, or at least one file. */
export type ProcessingInputs = 'message' | 'messages' | 'files';

/**
 * What the "processing" notice names (openspec `turn-activity-states`): the
 * client's messages after the agent's last message. A turn with no file must
 * not say "files", and one message is not "messages".
 */
export function processingInputsOf(
  messages: readonly { id: string; direction: 'inbound' | 'outbound'; sent_at: string | null; created_at: string }[],
  hasFiles: (messageId: string) => boolean,
): ProcessingInputs {
  const at = (m: { sent_at: string | null; created_at: string }): number => new Date(m.sent_at ?? m.created_at).getTime();
  const lastOutbound = Math.max(-Infinity, ...messages.filter((m) => m.direction === 'outbound').map(at));
  const turn = messages.filter((m) => m.direction === 'inbound' && at(m) > lastOutbound);
  if (turn.some((m) => hasFiles(m.id))) return 'files';
  return turn.length > 1 ? 'messages' : 'message';
}

export function showHeaderPause(input: { readOnly: boolean; goalStatus: string; paused: boolean; hasScheduled: boolean }): boolean {
  return !input.readOnly && input.goalStatus === 'pending' && !input.paused && !input.hasScheduled;
}
