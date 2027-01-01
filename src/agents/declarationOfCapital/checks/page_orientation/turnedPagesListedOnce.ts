/**
 * validate_page_orientation: no page is listed as turned more than once, so a
 * page cannot get two directions. `pages` are the listed page numbers, in the
 * order of the answer. The note names the first page that is listed again.
 */
export function turnedPagesListedOnce(pages: readonly number[]): string | null {
  const seen = new Set<number>();
  for (const page of pages) {
    if (seen.has(page)) return `page ${page} is listed more than once`;
    seen.add(page);
  }
  return null;
}
