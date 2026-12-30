import type { FundProduct } from '../fundProduct.js';
import type { FundPageRead, FundPart } from './marks/fundTitles.js';

/**
 * The contract of the classification of a download (openspec `document-fetch`,
 * "What a downloaded file is, is decided from the file when its place does not
 * say").
 *
 * The work on a download has the same two stages on every fund site: the
 * download code of the site gets the files, and then code classifies every
 * file from its text. The rules of the second stage are written per site
 * (one file per site in this folder); what they are given and what they may
 * answer is the same for all of them, and it is this file.
 *
 * A classifier is given text only. The place of a file on the site, the name
 * of its row and the kind the download code wrote are not in its input, so a
 * rule cannot read them (tests/classifierContract.test.ts).
 */

/** What a downloaded file can be. */
export type FetchedProduct = FundProduct | 'managers_insurance' | 'life_insurance_no_savings';

/**
 * Why the rules of a site gave no answer for a file:
 * - `no_text`: the file has no readable text;
 * - `no_mark`: the text holds no mark of the site's rules;
 * - `two_products_on_a_page`: one page prints titles of two products;
 * - `two_products`: the marks name two products, in a way the rules do not cut;
 * - `too_many_pages`: the file is longer than the read, and the pages that were read name several products.
 */
export type NoAnswerReason = 'no_text' | 'no_mark' | 'two_products_on_a_page' | 'two_products' | 'too_many_pages';

/** One downloaded file as the rules of a site see it. */
export interface ClassifierFile {
  /** The text of each page that was read, in page order. Empty when the file has no readable text. */
  pages: readonly string[];
  /** The number of pages of the file; above `pages.length` when the read stopped at its page cap. Null when the file could not be read. */
  pageCount: number | null;
  /** The account or policy number the site gave for the file; null when it gave none. */
  accountNumber: string | null;
}

/** One mark of a site's rules, and whether the file holds it. One line of the trace step. */
export interface MarkCheck {
  /** The stable key of the mark (`tax_certificate_title`, `pension_fund_line`, …). */
  key: string;
  /** The fixed words the mark looks for. */
  words: string;
  found: boolean;
  /** The product the mark named in this file; null when it was not found or names none alone. */
  product: FetchedProduct | null;
  /** For a title: the product words as the file prints them. Never another part of the line. */
  observed: string | null;
}

/** What the rules of a site answered for one file. */
export interface ClassifierAnswer {
  /** Every mark of the site's rules, in the order of the rules. */
  marks: MarkCheck[];
  /** For rules that read page by page: the product and the title kind of each page. Empty otherwise. */
  pages: FundPageRead[];
  /** One product for the whole file. */
  product?: FetchedProduct;
  /** The words that decided the product: the product words of a title, or the fixed words of a mark. */
  words?: string;
  /** True when a fund title decided the product (a tax certificate title or an annual report title), not another mark. */
  byTitle?: boolean;
  /** When the product was taken from another file of the same account: the place of that file in the input. */
  decidedByFile?: number;
  /** Several products: the pages of each. The file is cut into one file per part. */
  parts?: FundPart[];
  /** No answer, with the reason. */
  noAnswer?: NoAnswerReason;
}

/**
 * The rules of one site: every file of a download in, one answer per file out,
 * in the same order. Pure, and the same input always gives the same answer.
 */
export type FetchedClassifier = (files: readonly ClassifierFile[]) => ClassifierAnswer[];
