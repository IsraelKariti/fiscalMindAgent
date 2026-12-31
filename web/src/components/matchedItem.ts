/**
 * The item a `file_classification` answer matched (openspec
 * `conversation-trace`): the answer names the item only by its id
 * (`matched_document_id`), and the request of the same call holds one line per
 * item of the client's list, `[id: <id>] <name> — <description> (…)`. This
 * finds that line, so the call modal can show which item the id is.
 *
 * It reads only what the call itself recorded: the item as the model received
 * it, and nothing of what the code did with the match afterwards.
 * Pure (no React, no window) so it is unit-tested from the root test suite.
 */

export type MatchedItem =
  /** The answer names an item the request holds: its id and its line, without the id marker. */
  | { kind: 'item'; id: string; line: string }
  /** The answer names no item. */
  | { kind: 'none' }
  /** The answer names an id that no item line of the request holds. */
  | { kind: 'unknown'; id: string };

const CLASSIFICATION_STAGE = 'file_classification';

/**
 * What the call modal shows about the matched item, or null when it shows
 * nothing: another stage, no answer, an answer that is not one JSON object, or
 * an answer without the `matched_document_id` key.
 */
export function matchedItemOf(stage: string, systemInstruction: string | null | undefined, answer: string | null | undefined): MatchedItem | null {
  if (stage !== CLASSIFICATION_STAGE) return null;
  if (!answer || answer.trim() === '') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(answer);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (!('matched_document_id' in parsed)) return null;
  const id = (parsed as Record<string, unknown>)['matched_document_id'];
  // An empty text names no item, like null.
  if (id === null || (typeof id === 'string' && id.trim() === '')) return { kind: 'none' };
  if (typeof id !== 'string') return null;
  const marker = `[id: ${id}]`;
  for (const raw of (systemInstruction ?? '').split(/\r?\n/)) {
    const line = raw.trimStart();
    if (line.startsWith(marker)) return { kind: 'item', id, line: line.slice(marker.length).trim() };
  }
  return { kind: 'unknown', id };
}
