/**
 * The text of a PDF, as lines, read in code (openspec
 * `phoenix-provident-fund-kind`). Used where a fixed rule must find a known
 * line in a document the platform downloaded itself, so no model is asked
 * (documentFetch/classifiers/).
 *
 * `fileText.ts` is the dependency-free reader of the injection regex step; it
 * returns glyph ids, not letters, for Hebrew in the fonts the fund sites use.
 * This one uses `pdfjs-dist` (Mozilla's PDF reader, pure JavaScript), which
 * maps those fonts to real letters.
 *
 * What the reader gives back, and what this file does with it: one item per
 * run of text, each with its place on the page. The fund sites write Hebrew
 * one letter per item, so words exist only after the items of a line are
 * joined by their places (`linesOfItems`).
 *
 * Limits, by design:
 *  - a scanned PDF has no text layer: the result is empty lines or '';
 *  - the letter order inside a Hebrew line depends on the program that wrote
 *    the PDF, so a caller that looks for Hebrew words must test both orders;
 *  - only the first `MAX_PAGES` pages are read.
 *
 * Safety: the bytes come from an outside site. The reader runs with code
 * generation off (`isEvalSupported: false`), on a file no larger than
 * `MAX_PDF_BYTES`, for a bounded number of pages. The time limit ends a read
 * that waits; it cannot stop a read that keeps the thread busy, which is what
 * the size and page caps are for. Any failure throws: the caller decides what
 * "no text" means.
 */

/** A file larger than this is refused. The fund reports are about 100 KB. */
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Pages read from the start of the file. The fund reports have 1 to 5 pages. */
const MAX_PAGES = 15;
/** How long one read may wait. */
const TIME_LIMIT_MS = 15_000;

/** One run of text with its place on the page, as the reader returns it. */
export interface PlacedText {
  str: string;
  /** Left edge. */
  x: number;
  /** Baseline height on the page. */
  y: number;
  width: number;
  height: number;
}

/**
 * Joins placed runs of text into lines. Two neighbours on the same height are
 * one word when they touch, and two words when the gap between them is wider
 * than a part of the letter height; a change of height starts a new line.
 * The order of the runs is kept as given. Pure.
 */
export function linesOfItems(items: readonly PlacedText[]): string {
  let text = '';
  let prev: PlacedText | null = null;
  for (const item of items) {
    if (!item.str) continue;
    const height = item.height || prev?.height || 10;
    if (prev) {
      const sameLine = Math.abs(prev.y - item.y) < height * 0.5;
      // Hebrew runs go right to left and Latin runs left to right, so the
      // neighbour may sit on either side: take the nearer pair of edges.
      const gap = Math.min(Math.abs(prev.x - (item.x + item.width)), Math.abs(item.x - (prev.x + prev.width)));
      text += !sameLine ? '\n' : gap > height * 0.2 ? ' ' : '';
    }
    text += item.str;
    prev = item;
  }
  return text;
}

/** True when the bytes start like a PDF (the marker may follow a few stray bytes). */
function looksLikePdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 1024).includes('%PDF-');
}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfjsModule: Promise<PdfJs> | null = null;

/** The reader is loaded on first use: most processes never read a PDF this way. */
function loadPdfJs(): Promise<PdfJs> {
  pdfjsModule ??= import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsModule;
}

/** The text of the first pages of a PDF, page by page, and how many pages the file has. */
export interface PdfPageTexts {
  /** One text per page read, in page order; one line of the page per line of the text. */
  texts: string[];
  /** The number of pages of the file; above `texts.length` when the page cap cut the read. */
  pageCount: number;
}

/**
 * The text of the first pages of a PDF, one line of the page per line of the
 * result, pages separated by a line break. Throws when the bytes are not a
 * PDF, when the file is over the size cap, when the reader cannot parse it,
 * and when the read runs over the time limit.
 */
export async function pdfText(bytes: Buffer): Promise<string> {
  return (await pdfPageTexts(bytes)).texts.join('\n');
}

/**
 * The same read, kept page by page, for a rule that must know the page of a
 * line (documentFetch/classifiers/marks/fundTitles.ts reads the title of each page).
 * `maxPages` is the page cap of the read; the default is the cap of `pdfText`.
 * Throws in the same cases as `pdfText`.
 */
export async function pdfPageTexts(bytes: Buffer, maxPages: number = MAX_PAGES): Promise<PdfPageTexts> {
  if (bytes.length > MAX_PDF_BYTES) throw new Error(`pdf text: the file is over the size cap (${bytes.length} bytes)`);
  if (!looksLikePdf(bytes)) throw new Error('pdf text: the file is not a PDF');

  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({
    // A copy: the reader takes over the buffer it is given.
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });

  const read = async (): Promise<PdfPageTexts> => {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      const items: PlacedText[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        items.push({
          str: item.str,
          x: Number(item.transform[4]),
          y: Number(item.transform[5]),
          width: item.width,
          height: item.height,
        });
      }
      pages.push(linesOfItems(items));
    }
    return { texts: pages, pageCount: doc.numPages };
  };

  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`pdf text: no result within ${TIME_LIMIT_MS} ms`)), TIME_LIMIT_MS);
  });
  try {
    return await Promise.race([read(), limit]);
  } finally {
    clearTimeout(timer);
    await task.destroy().catch(() => undefined);
  }
}
