import type { ClientFile } from '../api.js';

/**
 * One place in the conversation timeline where a file can be shown:
 * - `chip`: the chip of the file with this id (on a message bubble, or under
 *   the split step row that produced it);
 * - `message`: the bubble of the message with this id.
 */
export type FileOriginTarget = { kind: 'chip'; fileId: string } | { kind: 'message'; messageId: string };

/**
 * Where the conversation shows the place a file was created, in order of
 * preference (openspec `file-origin-jump`). The timeline takes the first one
 * that is on screen:
 * 1. the file's own chip — on the client's message for a file the client sent,
 *    on the agent's delivery message for a file downloaded from a website, and
 *    under the `validate_file_split` row for a child cut out of a larger file
 *    (a row only an admin with the code-steps toggle sees);
 * 2. a child only: the chip of the file it was cut out of;
 * 3. the bubble of the file's message, for a file the timeline lists no chip
 *    for (a small image that is not shown on its message).
 * A file with no message and no parent has only its own chip to try.
 */
export function fileOriginTargets(file: ClientFile, files: readonly ClientFile[]): FileOriginTarget[] {
  const targets: FileOriginTarget[] = [{ kind: 'chip', fileId: file.id }];
  const parent = file.parent_file_id ? files.find((f) => f.id === file.parent_file_id) : undefined;
  if (parent) targets.push({ kind: 'chip', fileId: parent.id });
  const messageId = file.message_id ?? parent?.message_id ?? null;
  if (messageId) targets.push({ kind: 'message', messageId });
  return targets;
}

/** The DOM selector of a target inside the timeline list. */
export function fileOriginSelector(target: FileOriginTarget): string {
  return target.kind === 'chip' ? `[data-file-id="${cssEscape(target.fileId)}"]` : `#message-${cssEscape(target.messageId)}`;
}

/**
 * `CSS.escape` in the browser; ids are UUIDs, so the plain value is right where
 * it is missing (tests). Read off `globalThis` because the tests compile this
 * module without the DOM types.
 */
function cssEscape(value: string): string {
  const css = (globalThis as { CSS?: { escape?: (v: string) => string } }).CSS;
  return css?.escape ? css.escape(value) : value;
}
