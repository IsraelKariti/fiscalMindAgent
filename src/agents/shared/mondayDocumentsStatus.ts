/**
 * The documents status column (openspec `monday-documents-status`): a second
 * board status column that mirrors the client dot of the workspace. One label
 * per dot state, chosen with the dot's own precedence (web/src/format.ts
 * `clientDotState`): refused > done > window ended > in progress. The label is
 * always derived from the client's stored state after an event, never from
 * the event's name, so every call site is trivially correct.
 */

/** In progress (blue dot): the agent is collecting, paused, held or never contacted. */
export const MONDAY_DOCS_IN_PROGRESS = 'בטיפול סוכן';
/** Complete (green dot): every document is in. */
export const MONDAY_DOCS_COMPLETE = 'הושלם בהצלחה';
/** Refused (red dot): the client declined the WhatsApp collection. */
export const MONDAY_DOCS_REFUSED = 'סירוב סוכן';
/** Window ended (orange dot): the due date passed with documents missing. */
export const MONDAY_DOCS_WINDOW_ENDED = 'הסתיים חלקית';

export interface DocumentsStatusInput {
  goal_status: 'pending' | 'complete';
  /** `agent_fields.declined_at` is set. */
  declined: boolean;
  /** `agent_fields.overdue_stopped_at` is set. */
  overdueStopped: boolean;
}

/** The four states of the client dot, by the names the web uses (web/src/format.ts `ClientDotState`). */
export type DotState = 'in_progress' | 'done' | 'window_ended' | 'refused';

/** The dot state of a client's stored facts — the server twin of the web's `clientDotState`, same precedence. */
export function dotStateOf(client: DocumentsStatusInput): DotState {
  if (client.declined && client.goal_status === 'pending') return 'refused';
  if (client.goal_status === 'complete') return 'done';
  if (client.overdueStopped) return 'window_ended';
  return 'in_progress';
}

const LABEL_OF_STATE: Record<DotState, string> = {
  refused: MONDAY_DOCS_REFUSED,
  done: MONDAY_DOCS_COMPLETE,
  window_ended: MONDAY_DOCS_WINDOW_ENDED,
  in_progress: MONDAY_DOCS_IN_PROGRESS,
};

/** The label the documents status column shows for a client's state — same rule and precedence as the dot. */
export function documentsStatusLabelOf(client: DocumentsStatusInput): string {
  return LABEL_OF_STATE[dotStateOf(client)];
}

/** The stored facts behind the dot, read off a client row's `agent_fields`. */
export function documentsStatusInputOf(client: { goal_status: 'pending' | 'complete'; agent_fields: Record<string, unknown> }): DocumentsStatusInput {
  return {
    goal_status: client.goal_status,
    declined: typeof client.agent_fields['declined_at'] === 'string',
    overdueStopped: typeof client.agent_fields['overdue_stopped_at'] === 'string',
  };
}
