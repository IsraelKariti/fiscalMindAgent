import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';

/**
 * Reading a file's page count and whether it holds text, and cutting it into
 * one PDF per page range. All throw on a PDF the library cannot open
 * (encrypted, damaged) — the caller treats a throw as "no split". The turn of
 * pages is in uprightPdf.ts; no other module touches the PDF library.
 */

/** A run of consecutive pages, 1-based and inclusive. */
export interface PageRange {
  from: number;
  to: number;
}

export async function readPdfPageCount(bytes: Buffer): Promise<number> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPageCount();
}

/** What code reads from a PDF before the page_orientation stage. */
export interface PdfFacts {
  pageCount: number;
  /**
   * true when the file holds a font. Text in a PDF is always drawn with a font,
   * so a file with no font has no text layer: its pages are pictures (a scan).
   * A scan with a hidden text layer from a scanner's text recognition has a
   * font, and counts as a file with a text layer.
   */
  hasFonts: boolean;
}

const TYPE = PDFName.of('Type');
const FONT = PDFName.of('Font');

/**
 * The page count of a PDF and whether it holds a font (openspec
 * `upright-scanned-pages`: the stage runs only for a PDF with no text layer).
 * A font is looked for in two places: an object of the file whose type is
 * "Font", and the font list of each page.
 */
export async function readPdfFacts(bytes: Buffer): Promise<PdfFacts> {
  const pdf = await PDFDocument.load(bytes);
  let hasFonts = false;
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && object.get(TYPE) === FONT) {
      hasFonts = true;
      break;
    }
  }
  if (!hasFonts) {
    hasFonts = pdf.getPages().some((page) => {
      const fonts = page.node.Resources()?.lookupMaybe(FONT, PDFDict);
      return fonts !== undefined && fonts.keys().length > 0;
    });
  }
  return { pageCount: pdf.getPageCount(), hasFonts };
}

/** One new PDF per range, holding exactly that range's pages in order. Ranges must lie inside the file. */
export async function cutPdf(bytes: Buffer, ranges: PageRange[]): Promise<Buffer[]> {
  for (const range of ranges) {
    if (range.from > range.to) throw new Error(`page range ${range.from}-${range.to} is outside the file`);
  }
  return cutPdfPages(
    bytes,
    ranges.map((range) => Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from + i)),
  );
}

/**
 * One new PDF per page list, holding exactly the listed pages (1-based) in the
 * order listed. The pages of a list need not be one run: a part cut by code
 * from a downloaded fund file can be pages 1, 2 and 5 (openspec
 * `altshuler-file-split-by-fund`). Every page must lie inside the file.
 */
export async function cutPdfPages(bytes: Buffer, pageLists: readonly (readonly number[])[]): Promise<Buffer[]> {
  const source = await PDFDocument.load(bytes);
  const pageCount = source.getPageCount();
  const parts: Buffer[] = [];
  for (const pages of pageLists) {
    const outside = pages.find((n) => !Number.isInteger(n) || n < 1 || n > pageCount);
    if (pages.length === 0 || outside !== undefined) {
      throw new Error(`page ${outside ?? '(none)'} is outside the file (${pageCount} pages)`);
    }
    const part = await PDFDocument.create();
    for (const page of await part.copyPages(source, pages.map((n) => n - 1))) part.addPage(page);
    parts.push(Buffer.from(await part.save()));
  }
  return parts;
}
