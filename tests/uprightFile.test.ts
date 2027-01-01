import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { AuditEvent } from '../src/audit/audit.js';
import type { ClientFileRow } from '../src/db/types.js';
import type { ReadPageOrientationResult } from '../src/agents/declarationOfCapital/pageOrientation.js';
import { validatePageOrientation, type PageOrientation } from '../src/agents/declarationOfCapital/pageOrientationRules.js';
import { uprightBlobKey, uprightOrKeepAsReceivedWith, type UprightFileContext, type UprightFileDeps } from '../src/agents/declarationOfCapital/uprightFileCore.js';
import { readPdfFacts } from '../src/agents/declarationOfCapital/pdfPages.js';
import { uprightPdf } from '../src/agents/declarationOfCapital/uprightPdf.js';

const ctx: UprightFileContext = { clientId: 'client-1', clientName: 'Dana', agentInstanceId: 'instance-1', userId: 'user-1' };

const RECEIVED_KEY = 'clients/client-1/MM1-0/scan.pdf';
const UPRIGHT_KEY = 'clients/client-1/MM1-0/scan.pdf.upright.pdf';

const fileRow = (overrides: Partial<ClientFileRow> = {}): ClientFileRow =>
  ({
    id: 'file-1',
    client_id: 'client-1',
    blob_key: RECEIVED_KEY,
    original_blob_key: null,
    filename: 'scan.pdf',
    content_type: 'application/pdf',
    analysis_status: 'pending',
    parent_file_id: null,
    ...overrides,
  }) as unknown as ClientFileRow;

async function scanPdf(pages: number): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (let n = 1; n <= pages; n += 1) pdf.addPage([842, 595]);
  return Buffer.from(await pdf.save());
}

/** A PDF with one line of text on each page: it holds a font, so it has a text layer. */
async function textPdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= 2; n += 1) pdf.addPage([595, 842]).drawText(`Balance certificate, page ${n}`, { x: 50, y: 780, size: 14, font });
  return Buffer.from(await pdf.save());
}

async function rotations(bytes: Buffer): Promise<number[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((p) => p.getRotation().angle);
}

class HeldError extends Error {}

/** Fake model, storage and database: the answer of the model is given, everything else is recorded. */
function harness(answer: PageOrientation | Error, overrides: Partial<UprightFileDeps> = {}) {
  const calls: Array<{ filename: string; pageCount: number; bytes: Buffer; log: unknown }> = [];
  const audits: AuditEvent[] = [];
  const blobs = new Map<string, Buffer>();
  const deleted: string[] = [];
  const rowUpdates: Array<{ id: string; blobKey: string; sizeBytes: number; sha256: string }> = [];
  const usage: string[] = [];
  let stamps = 0;
  const deps: UprightFileDeps = {
    readPdfFacts,
    readPageOrientation: async (bytes, filename, pageCount, opts) => {
      calls.push({ filename, pageCount, bytes, log: opts.log });
      if (answer instanceof Error) throw answer;
      const result: ReadPageOrientationResult = {
        raw: answer,
        gate: validatePageOrientation(answer, pageCount),
        usage: { promptTokens: 10, outputTokens: 2 } as unknown as ReadPageOrientationResult['usage'],
        model: 'test-model',
      };
      return result;
    },
    addUsage: async (model) => {
      usage.push(model);
    },
    uprightPdf,
    uploadBlob: async (key, body) => {
      blobs.set(key, body);
    },
    deleteBlob: async (key) => {
      deleted.push(key);
      blobs.delete(key);
    },
    setUprightCopy: async (id, copy) => {
      rowUpdates.push({ id, ...copy });
      return true;
    },
    recordAudit: async (e) => {
      audits.push(e);
    },
    isProviderHeld: (err) => err instanceof HeldError,
    keepProcessing: async () => {
      stamps += 1;
    },
    ...overrides,
  };
  return { deps, calls, audits, blobs, deleted, rowUpdates, usage, stamps: () => stamps };
}

const allLeft = (pages: number): PageOrientation => ({ turned_pages: Array.from({ length: pages }, (_, i) => ({ page: i + 1, text_top_side: 'left' as const })) });
const actions = (audits: readonly AuditEvent[]): string[] => audits.map((a) => a.action);

test('a scan with every page on its side: the pages are turned, the copy is stored, the row points to it', async () => {
  const body = await scanPdf(5);
  const h = harness(allLeft(5));
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);

  assert.notEqual(bytes, body);
  assert.deepEqual(await rotations(bytes), [90, 90, 90, 90, 90]);
  assert.deepEqual([...h.blobs.keys()], [UPRIGHT_KEY]);
  assert.equal(h.blobs.get(UPRIGHT_KEY), bytes);
  assert.deepEqual(h.rowUpdates, [{ id: 'file-1', blobKey: UPRIGHT_KEY, sizeBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }]);
  assert.deepEqual(h.deleted, []);
  assert.deepEqual(h.usage, ['test-model']);
  assert.equal(h.stamps(), 1);
  assert.deepEqual(h.calls.map((c) => [c.filename, c.pageCount, c.bytes === body]), [['scan.pdf', 5, true]]);
  assert.deepEqual(h.calls[0]!.log, { userId: 'user-1', agentInstanceId: 'instance-1', clientId: 'client-1', clientFileId: 'file-1', purpose: 'page_orientation' });
});

test('the two steps of a turned file, in order, on the file: the check of the answer, then the turn', async () => {
  const h = harness({ turned_pages: [{ page: 2, text_top_side: 'bottom' }] });
  await uprightOrKeepAsReceivedWith(ctx, fileRow(), await scanPdf(3), h.deps);

  assert.deepEqual(actions(h.audits), ['validate_page_orientation', 'file.pages_turned']);
  for (const audit of h.audits) {
    assert.deepEqual([audit.actorType, audit.targetType, audit.targetId, audit.clientId, audit.severity], ['system', 'document_file', 'file-1', 'client-1', 'info']);
  }
  assert.deepEqual(h.audits[0]!.detail, {
    clientName: 'Dana',
    filename: 'scan.pdf',
    result: true,
    reason: null,
    pageCount: 3,
    turnedPageCount: 1,
    turnedPages: [{ page: 2, side: 'bottom' }],
    checks: [
      { key: 'turned_pages_inside_file', passed: true, note: null, observed: '2 bottom', expected: '3' },
      { key: 'turned_pages_listed_once', passed: true, note: null, observed: '2 bottom', expected: null },
    ],
  });
  assert.deepEqual(h.audits[1]!.detail, {
    clientName: 'Dana',
    fileId: 'file-1',
    filename: 'scan.pdf',
    result: true,
    reason: null,
    pageCount: 3,
    turnedPageCount: 1,
    pages: [{ page: 2, degrees: 180 }],
  });
});

test('only the listed page is turned', async () => {
  const h = harness({ turned_pages: [{ page: 3, text_top_side: 'bottom' }] });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), await scanPdf(4), h.deps);
  assert.deepEqual(await rotations(bytes), [0, 0, 180, 0]);
});

test('a one-page scan on its side is turned too', async () => {
  const h = harness({ turned_pages: [{ page: 1, text_top_side: 'right' }] });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), await scanPdf(1), h.deps);
  assert.deepEqual(await rotations(bytes), [270]);
  assert.equal(h.calls.length, 1);
});

test('an upright scan: the call and the check row, no turn step, nothing stored', async () => {
  const body = await scanPdf(2);
  const h = harness({ turned_pages: [] });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(actions(h.audits), ['validate_page_orientation']);
  assert.equal(h.audits[0]!.detail!['result'], true);
  assert.equal(h.blobs.size, 0);
  assert.deepEqual(h.rowUpdates, []);
});

test('a rejected answer turns nothing: the check row says why, and the file goes on as received', async () => {
  const body = await scanPdf(5);
  const h = harness({ turned_pages: [{ page: 7, text_top_side: 'left' }] });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(actions(h.audits), ['validate_page_orientation']);
  assert.deepEqual([h.audits[0]!.severity, h.audits[0]!.detail!['result'], h.audits[0]!.detail!['reason']], ['warning', false, 'page 7 is outside the file (5 pages)']);
  assert.equal(h.blobs.size, 0);
  assert.deepEqual(h.rowUpdates, []);
});

test('a failed model call: the file goes on as received, with no step and no change', async () => {
  const body = await scanPdf(2);
  const h = harness(new Error('the model is down'));
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(h.audits, []);
  assert.equal(h.blobs.size, 0);
  assert.deepEqual(h.rowUpdates, []);
});

test('a held provider is thrown to the caller, and nothing is changed', async () => {
  const h = harness(new HeldError('provider held'));
  await assert.rejects(uprightOrKeepAsReceivedWith(ctx, fileRow(), await scanPdf(2), h.deps), HeldError);
  assert.deepEqual(h.audits, []);
  assert.equal(h.blobs.size, 0);
  assert.deepEqual(h.rowUpdates, []);
});

test('the pages cannot be turned: one step with cannot_turn, the row unchanged, nothing stored', async () => {
  const body = await scanPdf(2);
  const h = harness(allLeft(2), {
    uprightPdf: async () => {
      throw new Error('cannot save');
    },
  });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(actions(h.audits), ['validate_page_orientation', 'file.pages_turned']);
  assert.deepEqual([h.audits[1]!.severity, h.audits[1]!.detail!['result'], h.audits[1]!.detail!['reason']], ['warning', false, 'cannot_turn']);
  assert.equal(h.blobs.size, 0);
  assert.deepEqual(h.rowUpdates, []);
});

test('the upright copy cannot be stored: one step with store_failed, the row unchanged', async () => {
  const body = await scanPdf(2);
  const h = harness(allLeft(2), {
    uploadBlob: async () => {
      throw new Error('storage is down');
    },
  });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(actions(h.audits), ['validate_page_orientation', 'file.pages_turned']);
  assert.deepEqual([h.audits[1]!.detail!['result'], h.audits[1]!.detail!['reason']], [false, 'store_failed']);
  assert.deepEqual(h.rowUpdates, []);
  assert.equal(h.blobs.size, 0);
});

test('the row update fails after the copy was stored: the copy is deleted, so no stray copy stays', async () => {
  const body = await scanPdf(2);
  const h = harness(allLeft(2), {
    setUprightCopy: async () => {
      throw new Error('database is down');
    },
  });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(h.deleted, [UPRIGHT_KEY]);
  assert.equal(h.blobs.size, 0);
  assert.deepEqual([h.audits[1]!.detail!['result'], h.audits[1]!.detail!['reason']], [false, 'store_failed']);
});

test('the row was already turned by another run: its copy is kept and no turn step is written', async () => {
  const body = await scanPdf(2);
  const h = harness(allLeft(2), { setUprightCopy: async () => false });
  const bytes = await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps);
  assert.equal(bytes, body);
  assert.deepEqual(h.deleted, []);
  assert.deepEqual(actions(h.audits), ['validate_page_orientation']);
});

test('files that do not go to the stage get no model call and no step', async () => {
  const body = await scanPdf(2);
  const withText = await textPdf();
  const skipped: Array<[string, ClientFileRow, Buffer]> = [
    ['a PDF with a text layer', fileRow(), withText],
    ['an image', fileRow({ content_type: 'image/jpeg' }), body],
    ['a part of another file', fileRow({ parent_file_id: 'file-0' }), body],
    ['a file that was turned once', fileRow({ original_blob_key: RECEIVED_KEY, blob_key: UPRIGHT_KEY }), body],
    ['a file that was cut on an earlier run', fileRow({ analysis_status: 'split' }), body],
  ];
  for (const [name, file, bytes] of skipped) {
    const h = harness(allLeft(2));
    assert.equal(await uprightOrKeepAsReceivedWith(ctx, file, bytes, h.deps), bytes, name);
    assert.equal(h.calls.length, 0, name);
    assert.deepEqual(h.audits, [], name);
    assert.equal(h.stamps(), 0, name);
  }
});

test('a PDF code cannot open gets no model call', async () => {
  const body = Buffer.from('%PDF-1.7 damaged');
  const h = harness(allLeft(2));
  assert.equal(await uprightOrKeepAsReceivedWith(ctx, fileRow(), body, h.deps), body);
  assert.equal(h.calls.length, 0);
  assert.deepEqual(h.audits, []);
});

test('with no accountant the usage is still handed to the caller, which decides', async () => {
  const h = harness({ turned_pages: [] });
  await uprightOrKeepAsReceivedWith({ ...ctx, userId: null }, fileRow(), await scanPdf(1), h.deps);
  assert.deepEqual(h.usage, ['test-model']);
  assert.equal((h.calls[0]!.log as { userId: string | null }).userId, null);
});

test('the upright copy is stored next to the received file', () => {
  assert.equal(uprightBlobKey(RECEIVED_KEY), UPRIGHT_KEY);
});
