import { CAPITAL_DECLARATION_WORDS, textHoldsWords } from '../../capitalDeclarationText.js';
import type { ClassifierAnswer, ClassifierFile, FetchedProduct, MarkCheck } from '../types.js';
import { fundTitlesOfPage, type FundPageRead, type FundTitleKind, type PageFundTitle } from './fundTitles.js';

/**
 * The marks the fund and insurance reports print, as readers, and the way the
 * marks of one file are put together into one product (openspec
 * `document-fetch`).
 *
 * A reader here finds a mark; it decides nothing about a site. The rules of a
 * site (classifiers/<site>.ts) choose which marks they use, each from a real
 * file of that site, and in which order.
 *
 * Every line is tested three ways: as read, with its words in the opposite
 * order, and with its letters in the opposite order
 * (capitalDeclarationText.ts · lineReadings, marks/fundTitles.ts).
 *
 * Pure: takes text, so the tests need no PDF.
 */

/** One file, read once for all the marks of a site. */
export interface ReadFile {
  /** The text of the whole file that was read. */
  text: string;
  /** The fund titles of each page, in page order. */
  titles: PageFundTitle[][];
}

/** A mark that was found in a file. */
export interface MarkHit {
  product: FetchedProduct;
  /** What the step shows as observed: the product words of a title, or the fixed words of the mark. */
  words: string;
  /**
   * False for a mark that names a product only together with another mark (a
   * line naming an insurance company with no certificate title). It decides
   * nothing alone, and still counts as a second product next to another mark.
   */
  decides?: boolean;
  /** True for a hit of a fund title. */
  title?: boolean;
}

/** One mark of a site's rules. */
export interface SiteMark {
  /** Stable key: shown in the trace step under a Hebrew label (web/src/i18n.tsx). */
  key: string;
  /** The fixed words the mark looks for, as the step shows them. */
  words: string;
  read(file: ReadFile): MarkHit[];
}

/** Reads the text of the pages of a file once. */
export function readFileOf(file: Pick<ClassifierFile, 'pages'>): ReadFile {
  return { text: file.pages.join('\n'), titles: file.pages.map((page) => fundTitlesOfPage(page)) };
}

const NO_SAVINGS_WORDS = 'ללא מרכיב חיסכון';
const PREMIUM_CERTIFICATE_TITLE = 'אישור מס על תשלום פרמיה';
const INSURANCE_COMPANY_LINE = 'שם חברת הביטוח';
const SAVINGS_POLICY_WORDS = 'ביטוח חיים הכוללות חיסכון';
const PENSION_FUND_LINE = 'שם קרן הפנסיה';
const PENSION_REPORT_TITLE = 'דוח שנתי לעמית בקרן הפנסיה';

/** A mark of fixed words that names one product. */
function wordsMark(key: string, words: string, product: FetchedProduct): SiteMark {
  return { key, words, read: (file) => (textHoldsWords(file.text, words) ? [{ product, words }] : []) };
}

/** A mark of a fund title: one hit per title of that kind, with the product its words name. */
function titleMark(key: string, words: string, titleKind: FundTitleKind): SiteMark {
  return {
    key,
    words,
    read: (file) =>
      file.titles
        .flat()
        .filter((title) => title.titleKind === titleKind)
        .map((title) => ({ product: title.product, words: title.title, title: true })),
  };
}

/** The words "ללא מרכיב חיסכון": life insurance with no savings, whatever else the file prints. */
export const NO_SAVINGS_MARK = wordsMark('no_savings_words', NO_SAVINGS_WORDS, 'life_insurance_no_savings');

/** The title "אישור מס על תשלום פרמיה" in a file with no title "אישור מס להצהרת הון": life insurance with no savings. */
export const PREMIUM_CERTIFICATE_MARK: SiteMark = {
  key: 'premium_certificate_title',
  words: PREMIUM_CERTIFICATE_TITLE,
  read: (file) =>
    textHoldsWords(file.text, PREMIUM_CERTIFICATE_TITLE) && !textHoldsWords(file.text, CAPITAL_DECLARATION_WORDS)
      ? [{ product: 'life_insurance_no_savings', words: PREMIUM_CERTIFICATE_TITLE }]
      : [],
};

/** The title of a tax certificate, "אישור מס עבור <product words>": the product the words name. */
export const TAX_CERTIFICATE_TITLE_MARK = titleMark('tax_certificate_title', 'אישור מס עבור', 'tax_certificate');

/** The title of an annual report, "דוח שנתי לעמית ב<product words>": the product the words name. */
export const ANNUAL_REPORT_TITLE_MARK = titleMark('annual_report_title', 'דוח שנתי לעמית ב', 'annual_report');

/** A line naming a pension fund, "שם קרן הפנסיה": a pension fund. */
export const PENSION_FUND_LINE_MARK = wordsMark('pension_fund_line', PENSION_FUND_LINE, 'pension_fund');

/** The annual report title of a pension fund as fixed words, "דוח שנתי לעמית בקרן הפנסיה": a pension fund. */
export const PENSION_REPORT_TITLE_MARK = wordsMark('pension_report_title', PENSION_REPORT_TITLE, 'pension_fund');

/**
 * A line naming an insurance company, "שם חברת הביטוח": managers insurance
 * when the file also holds the title "אישור מס להצהרת הון". Without that title
 * the line decides nothing alone.
 */
export const INSURANCE_COMPANY_LINE_MARK: SiteMark = {
  key: 'insurance_company_line',
  words: INSURANCE_COMPANY_LINE,
  read: (file) =>
    textHoldsWords(file.text, INSURANCE_COMPANY_LINE)
      ? [{ product: 'managers_insurance', words: INSURANCE_COMPANY_LINE, decides: textHoldsWords(file.text, CAPITAL_DECLARATION_WORDS) }]
      : [],
};

/** The words "ביטוח חיים הכוללות חיסכון": managers insurance. */
export const SAVINGS_POLICY_MARK = wordsMark('savings_policy_words', SAVINGS_POLICY_WORDS, 'managers_insurance');

/** Every mark of the list with what it found in the file: the lines of the trace step. */
function checksOf(marks: readonly SiteMark[], hits: readonly MarkHit[][]): MarkCheck[] {
  return marks.map((mark, i) => {
    const first = hits[i]![0] ?? null;
    return {
      key: mark.key,
      words: mark.words,
      found: first !== null,
      product: first && first.decides !== false ? first.product : null,
      observed: first ? first.words : null,
    };
  });
}

/** The product and the title kind of each page, for the trace step: the first title of the page, no carry-over. */
export function pageTitlesOf(file: ReadFile): FundPageRead[] {
  return file.titles.map((titles, i) => {
    const first = titles[0] ?? null;
    return { page: i + 1, product: first?.product ?? null, titleKind: first?.titleKind ?? null, title: first?.title ?? null };
  });
}

/**
 * The answer of a site that reads a file as one product (every fund site
 * except Altshuler Shaham), from the marks of that site:
 *
 * - no readable text → no answer (`no_text`);
 * - a mark of life insurance with no savings → that, whatever else is found;
 * - no mark → no answer (`no_mark`);
 * - marks of two different products → no answer (`two_products`);
 * - else the one product the marks name.
 *
 * A file longer than the read is decided from the pages that were read.
 */
export function oneProductAnswer(file: ClassifierFile, marks: readonly SiteMark[]): ClassifierAnswer {
  const read = readFileOf(file);
  if (!read.text.trim()) {
    return { marks: marks.map((m) => ({ key: m.key, words: m.words, found: false, product: null, observed: null })), pages: [], noAnswer: 'no_text' };
  }
  const hits = marks.map((mark) => mark.read(read));
  const base = { marks: checksOf(marks, hits), pages: pageTitlesOf(read) };
  const all = hits.flat();

  const noSavings = all.find((hit) => hit.product === 'life_insurance_no_savings');
  if (noSavings) return { ...base, product: noSavings.product, words: noSavings.words };

  const deciding = all.filter((hit) => hit.decides !== false);
  if (deciding.length === 0) return { ...base, noAnswer: 'no_mark' };
  if (new Set(all.map((hit) => hit.product)).size > 1) return { ...base, noAnswer: 'two_products' };
  const first = deciding[0]!;
  return { ...base, product: first.product, words: first.words, byTitle: first.title === true };
}
