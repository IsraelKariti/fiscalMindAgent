import { FUND_KIND_HE, type FundKind } from '../../documentFetch/fundProduct.js';

/**
 * verify_extraction, `fund_kind_matches_item`: the fund the file prints is of
 * the kind the list item names. Three kinds are told apart: study fund,
 * pension fund, and provident fund (which holds the investment provident fund
 * too). A file that prints several kinds fits when one of them is the item's.
 * Runs for a pension and provident item and for a study fund item, when the
 * item names a kind and a kind can be read from the file. The text names the
 * kind the file prints and the kind the item names.
 */
export function fundKindMatchesItem(itemKind: FundKind, fileKinds: readonly FundKind[]): string | null {
  if (fileKinds.includes(itemKind)) return null;
  const printed = fileKinds.map((kind) => FUND_KIND_HE[kind]).join(', ');
  return `הקובץ הוא של ${printed}, ואילו הפריט ברשימה הוא ${FUND_KIND_HE[itemKind]}`;
}
