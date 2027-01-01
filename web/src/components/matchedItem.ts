/**
 * The item a `file_classification` answer matched (openspec
 * `conversation-trace`): the answer names the item only by its id
 * (`matched_document_id`), and the request of the same call holds one line per
 * item of the client's list, `[id: <id>] <name> — <description> (…)`. This
 * finds that line, so the call modal can show which item the id is.
 *
 * The line is what the call itself recorded: the item as the model received
 * it, and nothing of what the code did with the match afterwards. The name is
 * the one thing not read from the call: it is the item's name today, by its id
 * (the reply of the call carries the names of the client's items), so the
 * modal shows a short name and keeps the long line behind a toggle. The line
 * starts with the name the item had in the call, so a line that does not start
 * with today's name tells that the item was renamed since.
 * Pure (no React, no window) so it is unit-tested from the root test suite.
 */

export type MatchedItem =
  /**
   * The answer names an item the request holds: its id and its line, without
   * the id marker. `name` is the item's name today, null when it is not known
   * (the item no longer exists, or the call has no client). `nameAsSent` is
   * true when the line starts with that name, so the model received this name.
   */
  | { kind: 'item'; id: string; line: string; name: string | null; nameAsSent: boolean }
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
export function matchedItemOf(
  stage: string,
  systemInstruction: string | null | undefined,
  answer: string | null | undefined,
  /** The names of the client's items today, id → name; absent when the call carries none. */
  names?: Readonly<Record<string, string>> | null,
): MatchedItem | null {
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
    if (!line.startsWith(marker)) continue;
    const text = line.slice(marker.length).trim();
    // Own keys only: an id is a text of the model, and it must not read a key of the prototype.
    const known = names && Object.hasOwn(names, id) ? names[id] : undefined;
    const name = typeof known === 'string' && known.trim() !== '' ? known.trim() : null;
    return { kind: 'item', id, line: text, name, nameAsSent: name !== null && text.startsWith(name) };
  }
  return { kind: 'unknown', id };
}
