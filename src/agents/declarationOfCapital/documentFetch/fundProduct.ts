/**
 * The fund products the platform tells apart, and the one word rule that reads
 * a product from Hebrew words (openspec `altshuler-file-split-by-fund`).
 *
 * The same rule serves the offer (which site tab waits for which list item),
 * the filing of a downloaded part, the names of the items the delivery creates
 * and the file check `fund_kind_matches_item`: one copy, so they cannot drift.
 *
 * Pure: no imports, so the tests need nothing (tests/fundProduct.test.ts).
 */

/** קרן השתלמות · קופת גמל · קופת גמל להשקעה · קרן פנסיה. */
export type FundProduct = 'study_fund' | 'provident_fund' | 'investment_provident_fund' | 'pension_fund';

/**
 * The three kinds the file check judges. A client often calls an investment
 * provident fund "קופת גמל", so the two provident products are one kind there.
 */
export type FundKind = 'study' | 'provident' | 'pension';

/** What a list item's name names: one product, or no single product (a general item, "קופות גמל ופנסיה"). */
export type NamedFundProduct = FundProduct | 'general';

const INVESTMENT = /גמל\s+להשקעה/;

/**
 * The product a few product words name — the words of a printed title
 * ("קופת הגמל להשקעה", "קרן פנסיה חדשה"), never a whole page: the company
 * name "פנסיה וגמל בע"מ" must not reach this function. Null when the words
 * name no product.
 */
export function fundProductOfWords(words: string): FundProduct | null {
  if (words.includes('השתלמות')) return 'study_fund';
  if (INVESTMENT.test(words)) return 'investment_provident_fund';
  if (words.includes('גמל')) return 'provident_fund';
  if (words.includes('פנסיה')) return 'pension_fund';
  return null;
}

/**
 * The product a list item's name names. A name that holds both "גמל" and
 * "פנסיה" (the catalog name "אישור יתרות קופות גמל ופנסיה") names no single
 * product: `'general'`. Null for a name with none of the fund words.
 */
export function fundProductOfItemName(name: string): NamedFundProduct | null {
  if (name.includes('השתלמות')) return 'study_fund';
  const provident = name.includes('גמל');
  const pension = name.includes('פנסיה');
  if (provident && pension) return 'general';
  if (provident) return INVESTMENT.test(name) ? 'investment_provident_fund' : 'provident_fund';
  if (pension) return 'pension_fund';
  return null;
}

/** The kind of the file check a product belongs to. */
export function fundKindOf(product: FundProduct): FundKind {
  if (product === 'study_fund') return 'study';
  if (product === 'pension_fund') return 'pension';
  return 'provident';
}

/**
 * The provider document kind a product is delivered under: the two kind keys
 * every fund site uses (`study_fund_annual`, `pension_annual`), so the catalog
 * type of a created item and the wording helpers keep working.
 */
export function kindKeyOf(product: FundProduct): 'study_fund_annual' | 'pension_annual' {
  return product === 'study_fund' ? 'study_fund_annual' : 'pension_annual';
}

/** The product words as an item name and a label carry them. */
export const FUND_PRODUCT_WORDS_HE: Record<FundProduct, string> = {
  study_fund: 'קרן השתלמות',
  provident_fund: 'קופת גמל',
  investment_provident_fund: 'קופת גמל להשקעה',
  pension_fund: 'קרן פנסיה',
};

/** The product with the definite article, for a sentence to the client ("של קופת הגמל שלך"). */
export const FUND_PRODUCT_DEFINITE_HE: Record<FundProduct, string> = {
  study_fund: 'קרן ההשתלמות',
  provident_fund: 'קופת הגמל',
  investment_provident_fund: 'קופת הגמל להשקעה',
  pension_fund: 'קרן הפנסיה',
};

/** The kind words of the file check's failure text. */
export const FUND_KIND_HE: Record<FundKind, string> = {
  study: 'קרן השתלמות',
  provident: 'קופת גמל',
  pension: 'קרן פנסיה',
};

/** The opening of the name of an item the delivery creates for a product; the date and the site follow it. */
export const FUND_ITEM_NAME_HE: Record<FundProduct, string> = {
  study_fund: 'אישור יתרת קרן השתלמות',
  provident_fund: 'אישור יתרת קופת גמל',
  investment_provident_fund: 'אישור יתרת קופת גמל להשקעה',
  pension_fund: 'אישור יתרת קרן פנסיה',
};
