import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { cutPdf, cutPdfPages, readPdfFacts, readPdfPageCount } from '../src/agents/declarationOfCapital/pdfPages.js';
import { isOneRun, pageRunsText } from '../src/agents/declarationOfCapital/pageRuns.js';

/** A PDF whose page N is (100 + N) points wide, so a cut page can be told apart by its width. */
async function pdfWithPages(count: number): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (let n = 1; n <= count; n += 1) pdf.addPage([100 + n, 200]);
  return Buffer.from(await pdf.save());
}

async function pageWidths(bytes: Buffer): Promise<number[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((p) => p.getWidth());
}

test('a PDF with no font is a scan: its page count, and no text layer', async () => {
  assert.deepEqual(await readPdfFacts(await pdfWithPages(3)), { pageCount: 3, hasFonts: false });
});

test('a PDF that draws text holds a font, also when only one page has text', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  pdf.addPage([595, 842]).drawText('Balance certificate', { x: 50, y: 780, size: 14, font: await pdf.embedFont(StandardFonts.Helvetica) });
  assert.deepEqual(await readPdfFacts(Buffer.from(await pdf.save())), { pageCount: 2, hasFonts: true });
});

test('a PDF that cannot be opened throws', async () => {
  await assert.rejects(readPdfFacts(Buffer.from('%PDF-1.7 damaged')));
});

test('reads the page count of a PDF', async () => {
  assert.equal(await readPdfPageCount(await pdfWithPages(5)), 5);
});

test('cuts a five-page PDF into 1-3 and 4-5, keeping the pages and their order', async () => {
  const parts = await cutPdf(await pdfWithPages(5), [
    { from: 1, to: 3 },
    { from: 4, to: 5 },
  ]);
  assert.equal(parts.length, 2);
  assert.deepEqual(await pageWidths(parts[0]!), [101, 102, 103]);
  assert.deepEqual(await pageWidths(parts[1]!), [104, 105]);
});

test('a single-page range gives a one-page PDF', async () => {
  const [part] = await cutPdf(await pdfWithPages(3), [{ from: 2, to: 2 }]);
  assert.deepEqual(await pageWidths(part!), [102]);
});

test('a range outside the file throws', async () => {
  await assert.rejects(cutPdf(await pdfWithPages(3), [{ from: 2, to: 4 }]), /outside the file/);
});

test('a buffer that is not a PDF throws', async () => {
  const garbage = Buffer.from('this is not a pdf');
  await assert.rejects(readPdfPageCount(garbage));
  await assert.rejects(cutPdf(garbage, [{ from: 1, to: 1 }]));
});

// A part cut by code from a downloaded fund file may hold pages that are not
// one run (openspec `altshuler-file-split-by-fund`).
test('cuts by page lists: pages 1, 2 and 5 give a three-page PDF in that order', async () => {
  const parts = await cutPdfPages(await pdfWithPages(7), [
    [1, 2, 5],
    [3, 6],
    [4, 7],
  ]);
  assert.deepEqual(await pageWidths(parts[0]!), [101, 102, 105]);
  assert.deepEqual(await pageWidths(parts[1]!), [103, 106]);
  assert.deepEqual(await pageWidths(parts[2]!), [104, 107]);
});

test('a page list outside the file, or an empty one, throws', async () => {
  await assert.rejects(cutPdfPages(await pdfWithPages(3), [[1, 4]]), /outside the file/);
  await assert.rejects(cutPdfPages(await pdfWithPages(3), [[]]), /outside the file/);
});

test('a page list reads as runs', () => {
  assert.equal(pageRunsText([1, 2, 5]), '1-2, 5');
  assert.equal(pageRunsText([3, 4]), '3-4');
  assert.equal(pageRunsText([6]), '6');
  assert.equal(pageRunsText([1, 2, 5], '_'), '1-2_5');
  assert.equal(isOneRun([3, 4, 5]), true);
  assert.equal(isOneRun([1, 2, 5]), false);
});
