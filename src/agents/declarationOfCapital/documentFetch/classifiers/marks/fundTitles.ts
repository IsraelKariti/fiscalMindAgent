import { fundKindOf, fundProductOfWords, type FundKind, type FundProduct } from '../../fundProduct.js';

/**
 * The fund product of every page of a downloaded fund file, read from the
 * printed title of the page, and the parts the file is made of (openspec
 * `altshuler-file-split-by-fund`).
 *
 * Altshuler Shaham gives one PDF per site tab, and the "גמל" file holds every
 * fund of that tab: an annual report page per account, then a tax certificate
 * page per product. Two titles name the product of a page, as the real files
 * of 2026-12-25 print them:
 *  - the annual report: `דוח שנתי לעמית ב<product words> "<fund name>" לשנת <year>`;
 *  - the tax certificate: `אישור מס עבור <product words>`.
 *
 * Only the product words decide. The fund's own name in quotation marks
 * ("אלטשולר שחם גמל") and every other line of the page do not.
 *
 * This file only finds titles. What a file is, is decided by the rules of its
 * own site (classifiers/<site>.ts, openspec `document-fetch`): the rules of
 * Altshuler Shaham cut a file of several funds by these titles, and the rules
 * of the other sites read them as marks of one product.
 *
 * Pure: takes the text of each page (shared/pdfText.ts · pdfPageTexts), so the
 * tests need no PDF (tests/fundTitles.test.ts).
 */

export type FundTitleKind = 'annual_report' | 'tax_certificate';

/** The title that named the product of a page. */
export interface PageFundTitle {
  product: FundProduct;
  titleKind: FundTitleKind;
  /** The product words exactly as the page prints them (for example "קופת הגמל להשקעה"). */
  title: string;
}

/** What was read for one page; `product` of a page with no title is the product of the page it belongs to. */
export interface FundPageRead {
  /** 1-based page number. */
  page: number;
  product: FundProduct | null;
  /** Null for a page with no title of its own. */
  titleKind: FundTitleKind | null;
  title: string | null;
}

/** The pages of one product, in the order of the file. */
export interface FundPart {
  product: FundProduct;
  pages: number[];
}

export interface FundPagesRead {
  pages: FundPageRead[];
  /** One part per product, ordered by its first page. Empty when no title was found or a page names two products. */
  parts: FundPart[];
  /** True when at least one page has a fund title. */
  titled: boolean;
  /** True when one page prints titles of two different products: the file is never cut then. */
  conflict: boolean;
}

/** The words that follow "אישור מס עבור", up to a colon or the end of the line. */
const TAX_TITLE = /אישור\s+מס\s+עבור\s+([^:\n]{2,60})/;
/** The words that follow "דוח שנתי לעמית ב": the product words, then the fund's name in quotation marks. */
const ANNUAL_TITLE = /דוח\s+שנתי\s+לעמית\s+ב(.{2,90})/;
/** The quotation marks a PDF can carry around the fund's name. */
const QUOTE = /["״”“„'׳]/;

const reversed = (line: string): string => [...line].reverse().join('');
const oneSpaced = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** The product words of an annual report title: what stands before the fund's quoted name, or before "לשנת". */
function annualProductWords(rest: string): string {
  const quoteAt = rest.search(QUOTE);
  if (quoteAt >= 0) return rest.slice(0, quoteAt);
  const yearAt = rest.indexOf('לשנת');
  return yearAt >= 0 ? rest.slice(0, yearAt) : rest;
}

/** The words that name each product inside a title, with or without the article ("קרן פנסיה חדשה", "קופת הגמל להשקעה"). */
const PRODUCT_WORDS: Record<FundProduct, RegExp> = {
  study_fund: /(?:קרן\s+)?ה?השתלמות/,
  investment_provident_fund: /(?:קופת\s+)?ה?גמל\s+להשקעה/,
  provident_fund: /(?:קופת\s+)?ה?גמל/,
  pension_fund: /(?:קרן\s+)?ה?פנסיה(?:\s+ה?חדשה)?/,
};

/**
 * The product words of a title, and nothing after them. A title line can go on
 * with the fund's name, a year or a person's name (a file with no quotation
 * marks around the fund's name); only the product words are kept, so a title
 * never carries a personal detail into the trace.
 */
function productWordsOf(words: string, product: FundProduct): string {
  return PRODUCT_WORDS[product].exec(words)?.[0] ?? words;
}

/** The fund title one line holds, read in the order given; null when it holds none. */
function titleOfLine(line: string): PageFundTitle | null {
  const tax = TAX_TITLE.exec(line);
  if (tax) {
    const words = oneSpaced(tax[1]!);
    const product = fundProductOfWords(words);
    if (product) return { product, titleKind: 'tax_certificate', title: productWordsOf(words, product) };
  }
  const annual = ANNUAL_TITLE.exec(line);
  if (annual) {
    const words = oneSpaced(annualProductWords(annual[1]!));
    const product = fundProductOfWords(words);
    if (product) return { product, titleKind: 'annual_report', title: productWordsOf(words, product) };
  }
  return null;
}

const wordsReversed = (line: string): string => line.trim().split(/\s+/).reverse().join(' ');

/**
 * Every fund title one page prints, in line order. Every line is tested three
 * ways: as read, with its letters in the opposite order, and with its words in
 * the opposite order (the Phoenix "חיים/פנסיה" files come that way).
 */
export function fundTitlesOfPage(pageText: string): PageFundTitle[] {
  const found: PageFundTitle[] = [];
  for (const raw of pageText.split(/\r?\n/)) {
    const title = titleOfLine(raw) ?? titleOfLine(reversed(raw)) ?? titleOfLine(wordsReversed(raw));
    if (title) found.push(title);
  }
  return found;
}

/**
 * The fund kinds a file prints, each once, in the order of the file: the kind
 * of every fund title of every page. The file check
 * `fund_kind_matches_item` compares them with the kind the list item names
 * (openspec `document-extraction`). Empty when the text holds no fund title.
 */
export function fundKindsOfPages(pageTexts: readonly string[]): FundKind[] {
  const kinds = pageTexts.flatMap((text) => fundTitlesOfPage(text).map((t) => fundKindOf(t.product)));
  return [...new Set(kinds)];
}

/**
 * The fund title of one page: the first title of the page, `'conflict'` when
 * the titles of the page name two different products, null when the page has
 * no title.
 *
 * Every line is tested as read and with its letters in the opposite order:
 * the letter order of a Hebrew line depends on the program that wrote the PDF
 * and on the one that read it.
 */
export function fundTitleOfPage(pageText: string): PageFundTitle | 'conflict' | null {
  const found = fundTitlesOfPage(pageText);
  const first = found[0];
  if (!first) return null;
  if (found.some((t) => t.product !== first.product)) return 'conflict';
  return first;
}

/**
 * The read of a whole file from the text of each of its pages.
 *
 * A page with no title belongs to the page before it; pages with no title at
 * the start of the file belong to the first page that has one. The parts
 * follow the titles only: no page number and no page order is assumed.
 */
export function fundPartsOfPages(pageTexts: readonly string[]): FundPagesRead {
  const titles = pageTexts.map((text) => fundTitleOfPage(text));
  const conflict = titles.some((t) => t === 'conflict');
  const firstTitled = titles.find((t): t is PageFundTitle => t !== null && t !== 'conflict') ?? null;

  let current: FundProduct | null = firstTitled?.product ?? null;
  const pages: FundPageRead[] = titles.map((t, i) => {
    if (t !== null && t !== 'conflict') {
      current = t.product;
      return { page: i + 1, product: t.product, titleKind: t.titleKind, title: t.title };
    }
    // A page that names two products belongs to no single one.
    if (t === 'conflict') return { page: i + 1, product: null, titleKind: null, title: null };
    return { page: i + 1, product: current, titleKind: null, title: null };
  });

  const parts: FundPart[] = [];
  if (!conflict) {
    for (const page of pages) {
      if (!page.product) continue;
      const part = parts.find((p) => p.product === page.product);
      if (part) part.pages.push(page.page);
      else parts.push({ product: page.product, pages: [page.page] });
    }
  }
  return { pages, parts, titled: firstTitled !== null, conflict };
}
