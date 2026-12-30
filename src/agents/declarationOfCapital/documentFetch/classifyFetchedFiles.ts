import type { ClassifierAnswer, ClassifierFile, FetchedProduct, NoAnswerReason } from './classifiers/types.js';
import { FUND_PRODUCT_WORDS_HE, kindKeyOf, type FundProduct } from './fundProduct.js';
import type { FetchProviderSpec } from './providers.js';
import { MANAGERS_INSURANCE_KIND, type FetchedDocument, type LeftOutReason } from './types.js';

/**
 * The second stage of every download from a fund site (openspec
 * `document-fetch`, "What a downloaded file is, is decided from the file when
 * its place does not say"): the download code of the site got the files, and
 * here code classifies every file from its text.
 *
 * This driver is the same for every site. It reads the text of the files,
 * asks the rules of the site once (`spec.classifyFiles`, one file of rules per
 * site in classifiers/), and handles each answer in one way:
 *
 * - one product → the file is that product (`classified`), or it is left out
 *   when the product is no document of the client's list (`left_out`);
 * - several products → the file is cut into one file per product (`cut`);
 * - no answer, or a cut that failed → the file is not recognised
 *   (`not_recognised`): it is kept and attached to no item.
 *
 * The place of a file on the site and the kind the download code wrote are
 * never read here: the kind of a classified file is set from its product.
 * No model is called, and nothing here throws: a download must not fail on
 * the classification.
 *
 * No imports of a PDF library, of the database or of the audit log: the page
 * reader and the cutter are parameters, so the tests run with fakes
 * (tests/classifyFetchedFiles.test.ts).
 */

/** What became of one downloaded file. */
export type ClassifiedOutcome = 'classified' | 'cut' | 'left_out' | 'not_recognised';

/** Why a file was not recognised: the reason the rules gave, or a cut that failed. */
export type NotRecognisedReason = NoAnswerReason | 'cut_failed';

/** Where the product of a file came from: its own marks, or another file of the same account. */
export type DecidedFrom = 'own_marks' | 'account';

/** The classification of one downloaded file; one `classify_fetched_file` step. */
export interface ClassifiedFile {
  /** The place of the file in the download. */
  fileIndex: number;
  /** The file as the download code handed it over. */
  doc: FetchedDocument;
  /** The number of pages of the file; null when its text could not be read. */
  pageCount: number | null;
  /** What the rules of the site answered: the marks, the pages, and the answer. */
  answer: ClassifierAnswer;
  outcome: ClassifiedOutcome;
  /** Set for `not_recognised`. */
  notRecognised: NotRecognisedReason | null;
  /** Set for `left_out`. */
  leftOut: LeftOutReason | null;
  /** The product of the whole file; null for a file that was cut or not recognised. */
  product: FetchedProduct | null;
  /** The document type of the provider the product stands for; null when the provider has none. */
  kind: string | null;
  /** The type of the client's own catalog the product stands for; null when there is none. */
  documentType: string | null;
  decidedFrom: DecidedFrom | null;
  /** For `account`: the name of the file whose marks decided. */
  decidedBy: string | null;
  /** The documents this file gave to the delivery: indexes into `ClassifiedDownload.docs`. Empty for a file that is left out or not recognised. */
  partIndexes: number[];
}

export interface ClassifiedDownload {
  /** The documents that go on through the delivery, in download order: a whole file, or the parts of a cut file. */
  docs: FetchedDocument[];
  /** One entry per downloaded file, in download order. */
  files: ClassifiedFile[];
}

/** The text of each page of a downloaded file and its page count. May throw: a failed read is a file with no text. */
export type FetchedPagesReader = (doc: FetchedDocument) => Promise<{ texts: string[]; pageCount: number }>;

/** One PDF per page list of a downloaded file. May throw: the file is then not recognised (`cut_failed`). */
export type FetchedCutter = (doc: FetchedDocument, pageLists: number[][]) => Promise<Buffer[]>;

const FUND_PRODUCTS: ReadonlySet<string> = new Set<FundProduct>(['study_fund', 'provident_fund', 'investment_provident_fund', 'pension_fund']);

/** True for one of the four fund products. */
export function isFundProduct(product: FetchedProduct | string | null | undefined): product is FundProduct {
  return typeof product === 'string' && FUND_PRODUCTS.has(product);
}

/**
 * The document kind of a provider a product is delivered under: the two kind
 * keys every fund site has, and the managers insurance kind of the insurance
 * companies. Null for life insurance with no savings, which is never delivered.
 */
export function kindOfProduct(product: FetchedProduct): string | null {
  if (isFundProduct(product)) return kindKeyOf(product);
  return product === 'managers_insurance' ? MANAGERS_INSURANCE_KIND : null;
}

/** The file name of a part: the original's name with the pages of the part, `<base>-p1-2_5.pdf`. */
function partFilename(filename: string, pagesText: string): string {
  return `${filename.replace(/\.pdf$/i, '')}-p${pagesText}.pdf`;
}

/** The answer for a file the rules could not be asked about. */
const NO_TEXT: ClassifierAnswer = { marks: [], pages: [], noAnswer: 'no_text' };

/**
 * Classifies the files of one download with the rules of its site.
 *
 * `fetchTypeKey` maps a provider's capital-declaration type to the client's
 * own catalog (the collector profile's). `pagesText` names the pages of a part
 * for its file name (pageRuns.ts · pageRunsText); a parameter so this file
 * imports nothing of the PDF code.
 */
export async function classifyFetchedFiles(
  spec: Pick<FetchProviderSpec, 'documents' | 'classifyFiles'>,
  fetched: readonly FetchedDocument[],
  readPages: FetchedPagesReader,
  cut: FetchedCutter,
  pagesText: (pages: readonly number[]) => string,
  fetchTypeKey: (capitalTypeKey: string) => string = (key) => key,
): Promise<ClassifiedDownload> {
  // Stage two starts here: the text of every file, and nothing else of it.
  const inputs: ClassifierFile[] = [];
  for (const doc of fetched) {
    try {
      const pages = await readPages(doc);
      inputs.push({ pages: pages.texts, pageCount: pages.pageCount, accountNumber: doc.accountNumber?.trim() || null });
    } catch {
      inputs.push({ pages: [], pageCount: null, accountNumber: doc.accountNumber?.trim() || null });
    }
  }

  let answers: ClassifierAnswer[];
  try {
    answers = spec.classifyFiles ? spec.classifyFiles(inputs) : [];
  } catch {
    answers = [];
  }
  // Rules that threw, or answered for another number of files, answered nothing.
  if (answers.length !== fetched.length) answers = fetched.map(() => NO_TEXT);

  const docs: FetchedDocument[] = [];
  const files: ClassifiedFile[] = [];
  for (const [fileIndex, doc] of fetched.entries()) {
    const answer = answers[fileIndex]!;
    const file: ClassifiedFile = {
      fileIndex,
      doc,
      pageCount: inputs[fileIndex]!.pageCount,
      answer,
      outcome: 'not_recognised',
      notRecognised: null,
      leftOut: null,
      product: null,
      kind: null,
      documentType: null,
      decidedFrom: null,
      decidedBy: null,
      partIndexes: [],
    };
    files.push(file);
    const typeOf = (kind: string | null) => (kind ? spec.documents.find((t) => t.key === kind) : undefined);

    if (answer.parts && answer.parts.length >= 2) {
      // Every part must be a document of the provider, else nothing of the file can be filed.
      if (answer.parts.some((part) => !typeOf(kindKeyOf(part.product)))) {
        file.outcome = 'left_out';
        file.leftOut = 'not_a_list_document';
        continue;
      }
      try {
        const buffers = await cut(
          doc,
          answer.parts.map((part) => [...part.pages]),
        );
        if (buffers.length !== answer.parts.length) throw new Error('the cut gave another number of parts');
        for (const [n, part] of answer.parts.entries()) {
          file.partIndexes.push(docs.length);
          docs.push({
            ...doc,
            buffer: buffers[n]!,
            filename: partFilename(doc.filename, pagesText(part.pages)),
            kind: kindKeyOf(part.product),
            fundProduct: part.product,
            productRead: { product: part.product, title: FUND_PRODUCT_WORDS_HE[part.product] },
            cutFrom: { fileIndex, pages: [...part.pages] },
          });
        }
        file.outcome = 'cut';
        file.decidedFrom = 'own_marks';
      } catch {
        file.partIndexes = [];
        file.notRecognised = 'cut_failed';
      }
      continue;
    }

    const product = answer.product ?? null;
    if (!product) {
      file.notRecognised = answer.noAnswer ?? 'no_mark';
      continue;
    }
    file.product = product;
    file.decidedFrom = answer.decidedByFile === undefined ? 'own_marks' : 'account';
    file.decidedBy = answer.decidedByFile === undefined ? null : (fetched[answer.decidedByFile]?.filename ?? null);
    if (product === 'life_insurance_no_savings') {
      file.outcome = 'left_out';
      file.leftOut = 'no_savings';
      continue;
    }
    const kind = kindOfProduct(product);
    const type = typeOf(kind);
    if (!kind || !type) {
      // A product the provider has no document type for (managers insurance for a list with no such type).
      file.outcome = 'left_out';
      file.leftOut = 'not_a_list_document';
      continue;
    }
    file.kind = kind;
    file.documentType = type.catalogTypeKey ? fetchTypeKey(type.catalogTypeKey) : null;
    file.outcome = 'classified';
    file.partIndexes.push(docs.length);
    docs.push({
      ...doc,
      kind,
      fundProduct: isFundProduct(product) ? product : null,
      // A fund title names the product in words an item name may hold; another mark names no item.
      productRead: { product, title: answer.byTitle && isFundProduct(product) ? FUND_PRODUCT_WORDS_HE[product] : null },
    });
  }
  return { docs, files };
}
