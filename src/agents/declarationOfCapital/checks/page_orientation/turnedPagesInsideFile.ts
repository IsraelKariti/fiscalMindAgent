/**
 * validate_page_orientation: every page the answer lists as turned is a page
 * of the file. `pages` are the listed page numbers, in the order of the
 * answer. The note names the first page that breaks the rule.
 */
export function turnedPagesInsideFile(pages: readonly number[], pageCount: number): string | null {
  const outside = pages.find((page) => page < 1 || page > pageCount);
  return outside === undefined ? null : `page ${outside} is outside the file (${pageCount} pages)`;
}
