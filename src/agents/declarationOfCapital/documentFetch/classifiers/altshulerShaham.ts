import { fundPartsOfPages } from './marks/fundTitles.js';
import { ANNUAL_REPORT_TITLE_MARK, readFileOf, TAX_CERTIFICATE_TITLE_MARK, type SiteMark } from './marks/siteMarks.js';
import type { ClassifierAnswer, ClassifierFile, FetchedClassifier, MarkCheck } from './types.js';

/**
 * The classification rules of Altshuler Shaham (openspec `document-fetch`,
 * "What a downloaded file is, is decided from the file when its place does not
 * say"; `altshuler-fetch`).
 *
 * The site gives one file per tab, and the file of the tab "גמל" holds every
 * fund of that tab: an annual report page per account, then a tax certificate
 * page per product (real files, 2026-12-25). So these rules read page by page,
 * and a file whose pages name two or more products is answered as parts, one
 * per product. The tab a file came from is not given to these rules.
 *
 * - a page with no title belongs to the page before it, and pages with no
 *   title at the start belong to the first page that has one;
 * - a file whose pages name one product is that product;
 * - a file with no title, a file in which one page prints titles of two
 *   products, and a file longer than the read whose pages name several
 *   products get no answer.
 *
 * A mark is added only from a real file of this site.
 */
export const ALTSHULER_MARKS: readonly SiteMark[] = [
  // "דוח שנתי לעמית בקרן השתלמות / בקופת הגמל / בקופת הגמל להשקעה / בקרן הפנסיה החדשה" (real files, 2026-12-25).
  ANNUAL_REPORT_TITLE_MARK,
  // "אישור מס עבור קרן השתלמות / קופת גמל / קופת גמל להשקעה / קרן פנסיה חדשה" (real files, 2026-12-25).
  TAX_CERTIFICATE_TITLE_MARK,
];

function answerOf(file: ClassifierFile): ClassifierAnswer {
  const read = readFileOf(file);
  const marks: MarkCheck[] = ALTSHULER_MARKS.map((mark) => {
    const first = mark.read(read)[0] ?? null;
    return { key: mark.key, words: mark.words, found: first !== null, product: first?.product ?? null, observed: first?.words ?? null };
  });
  if (!read.text.trim()) return { marks, pages: [], noAnswer: 'no_text' };
  const parts = fundPartsOfPages(file.pages);
  const base = { marks, pages: parts.pages };
  if (!parts.titled) return { ...base, noAnswer: 'no_mark' };
  if (parts.conflict) return { ...base, noAnswer: 'two_products_on_a_page' };
  const first = parts.parts[0]!;
  if (parts.parts.length === 1) {
    const title = parts.pages.find((page) => page.title)?.title ?? '';
    return { ...base, product: first.product, words: title, byTitle: true };
  }
  // A file longer than the read is never cut: the pages that were not read belong to no part.
  if (file.pageCount !== null && file.pageCount > file.pages.length) return { ...base, noAnswer: 'too_many_pages' };
  return { ...base, parts: parts.parts };
}

/** What every file of an Altshuler Shaham download is. */
export const classifyAltshulerFiles: FetchedClassifier = (files) => files.map(answerOf);
