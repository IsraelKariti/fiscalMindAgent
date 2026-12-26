/**
 * Whether the text of a downloaded file holds the capital declaration
 * certificate (openspec `document-fetch`, "A site that keeps only capital
 * declaration files drops every other downloaded file"), and the shared way a
 * line of such a file is tested.
 *
 * The owner's rule (2026-12-26): the accountant needs only a file that holds
 * the words "אישור מס להצהרת הון". Every other file of a download is dropped.
 *
 * The text of a PDF does not always come in reading order. Seen on real fund
 * files: the letters of a Hebrew line in the opposite order (it depends on the
 * program that wrote the file), and, in the Phoenix "חיים/פנסיה" files, the
 * words of every line in the opposite order with the letters in the normal
 * order. So every line is tested three ways (`lineReadings`).
 *
 * Pure: takes text (shared/pdfText.ts · pdfText), so the tests need no PDF
 * (tests/capitalDeclarationText.test.ts).
 */

/** The words that mark the capital declaration certificate. */
export const CAPITAL_DECLARATION_WORDS = 'אישור מס להצהרת הון';

/** Marks a site prints at the edge of a word: a colon, a comma, brackets, quotes, a dash. */
const EDGE_MARKS = /^[\s:;,.!?()[\]{}"'׳״\-–—*•|]+|[\s:;,.!?()[\]{}"'׳״\-–—*•|]+$/gu;

/**
 * The words of a line, without the marks at their edges ("הון:" and ":הון"
 * both give "הון"). A word that is only marks is dropped.
 */
export function wordsOfLine(line: string): string[] {
  return line
    .split(/\s+/u)
    .map((word) => word.replace(EDGE_MARKS, ''))
    .filter((word) => word.length > 0);
}

/**
 * The three ways one line is tested, each as words joined by one space: as it
 * was read, with the order of its words reversed, and with the order of its
 * letters reversed. Empty for a line with no word.
 */
export function lineReadings(line: string): string[] {
  const words = wordsOfLine(line);
  if (words.length === 0) return [];
  const asRead = words.join(' ');
  return [asRead, [...words].reverse().join(' '), [...asRead].reverse().join('')];
}

/**
 * Whether any line of the text holds the given words, in one of the three
 * readings. Runs of spaces between the words do not matter. `words` is given
 * in reading order, with one space between the words.
 */
export function textHoldsWords(text: string, words: string): boolean {
  for (const line of text.split(/\r?\n/)) {
    if (lineReadings(line).some((reading) => reading.includes(words))) return true;
  }
  return false;
}

/**
 * Whether the text of a file holds the words "אישור מס להצהרת הון". False for
 * an empty text, and for a text that holds only a part of the words ("אישור
 * מס", "הצהרת הון").
 */
export function holdsCapitalDeclarationCertificate(text: string): boolean {
  return textHoldsWords(text, CAPITAL_DECLARATION_WORDS);
}
