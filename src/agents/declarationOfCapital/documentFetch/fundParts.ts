import type { FetchedProductAnswer, FetchedProductReader } from './fetchedKinds.js';
import { fundPartsOfPages, type FundPageRead, type FundPagesRead } from './fundPages.js';
import { kindKeyOf, type FundProduct } from './fundProduct.js';
import type { FetchedDocument } from './types.js';

/**
 * The fund parts of a download (openspec `altshuler-file-split-by-fund`).
 *
 * A site that gives one file for several funds (Altshuler Shaham: one PDF per
 * tab, the "גמל" file holds every fund of the tab) cannot say which funds a
 * file holds. The file can: every page prints a title that names its fund. So
 * before the delivery chooses a list item, each downloaded file is read page
 * by page, and a file of two or more fund products is cut into one part per
 * product. Code decides all of it; a model reads only a file with no title.
 *
 * No imports of a PDF library, of the database or of the audit log: the page
 * reader, the cutter and the model reader are parameters, so the tests run
 * with fakes (tests/fundParts.test.ts).
 */

/** The page cap of the read. A fund file has a page per account and per product; a longer file is not cut. */
export const FUND_READ_MAX_PAGES = 40;

/**
 * What the delivery does with one downloaded file:
 * - `cut`: two or more products — one part per product;
 * - `one_product`: one product — the file is one part, not cut;
 * - `no_title`: code found no fund title (or could not read the text) — a model reads the file;
 * - `two_products_on_a_page`: a page prints titles of two products — never cut;
 * - `too_many_pages`: the file is longer than the read — never cut;
 * - `cut_failed`: the cut or the storing of a part failed — the file is delivered whole.
 * Every outcome after `one_product` files the whole file by the site tab it came from.
 */
export type FundFileOutcome = 'cut' | 'one_product' | 'no_title' | 'two_products_on_a_page' | 'too_many_pages' | 'cut_failed';

/** The read of one downloaded file, and what became of it; one `document_fetch.file_split` step. */
export interface FundFileRead {
  /** The place of the file in the download. */
  fileIndex: number;
  filename: string;
  /** The number of pages of the file; null when the text could not be read. */
  pageCount: number | null;
  /** The product and the title kind read for each page; empty when the text could not be read. */
  pages: FundPageRead[];
  outcome: FundFileOutcome;
  /** The parts this file gave: indexes into `FundDelivery.parts`. */
  partIndexes: number[];
  /** What the model read answered for a `no_title` file; null when it was not asked or gave no answer. */
  modelRead: FetchedProductAnswer | null;
}

/** The parts of a delivery, in the order they are filed, and the read of every downloaded file. */
export interface FundDelivery {
  parts: FetchedDocument[];
  files: FundFileRead[];
}

/** The text of each page of a downloaded file and its page count. May throw: a failed read counts as no title. */
export type FetchedPagesReader = (doc: FetchedDocument) => Promise<{ texts: string[]; pageCount: number }>;

/** One PDF per page list of a downloaded file. May throw: the file is then delivered whole. */
export type FetchedCutter = (doc: FetchedDocument, pageLists: number[][]) => Promise<Buffer[]>;

/** What the page read of one file decided, before any cut. */
export interface FundFileDecision {
  read: FundPagesRead | null;
  pageCount: number | null;
  outcome: Exclude<FundFileOutcome, 'cut_failed'>;
}

/** The outcome the read of a file leads to. Pure. */
export function fundFileOutcome(read: FundPagesRead | null, pagesRead: number, pageCount: number | null): FundFileDecision['outcome'] {
  if (!read || !read.titled) return 'no_title';
  if (read.conflict) return 'two_products_on_a_page';
  if (pageCount !== null && pageCount > pagesRead) return 'too_many_pages';
  return read.parts.length >= 2 ? 'cut' : 'one_product';
}

/**
 * Reads the fund of every page of every downloaded file. Reader errors never
 * leave this function: a file whose text cannot be read is a `no_title` file.
 */
export async function readFetchedFunds(docs: readonly FetchedDocument[], readPages: FetchedPagesReader): Promise<FundFileDecision[]> {
  const decisions: FundFileDecision[] = [];
  for (const doc of docs) {
    let read: FundPagesRead | null = null;
    let pageCount: number | null = null;
    let pagesRead = 0;
    try {
      const pages = await readPages(doc);
      read = fundPartsOfPages(pages.texts);
      pageCount = pages.pageCount;
      pagesRead = pages.texts.length;
    } catch {
      read = null;
    }
    decisions.push({ read, pageCount, outcome: fundFileOutcome(read, pagesRead, pageCount) });
  }
  return decisions;
}

/** The file name of a part: the original's name with the pages of the part, `<base>-p1-2_5.pdf`. */
function partFilename(filename: string, pagesText: string): string {
  return `${filename.replace(/\.pdf$/i, '')}-p${pagesText}.pdf`;
}

/**
 * Builds the parts of the delivery from the reads: a file of several products
 * is cut into one part per product, a file of one product is one part that
 * carries its product, and every other file stays whole with the kind the
 * runner gave. A cut that throws leaves its file whole (`cut_failed`).
 *
 * `pagesText` names the pages of a part for its file name (pageRuns.ts ·
 * pageRunsText); a parameter so this file imports nothing of the PDF code.
 */
export async function cutFetchedByFund(
  docs: readonly FetchedDocument[],
  decisions: readonly FundFileDecision[],
  cut: FetchedCutter,
  pagesText: (pages: readonly number[]) => string,
): Promise<FundDelivery> {
  const parts: FetchedDocument[] = [];
  const files: FundFileRead[] = [];
  for (const [fileIndex, doc] of docs.entries()) {
    const decision = decisions[fileIndex]!;
    const file: FundFileRead = {
      fileIndex,
      filename: doc.filename,
      pageCount: decision.pageCount,
      pages: decision.read?.pages ?? [],
      outcome: decision.outcome,
      partIndexes: [],
      modelRead: null,
    };
    const fundParts = decision.read?.parts ?? [];
    if (decision.outcome === 'cut') {
      try {
        const buffers = await cut(
          doc,
          fundParts.map((p) => p.pages),
        );
        for (const [n, part] of fundParts.entries()) {
          file.partIndexes.push(parts.length);
          parts.push({
            ...doc,
            buffer: buffers[n]!,
            filename: partFilename(doc.filename, pagesText(part.pages)),
            kind: kindKeyOf(part.product),
            fundProduct: part.product,
            cutFrom: { fileIndex, pages: [...part.pages] },
          });
        }
      } catch {
        file.outcome = 'cut_failed';
      }
    }
    if (file.partIndexes.length === 0) {
      const product: FundProduct | null = file.outcome === 'one_product' ? fundParts[0]!.product : null;
      file.partIndexes.push(parts.length);
      parts.push(product ? { ...doc, kind: kindKeyOf(product), fundProduct: product } : { ...doc });
    }
    files.push(file);
  }
  return { parts, files };
}

/**
 * The model round: one `file_classification` read for every file in which
 * code found no title. The answer is kept on the file's read and on its part
 * (`productRead`), for the item choice and for the trace. A failed read is no
 * answer; no call is made for a file code could read.
 */
export async function readUntitledByModel(delivery: FundDelivery, readDocumentType: FetchedProductReader): Promise<void> {
  for (const file of delivery.files) {
    if (file.outcome !== 'no_title') continue;
    const part = delivery.parts[file.partIndexes[0]!]!;
    let answer: FetchedProductAnswer | null = null;
    try {
      answer = await readDocumentType(part);
    } catch {
      answer = null;
    }
    file.modelRead = answer;
    if (answer) part.productRead = { source: 'model', title: null, matchedDocumentId: answer.matchedDocumentId };
  }
}

/** One part of the `document_fetch.file_split` step. */
export interface FileSplitStepPart {
  product: FundProduct | null;
  /** The pages of the part in its file; null for a file that was not cut. */
  pages: number[] | null;
  /** The name of the list item the part was attached to; null when it stayed unattached. */
  item: string | null;
  /** True when that item was created by this delivery. */
  created: boolean;
}

export interface FileSplitStepDetail {
  clientName: string | null;
  provider: string;
  filename: string;
  pageCount: number | null;
  pages: FundPageRead[];
  /** True when the file was cut into two or more parts. */
  cut: boolean;
  /** Why the file was not cut; null for a file that was. */
  notCutBecause: Exclude<FundFileOutcome, 'cut'> | null;
  parts: FileSplitStepPart[];
  /** For a file with no title: the catalog type the model read and the item it named; null when no model read answered. */
  modelRead: { documentType: string | null; item: string | null } | null;
  [key: string]: unknown;
}

/** The outcomes the trace shows as a warning: code could not decide the file from its titles. */
export function fileSplitIsWarning(outcome: FundFileOutcome): boolean {
  return outcome !== 'cut' && outcome !== 'one_product';
}

/**
 * The detail of the `document_fetch.file_split` step of one downloaded file:
 * the product read for each page, whether the file was cut, and for each part
 * its product, its pages and its list item. `fileParts` are the parts of this
 * file as they were stored (the whole file after a failed cut); `itemOf`
 * answers the item a part was attached to; `modelItemName` the name of the
 * item the model read named. Pure; the caller owns the client's list (deliver.ts).
 */
export function fileSplitDetail(
  provider: string,
  clientName: string | null,
  file: FundFileRead,
  fileParts: readonly FetchedDocument[],
  itemOf: (part: FetchedDocument) => { name: string; created: boolean } | null,
  modelItemName: string | null = null,
): FileSplitStepDetail {
  return {
    clientName,
    provider,
    filename: file.filename,
    pageCount: file.pageCount,
    pages: file.pages,
    cut: file.outcome === 'cut',
    notCutBecause: file.outcome === 'cut' ? null : file.outcome,
    parts: fileParts.map((part) => {
      const item = itemOf(part);
      return { product: part.fundProduct ?? null, pages: part.cutFrom?.pages ?? null, item: item?.name ?? null, created: item?.created ?? false };
    }),
    modelRead: file.modelRead ? { documentType: file.modelRead.documentType, item: modelItemName } : null,
  };
}
