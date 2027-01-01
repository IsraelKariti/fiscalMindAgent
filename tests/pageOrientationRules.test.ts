import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildPageOrientationCall, PAGE_ORIENTATION_PROMPT } from '../src/agents/declarationOfCapital/pageOrientation.js';
import {
  PageOrientationSchema,
  pageOrientationSkip,
  validatePageOrientation,
  type PageOrientation,
  type PageOrientationCandidate,
} from '../src/agents/declarationOfCapital/pageOrientationRules.js';

type Side = 'left' | 'right' | 'bottom';

function answer(...pages: Array<[number, Side]>): PageOrientation {
  return { turned_pages: pages.map(([page, text_top_side]) => ({ page, text_top_side })) };
}

const failedKeys = (gate: ReturnType<typeof validatePageOrientation>): string[] => gate.checks.filter((c) => !c.passed).map((c) => c.key);

// ── The gate: validate_page_orientation ─────────────────────────────────────

test('every page on its side is accepted, with one quarter turn clockwise per page', () => {
  const gate = validatePageOrientation(answer([1, 'left'], [2, 'left'], [3, 'left'], [4, 'left'], [5, 'left']), 5);
  assert.equal(gate.result, true);
  assert.equal(gate.reason, null);
  assert.deepEqual(gate.turns, [1, 2, 3, 4, 5].map((page) => ({ page, degrees: 90 })));
});

test('an accepted answer lists both checks, passed, with what each looked at', () => {
  const gate = validatePageOrientation(answer([1, 'left'], [2, 'right']), 5);
  assert.deepEqual(gate.checks, [
    { key: 'turned_pages_inside_file', passed: true, note: null, observed: '1 left, 2 right', expected: '5' },
    { key: 'turned_pages_listed_once', passed: true, note: null, observed: '1 left, 2 right', expected: null },
  ]);
});

test('an empty list is accepted: every page is upright and nothing is turned', () => {
  const gate = validatePageOrientation(answer(), 5);
  assert.equal(gate.result, true);
  assert.deepEqual(gate.turns, []);
  assert.deepEqual(gate.checks, [
    { key: 'turned_pages_inside_file', passed: true, note: null, observed: 'none', expected: '5' },
    { key: 'turned_pages_listed_once', passed: true, note: null, observed: 'none', expected: null },
  ]);
});

test('each side gets its turn: left 90, bottom 180, right 270', () => {
  const gate = validatePageOrientation(answer([1, 'left'], [2, 'bottom'], [3, 'right']), 3);
  assert.deepEqual(gate.turns, [
    { page: 1, degrees: 90 },
    { page: 2, degrees: 180 },
    { page: 3, degrees: 270 },
  ]);
});

test('one page upside down: only that page is turned', () => {
  const gate = validatePageOrientation(answer([3, 'bottom']), 4);
  assert.deepEqual(gate.turns, [{ page: 3, degrees: 180 }]);
});

test('the accepted turns come in page order, whatever the order of the answer', () => {
  const gate = validatePageOrientation(answer([3, 'left'], [1, 'right']), 3);
  assert.deepEqual(gate.turns, [
    { page: 1, degrees: 270 },
    { page: 3, degrees: 90 },
  ]);
  assert.deepEqual(gate.proposed, [
    { page: 3, side: 'left' },
    { page: 1, side: 'right' },
  ]);
});

test('the first and the last page of the file are inside it (boundary)', () => {
  assert.equal(validatePageOrientation(answer([1, 'left'], [5, 'left']), 5).result, true);
  assert.equal(validatePageOrientation(answer([1, 'bottom']), 1).result, true);
});

test('a page past the last page is rejected, and the second check did not run', () => {
  const gate = validatePageOrientation(answer([2, 'left'], [7, 'left']), 5);
  assert.equal(gate.result, false);
  assert.deepEqual(gate.turns, []);
  assert.deepEqual(gate.proposed, [
    { page: 2, side: 'left' },
    { page: 7, side: 'left' },
  ]);
  assert.deepEqual(gate.checks, [
    { key: 'turned_pages_inside_file', passed: false, note: 'page 7 is outside the file (5 pages)', observed: '2 left, 7 left', expected: '5' },
  ]);
  assert.equal(gate.reason, 'page 7 is outside the file (5 pages)');
});

test('page 0 is rejected', () => {
  assert.deepEqual(failedKeys(validatePageOrientation(answer([0, 'left']), 5)), ['turned_pages_inside_file']);
});

test('a page listed twice is rejected, also with the same side', () => {
  const gate = validatePageOrientation(answer([2, 'left'], [2, 'right']), 5);
  assert.equal(gate.result, false);
  assert.deepEqual(gate.turns, []);
  assert.deepEqual(gate.checks, [
    { key: 'turned_pages_inside_file', passed: true, note: null, observed: '2 left, 2 right', expected: '5' },
    { key: 'turned_pages_listed_once', passed: false, note: 'page 2 is listed more than once', observed: '2 left, 2 right', expected: null },
  ]);
  assert.equal(gate.reason, 'page 2 is listed more than once');
  assert.deepEqual(failedKeys(validatePageOrientation(answer([4, 'left'], [4, 'left']), 5)), ['turned_pages_listed_once']);
});

// ── The answer form ─────────────────────────────────────────────────────────

test('the answer form takes the three sides only, and whole page numbers only', () => {
  assert.equal(PageOrientationSchema.safeParse({ turned_pages: [{ page: 1, text_top_side: 'left' }] }).success, true);
  assert.equal(PageOrientationSchema.safeParse({ turned_pages: [] }).success, true);
  assert.equal(PageOrientationSchema.safeParse({ turned_pages: [{ page: 1, text_top_side: 'top' }] }).success, false);
  assert.equal(PageOrientationSchema.safeParse({ turned_pages: [{ page: 1.5, text_top_side: 'left' }] }).success, false);
  assert.equal(PageOrientationSchema.safeParse({}).success, false);
});

// ── Which files go to the stage ─────────────────────────────────────────────

const scan: PageOrientationCandidate = { contentType: 'application/pdf', parentFileId: null, originalBlobKey: null, analysisStatus: 'pending' };
const pages = (pageCount: number, hasFonts = false) => ({ pageCount, hasFonts });

test('a scanned PDF goes to the stage, whatever its number of pages', () => {
  assert.equal(pageOrientationSkip(scan), null);
  assert.equal(pageOrientationSkip({ ...scan, pdf: pages(1) }), null);
  assert.equal(pageOrientationSkip({ ...scan, pdf: pages(5) }), null);
  assert.equal(pageOrientationSkip({ ...scan, contentType: 'Application/PDF; charset=binary', pdf: pages(2) }), null);
});

test('an image and a spreadsheet are skipped', () => {
  assert.equal(pageOrientationSkip({ ...scan, contentType: 'image/jpeg' }), 'not_pdf');
  assert.equal(pageOrientationSkip({ ...scan, contentType: 'text/plain' }), 'not_pdf');
});

test('a PDF that holds a font has a text layer and is skipped', () => {
  assert.equal(pageOrientationSkip({ ...scan, pdf: pages(5, true) }), 'has_text_layer');
});

test('a part cut out of another file is skipped', () => {
  assert.equal(pageOrientationSkip({ ...scan, parentFileId: 'file-1' }), 'part_of_file');
});

test('a file that was turned once is skipped', () => {
  assert.equal(pageOrientationSkip({ ...scan, originalBlobKey: 'clients/c/a/scan.pdf' }), 'already_turned');
});

test('a file that was cut into parts on an earlier run is skipped', () => {
  assert.equal(pageOrientationSkip({ ...scan, analysisStatus: 'split' }), 'already_split');
});

test('a PDF code cannot open is skipped', () => {
  assert.equal(pageOrientationSkip({ ...scan, pdf: null }), 'cannot_open');
  assert.equal(pageOrientationSkip({ ...scan, pdf: pages(0) }), 'cannot_open');
});

// ── The request ─────────────────────────────────────────────────────────────

test('the request: the instructions with the page count in the system turn, the file and its name in the user turn', () => {
  const bytes = Buffer.from('%PDF-1.7 scan');
  const spec = buildPageOrientationCall({ bytes, filename: 'contract.pdf', pageCount: 5 });
  assert.equal(spec.purpose, 'page_orientation');
  assert.equal(spec.temperature, 0);
  assert.equal(spec.systemInstruction, PAGE_ORIENTATION_PROMPT.replaceAll('{{page_count}}', '5'));
  assert.equal(spec.systemInstruction!.includes('{{'), false);
  assert.deepEqual(spec.contents, [
    {
      role: 'user',
      parts: [{ inlineData: { mimeType: 'application/pdf', data: bytes.toString('base64') } }, { text: 'שם הקובץ כפי שנשלח: contract.pdf' }],
    },
  ]);
  const schema = spec.responseJsonSchema as { properties: { turned_pages: { items: { properties: { text_top_side: { enum: string[] } } } } } };
  assert.deepEqual(schema.properties.turned_pages.items.properties.text_top_side.enum, ['left', 'right', 'bottom']);
});
