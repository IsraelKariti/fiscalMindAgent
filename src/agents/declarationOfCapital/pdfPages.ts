import { PDFDocument } from 'pdf-lib';

/**
 * The only module that touches the PDF library: reading a file's page count
 * and cutting it into one PDF per page range. Both throw on a PDF the library
 * cannot open (encrypted, damaged) — the caller treats a throw as "no split".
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
