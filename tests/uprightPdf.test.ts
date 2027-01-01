import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { PDFDocument, degrees } from 'pdf-lib';
import { turnOf, uprightPdf } from '../src/agents/declarationOfCapital/uprightPdf.js';

/** A PDF whose page N is (100 + N) points wide; `rotations` gives the rotation a page already has. */
async function pdfWithPages(count: number, rotations: Record<number, number> = {}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (let n = 1; n <= count; n += 1) {
    const page = pdf.addPage([100 + n, 200]);
    if (rotations[n] !== undefined) page.setRotation(degrees(rotations[n]!));
  }
  return Buffer.from(await pdf.save());
}

async function rotations(bytes: Buffer): Promise<number[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((p) => p.getRotation().angle);
}

async function pageWidths(bytes: Buffer): Promise<number[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((p) => p.getWidth());
}

test('the turn of each side: left a quarter turn clockwise, bottom a half turn, right three quarters', () => {
  assert.equal(turnOf('left'), 90);
  assert.equal(turnOf('bottom'), 180);
  assert.equal(turnOf('right'), 270);
});

test('every listed page gets its turn', async () => {
  const upright = await uprightPdf(await pdfWithPages(3), [
    { page: 1, degrees: 90 },
    { page: 2, degrees: 180 },
    { page: 3, degrees: 270 },
  ]);
  assert.deepEqual(await rotations(upright), [90, 180, 270]);
});

test('a page that is not listed keeps its rotation, and the pages keep their order and size', async () => {
  const upright = await uprightPdf(await pdfWithPages(4, { 2: 90 }), [{ page: 3, degrees: 180 }]);
  assert.deepEqual(await rotations(upright), [0, 90, 180, 0]);
  assert.deepEqual(await pageWidths(upright), [101, 102, 103, 104]);
});

test('a turn is added to the rotation the page already has', async () => {
  const upright = await uprightPdf(await pdfWithPages(2, { 1: 90, 2: 270 }), [
    { page: 1, degrees: 90 },
    { page: 2, degrees: 180 },
  ]);
  assert.deepEqual(await rotations(upright), [180, 90]);
});

test('an empty list of turns gives the same pages', async () => {
  const upright = await uprightPdf(await pdfWithPages(2, { 2: 180 }), []);
  assert.deepEqual(await rotations(upright), [0, 180]);
});

test('a page outside the file throws', async () => {
  await assert.rejects(uprightPdf(await pdfWithPages(2), [{ page: 3, degrees: 90 }]), /outside the file/);
  await assert.rejects(uprightPdf(await pdfWithPages(2), [{ page: 0, degrees: 90 }]), /outside the file/);
});

test('bytes that are not a PDF throw', async () => {
  await assert.rejects(uprightPdf(Buffer.from('this is not a pdf'), [{ page: 1, degrees: 90 }]));
});
