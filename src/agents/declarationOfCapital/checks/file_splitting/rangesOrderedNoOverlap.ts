import type { PageRange } from '../../pdfPages.js';
import { rangeText } from '../../splitFileRules.js';

/**
 * validate_file_split: the proposed ranges are in ascending order and share no
 * page. The note names the first two ranges that break the rule.
 */
export function rangesOrderedNoOverlap(proposed: readonly PageRange[]): string | null {
  for (let i = 1; i < proposed.length; i += 1) {
    const previous = proposed[i - 1]!;
    const current = proposed[i]!;
    if (current.from <= previous.to) {
      return current.to < previous.from
        ? `ranges ${rangeText(previous)} and ${rangeText(current)} are not in ascending order`
        : `ranges ${rangeText(previous)} and ${rangeText(current)} share a page`;
    }
  }
  return null;
}
