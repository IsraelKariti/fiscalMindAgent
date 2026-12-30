import type { FundPageRead } from './classifiers/marks/fundTitles.js';
import type { ClassifiedFile, ClassifiedOutcome, DecidedFrom, NotRecognisedReason } from './classifyFetchedFiles.js';
import type { FetchedDocument, LeftOutReason } from './types.js';

/**
 * The detail of the trace step `classify_fetched_file` (openspec
 * `document-fetch`, "The trace shows every downloaded file and what was
 * decided for it"): what code read in one downloaded file and what it decided.
 *
 * One step per stored file: a whole file, the original of a cut file, and each
 * file cut from it. A file that is left out is not stored, so its step sits on
 * the download session.
 *
 * The step is the owner's view of the inputs and the output of the
 * classification: `checks` lists every mark of the site's rules with found /
 * not found, and `pages` the title read on each page. No value holds a line of
 * the file: a mark is shown by its fixed words, a title by its product words.
 *
 * Pure: no database and no audit log here, so the shape is unit-tested
 * (tests/classifyFetchedFiles.test.ts). The detail carries no `tool`
 * key: a step with that key leaves the block of its file in the trace.
 */

/** The list item a file was attached to. */
export interface StepItem {
  name: string;
  /** True when this delivery created the item. */
  created: boolean;
}

/** One mark of the site's rules, as the step window draws a check. */
export interface MarkStepCheck {
  /** The key of the mark (classifiers/marks/siteMarks.ts); the window has a Hebrew label per key. */
  key: string;
  /** True when the file holds the mark. */
  passed: boolean;
  /** The fixed words of the mark that were found; null when the mark was not found. */
  observed: string | null;
  /** The fixed words the mark looks for. */
  expected: string;
  /** The product the mark named in this file; null when it was not found or names none alone. */
  note: string | null;
}

/** One file cut from a downloaded file, on the step of the original. */
export interface CutPartStep {
  product: string | null;
  pages: number[];
  filename: string;
  /** The name of the list item the cut file was attached to; null when it has none. */
  item: string | null;
  created: boolean;
}

export interface ClassificationStepDetail {
  clientName: string | null;
  provider: string;
  filename: string;
  /** The place on the site the download code took the file from, as the site prints it. Shown only; it decided nothing. */
  place: string | null;
  /** The name of the file's row on the site. Shown only; it decided nothing. */
  rowName: string | null;
  /** True when code decided a product for the file, or cut it. */
  result: boolean;
  /** One line: what decided, or why nothing did. */
  reason: string;
  pageCount: number | null;
  /** For rules that read page by page: the product and the title of each page. */
  pages: FundPageRead[];
  product: string | null;
  /** The provider's document type the product stands for. */
  kind: string | null;
  /** The type of the client's own catalog. */
  documentType: string | null;
  /** `own_marks`, `account` (another file of the same account), or `cut` (a file cut from another). */
  decidedFrom: DecidedFrom | 'cut' | null;
  /** For `account`: the name of the file whose marks decided. */
  decidedBy: string | null;
  outcome: ClassifiedOutcome;
  leftOut: LeftOutReason | null;
  notRecognised: NotRecognisedReason | null;
  /** True when the file was cut into one file per product. */
  cut: boolean;
  parts: CutPartStep[];
  /** The list item of the file; null for a file with no item (and for the original of a cut file). */
  item: string | null;
  created: boolean;
  /** For a file cut from another: the name of the original and the pages taken. */
  cutFrom?: { filename: string; pages: number[] };
  /** The marks of the site's rules. Absent on a file cut from another: its original holds them. */
  checks?: MarkStepCheck[];
  [key: string]: unknown;
}

const LEFT_OUT_REASON: Record<LeftOutReason, string> = {
  no_savings: 'life insurance with no savings is no document of the list',
  not_a_list_document: "the product is no document of the client's list for this site",
};

const NOT_RECOGNISED_REASON: Record<NotRecognisedReason, string> = {
  no_text: 'the file has no readable text',
  no_mark: 'the file holds no mark of the rules of this site',
  two_products: 'the marks of the file name two products',
  two_products_on_a_page: 'one page prints titles of two products',
  too_many_pages: 'the file is too long to read all its pages, and its pages name several products',
  cut_failed: 'the file holds several products, and it could not be cut into one file per product',
};

/** The one line of a file's step. */
function reasonOf(file: ClassifiedFile): string {
  if (file.outcome === 'not_recognised') return `not recognised: ${NOT_RECOGNISED_REASON[file.notRecognised ?? 'no_mark']}`;
  if (file.outcome === 'cut') return `cut into ${file.partIndexes.length} files, one per product, by the titles of its pages`;
  const how =
    file.decidedFrom === 'account'
      ? `decided ${file.product} by another file of the same account`
      : `decided ${file.product} by the words "${file.answer.words ?? '?'}"`;
  return file.outcome === 'left_out' ? `${how}; left out: ${LEFT_OUT_REASON[file.leftOut ?? 'not_a_list_document']}` : how;
}

/** The step of one downloaded file. `parts` are the files it gave to the delivery, `itemOf` the item each was attached to. */
export function classificationStepDetail(
  provider: string,
  clientName: string | null,
  file: ClassifiedFile,
  parts: readonly FetchedDocument[],
  itemOf: (part: FetchedDocument) => StepItem | null,
): ClassificationStepDetail {
  const isCut = file.outcome === 'cut';
  const own = !isCut && parts[0] ? itemOf(parts[0]) : null;
  return {
    clientName,
    provider,
    filename: file.doc.filename,
    place: file.doc.siteGroup?.trim() || null,
    rowName: file.doc.title?.trim() || null,
    result: file.outcome !== 'not_recognised',
    reason: reasonOf(file),
    pageCount: file.pageCount,
    pages: file.answer.pages,
    product: file.product,
    kind: file.kind,
    documentType: file.documentType,
    decidedFrom: file.decidedFrom,
    decidedBy: file.decidedBy,
    outcome: file.outcome,
    leftOut: file.leftOut,
    notRecognised: file.notRecognised,
    cut: isCut,
    parts: isCut
      ? parts.map((part) => {
          const item = itemOf(part);
          return {
            product: part.fundProduct ?? null,
            pages: part.cutFrom?.pages ?? [],
            filename: part.filename,
            item: item?.name ?? null,
            created: item?.created ?? false,
          };
        })
      : [],
    item: own?.name ?? null,
    created: own?.created ?? false,
    checks: file.answer.marks.map((mark) => ({
      key: mark.key,
      passed: mark.found,
      observed: mark.found ? mark.observed : null,
      expected: mark.words,
      note: mark.product,
    })),
  };
}

/** The step of one file cut from a downloaded file: the product its pages named, and its list item. */
export function cutPartStepDetail(
  provider: string,
  clientName: string | null,
  original: ClassifiedFile,
  part: FetchedDocument,
  item: StepItem | null,
): ClassificationStepDetail {
  const pages = part.cutFrom?.pages ?? [];
  const product = part.fundProduct ?? null;
  return {
    clientName,
    provider,
    filename: part.filename,
    place: original.doc.siteGroup?.trim() || null,
    rowName: original.doc.title?.trim() || null,
    result: true,
    reason: `cut from the downloaded file: its pages name ${product ?? 'one product'}`,
    pageCount: pages.length,
    pages: original.answer.pages.filter((page) => pages.includes(page.page)),
    product,
    kind: part.kind ?? null,
    documentType: null,
    decidedFrom: 'cut',
    decidedBy: null,
    outcome: 'classified',
    leftOut: null,
    notRecognised: null,
    cut: false,
    parts: [],
    item: item?.name ?? null,
    created: item?.created ?? false,
    cutFrom: { filename: original.doc.filename, pages: [...pages] },
  };
}
