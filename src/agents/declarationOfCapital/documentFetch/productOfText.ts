import { CAPITAL_DECLARATION_WORDS, lineReadings, textHoldsWords } from './capitalDeclarationText.js';

/**
 * The product of a downloaded file, read from its text (openspec
 * `document-fetch`, "What a downloaded file is, is decided from the file when
 * its place does not say"; `phoenix-fetch`, "The product of a Phoenix file of
 * the pension sector is read from the file").
 *
 * A site lists some files in a place that does not say what they are: the
 * Phoenix sector "חיים/פנסיה" holds pension funds, managers insurance and risk
 * policies under one report name, and a section nobody mapped (Harel "פוליסות
 * חיים", Menora "ביטוח חיים", an unknown Meitav card) says nothing at all. The
 * file says it, by the titles the fund and insurance reports print:
 *
 * - "ללא מרכיב חיסכון", or the title "אישור מס על תשלום פרמיה" with no title
 *   "אישור מס להצהרת הון": life insurance with no savings;
 * - the title of a tax certificate, "אישור מס עבור <product>": a study fund
 *   ("השתלמות") or a provident fund ("גמל");
 * - a line naming an insurance company ("שם חברת הביטוח") with the title
 *   "אישור מס להצהרת הון", or the words "ביטוח חיים הכוללות חיסכון": managers
 *   insurance;
 * - a line naming a pension fund ("שם קרן הפנסיה") or the annual report title
 *   of a pension fund ("דוח שנתי לעמית בקרן הפנסיה"): a pension fund.
 *
 * Every line is tested three ways (capitalDeclarationText.ts · lineReadings):
 * as read, with its words reversed, with its letters reversed. The marks were
 * read on Phoenix files (2026-12-25); a file the rule does not recognise gives
 * null and goes to the model call.
 *
 * Pure: takes text, so the tests need no PDF (tests/productOfText.test.ts).
 * Only the words that name the product are returned, never the rest of a line.
 */

export type TextProduct = 'study_fund' | 'provident_fund' | 'pension_fund' | 'managers_insurance' | 'life_insurance_no_savings';

export interface TextProductDecision {
  product: TextProduct;
  /**
   * The words of the file that decided the product (for example "קופת גמל
   * להשקעה", "שם קרן הפנסיה"). Fixed marks of this file, or the product words
   * of a tax certificate title: no digit, no name of a person.
   */
  words: string;
}

const NO_SAVINGS_WORDS = 'ללא מרכיב חיסכון';
const PREMIUM_CERTIFICATE_TITLE = 'אישור מס על תשלום פרמיה';
const INSURANCE_COMPANY_LINE = 'שם חברת הביטוח';
const SAVINGS_POLICY_WORDS = 'ביטוח חיים הכוללות חיסכון';
const PENSION_FUND_LINE = 'שם קרן הפנסיה';
const PENSION_REPORT_TITLE = 'דוח שנתי לעמית בקרן הפנסיה';

/** The tax certificate title: "אישור מס עבור" and up to four product words after it. */
const CERTIFICATE_TITLE = /אישור מס עבור ((?:[\u0590-\u05FF]+ ?){1,4})/u;

/** The product words a tax certificate title may hold, longest first. */
const TITLE_PRODUCTS: ReadonlyArray<{ words: string; product: TextProduct }> = [
  { words: 'קופת גמל להשקעה', product: 'provident_fund' },
  { words: 'קרן השתלמות', product: 'study_fund' },
  { words: 'קופת גמל', product: 'provident_fund' },
  { words: 'קרן ההשתלמות', product: 'study_fund' },
  { words: 'קופת הגמל', product: 'provident_fund' },
];

/**
 * The products the tax certificate titles of the text name: the words after
 * "אישור מס עבור" on a line, in any of the three readings. A title that holds
 * "השתלמות" is a study fund; one that holds "גמל" and not "השתלמות" is a
 * provident fund (the same rule as fundProductTitle.ts).
 */
function titleProducts(text: string): TextProductDecision[] {
  const found: TextProductDecision[] = [];
  for (const line of text.split(/\r?\n/)) {
    for (const reading of lineReadings(line)) {
      const match = CERTIFICATE_TITLE.exec(reading);
      if (!match) continue;
      const title = match[1]!.trim();
      const known = TITLE_PRODUCTS.find((p) => title.includes(p.words));
      if (known) found.push({ product: known.product, words: known.words });
      else if (title.includes('השתלמות')) found.push({ product: 'study_fund', words: 'השתלמות' });
      else if (title.includes('גמל')) found.push({ product: 'provident_fund', words: 'גמל' });
      else continue;
      break;
    }
  }
  return found;
}

/**
 * The product the text of a file names, or null when the text gives no
 * answer: an empty text, no mark, or marks of two different products (a line
 * naming a pension fund and a line naming an insurance company; two tax
 * certificate titles that name different products). The same text always
 * gives the same answer.
 */
export function productOfText(text: string): TextProductDecision | null {
  if (!text.trim()) return null;
  const holds = (words: string): boolean => textHoldsWords(text, words);

  // Life insurance with no savings: decided first, whatever else the file prints.
  if (holds(NO_SAVINGS_WORDS)) return { product: 'life_insurance_no_savings', words: NO_SAVINGS_WORDS };
  const holdsCertificate = holds(CAPITAL_DECLARATION_WORDS);
  if (holds(PREMIUM_CERTIFICATE_TITLE) && !holdsCertificate) {
    return { product: 'life_insurance_no_savings', words: PREMIUM_CERTIFICATE_TITLE };
  }

  const found: TextProductDecision[] = [...titleProducts(text)];
  if (holds(INSURANCE_COMPANY_LINE) && holdsCertificate) {
    found.push({ product: 'managers_insurance', words: `${INSURANCE_COMPANY_LINE} + ${CAPITAL_DECLARATION_WORDS}` });
  } else if (holds(SAVINGS_POLICY_WORDS)) {
    found.push({ product: 'managers_insurance', words: SAVINGS_POLICY_WORDS });
  }
  if (holds(PENSION_FUND_LINE)) found.push({ product: 'pension_fund', words: PENSION_FUND_LINE });
  else if (holds(PENSION_REPORT_TITLE)) found.push({ product: 'pension_fund', words: PENSION_REPORT_TITLE });
  // A line naming an insurance company next to a line naming a pension fund: no answer.
  if (holds(INSURANCE_COMPANY_LINE) && found.some((f) => f.product === 'pension_fund')) return null;

  const first = found[0];
  if (!first) return null;
  if (found.some((f) => f.product !== first.product)) return null;
  return first;
}
