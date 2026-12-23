import type { PageRange } from '../../pdfPages.js';
import { rangeText } from '../../splitFileRules.js';

/**
 * validate_file_split: every proposed range lies inside the file, and its
 * first page is not after its last page. The note names the first range that
 * breaks the rule.
 */
export function rangesInsideFile(proposed: readonly PageRange[], pageCount: number): string | null {
  const outside = proposed.find((r) => r.from < 1 || r.to > pageCount || r.from > r.to);
  return outside
    ? outside.from > outside.to
      ? `range ${rangeText(outside)} has its first page after its last page`
      : `range ${rangeText(outside)} is outside the file (${pageCount} pages)`
    : null;
}
