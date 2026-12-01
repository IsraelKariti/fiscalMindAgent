/**
 * The dialog Altshuler Shaham may show on the login page after the ID number
 * and the phone number are submitted (openspec `fetch-login-details-mismatch`).
 * Pure text rules, apart from the browser code, so they are unit-tested.
 *
 * Seen live in production on 2026-12-01: "אופס! אין התאמה בנתונים. ניתן לנסות
 * שוב או להתקשר למוקד שירות הלקוחות, בטלפון 5054*".
 */

/** The words of the site's "these details match no customer" message. */
export const ALTSHULER_DETAILS_MISMATCH_TEXT = 'אין התאמה בנתונים';

export type LoginDialogKind = 'details_mismatch' | 'other';

/** Which dialog this is: the site refusing the details, or anything else. */
export function classifyAltshulerLoginDialog(text: string): LoginDialogKind {
  return collapseSpaces(text).includes(ALTSHULER_DETAILS_MISMATCH_TEXT) ? 'details_mismatch' : 'other';
}

/** The dialog's text as one line, capped, for an error message. */
export function dialogTextForError(text: string, max = 200): string {
  const line = collapseSpaces(text);
  return line === '' ? '(empty dialog)' : line.slice(0, max);
}

function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
