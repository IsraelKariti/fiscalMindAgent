/**
 * validate_file_split: every page of the file belongs to a range, so no page is
 * dropped by the cut. `missing` is the list of pages that belong to no range
 * (splitFileRules.ts `pagesInNoRange`).
 */
export function allPagesCovered(missing: readonly number[]): string | null {
  return missing.length > 0 ? `pages that belong to no range: ${missing.join(', ')}` : null;
}
