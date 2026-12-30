import {
  INSURANCE_COMPANY_LINE_MARK,
  NO_SAVINGS_MARK,
  oneProductAnswer,
  PENSION_FUND_LINE_MARK,
  PENSION_REPORT_TITLE_MARK,
  PREMIUM_CERTIFICATE_MARK,
  SAVINGS_POLICY_MARK,
  TAX_CERTIFICATE_TITLE_MARK,
  type SiteMark,
} from './marks/siteMarks.js';
import type { ClassifierAnswer, FetchedClassifier } from './types.js';

/**
 * The classification rules of Harel (openspec `document-fetch`, "What a
 * downloaded file is, is decided from the file when its place does not say";
 * `harel-fetch`).
 *
 * A Harel file is one product, and the whole file is read. The search a row
 * came from ("פנסיה", "גמל והשתלמות", "פוליסות חיים") is not given to these
 * rules.
 *
 * Harel gives an account number per file, and the title often sits in one file
 * of an account only: the tax certificate has it, the short report next to it
 * does not (real files, 2026-12-24). So a file with no mark takes the product
 * of the other files of the same download with the same number.
 *
 * Each mark is here because a real Harel file prints it. A mark is added only
 * from a real file of this site.
 */
export const HAREL_MARKS: readonly SiteMark[] = [
  // A risk policy of the section "פוליסות חיים". Decides first.
  NO_SAVINGS_MARK,
  PREMIUM_CERTIFICATE_MARK,
  // "אישור מס עבור קרן השתלמות" / "קופת גמל" on the tax certificate of an account (real files, 2026-12-24 and 2026-12-30).
  TAX_CERTIFICATE_TITLE_MARK,
  // "שם קרן הפנסיה" in the short report of the pension fund (real file, 2026-12-30).
  PENSION_FUND_LINE_MARK,
  PENSION_REPORT_TITLE_MARK,
  // A managers insurance file of the section "פוליסות חיים".
  INSURANCE_COMPANY_LINE_MARK,
  SAVINGS_POLICY_MARK,
];

/** What every file of a Harel download is. */
export const classifyHarelFiles: FetchedClassifier = (files) => {
  const answers = files.map((file) => oneProductAnswer(file, HAREL_MARKS));
  return answers.map((answer, i): ClassifierAnswer => {
    // Only a file code could not decide alone, and only when the site gave it a number.
    if (answer.noAnswer !== 'no_mark' && answer.noAnswer !== 'no_text') return answer;
    const account = files[i]!.accountNumber?.trim();
    if (!account) return answer;
    const decided = answers.flatMap((other, n) => (n !== i && other.product && files[n]!.accountNumber?.trim() === account ? [{ other, n }] : []));
    const first = decided[0];
    // The other files of the account must name one product.
    if (!first || decided.some((d) => d.other.product !== first.other.product)) return answer;
    const { product, words, byTitle } = first.other;
    return { marks: answer.marks, pages: answer.pages, product, words, byTitle, decidedByFile: first.n };
  });
};
