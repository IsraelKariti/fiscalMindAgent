/**
 * Builds the value of {{expected_description}} in the file_content_extraction
 * call: the description of the list item the file is checked against, as the
 * client's list holds it. A list item with no description gets a fixed text
 * that says so, so the line of the instructions is never empty.
 */
export function expectedDescription(doc: { description: string | null }): string {
  return doc.description ?? '(ללא תיאור)';
}
