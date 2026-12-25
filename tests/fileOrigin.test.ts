import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { ClientFile } from '../web/src/api.js';
import { fileOriginSelector, fileOriginTargets } from '../web/src/components/fileOrigin.js';

// Where the "show in conversation" button of the documents tab lands
// (openspec `file-origin-jump`): the ordered places the timeline tries.

function file(id: string, over: Partial<ClientFile> = {}): ClientFile {
  return {
    id,
    client_id: 'client',
    message_id: 'msg-in',
    client_document_id: null,
    filename: `${id}.pdf`,
    label: null,
    content_type: 'application/pdf',
    size_bytes: '1000',
    analysis_status: 'done',
    analysis: null,
    analyzed_at: null,
    created_at: '2026-12-01T10:00:00Z',
    ...over,
  };
}

test('a file the client sent: its own chip, then the bubble of its message', () => {
  const sent = file('sent');
  assert.deepEqual(fileOriginTargets(sent, [sent]), [
    { kind: 'chip', fileId: 'sent' },
    { kind: 'message', messageId: 'msg-in' },
  ]);
});

test('a file downloaded from a website: its chip on the delivery message, then that bubble', () => {
  const fetched = file('fetched', { message_id: 'msg-delivery', analysis_status: 'not_needed' });
  assert.deepEqual(fileOriginTargets(fetched, [file('sent'), fetched]), [
    { kind: 'chip', fileId: 'fetched' },
    { kind: 'message', messageId: 'msg-delivery' },
  ]);
});

test('a split child: its own chip, then the chip of its parent, then the bubble', () => {
  const parent = file('scan', { analysis_status: 'split' });
  const child = file('scan-p3-5', { parent_file_id: 'scan', page_from: 3, page_to: 5 });
  assert.deepEqual(fileOriginTargets(child, [parent, child]), [
    { kind: 'chip', fileId: 'scan-p3-5' },
    { kind: 'chip', fileId: 'scan' },
    { kind: 'message', messageId: 'msg-in' },
  ]);
});

test('a split child whose parent is not in the list: no parent chip', () => {
  const child = file('scan-p3-5', { parent_file_id: 'scan', page_from: 3, page_to: 5 });
  assert.deepEqual(fileOriginTargets(child, [child]), [
    { kind: 'chip', fileId: 'scan-p3-5' },
    { kind: 'message', messageId: 'msg-in' },
  ]);
});

test('the original of a split file: its own chip, then the bubble', () => {
  const parent = file('scan', { analysis_status: 'split' });
  const child = file('scan-p1-2', { parent_file_id: 'scan', page_from: 1, page_to: 2 });
  assert.deepEqual(fileOriginTargets(parent, [parent, child]), [
    { kind: 'chip', fileId: 'scan' },
    { kind: 'message', messageId: 'msg-in' },
  ]);
});

test('a file with no message: only its own chip, no bubble', () => {
  const orphan = file('orphan', { message_id: null });
  assert.deepEqual(fileOriginTargets(orphan, [orphan]), [{ kind: 'chip', fileId: 'orphan' }]);
});

test('a child with no message of its own takes the message of its parent', () => {
  const parent = file('scan', { analysis_status: 'split' });
  const child = file('scan-p3-5', { parent_file_id: 'scan', message_id: null });
  assert.deepEqual(fileOriginTargets(child, [parent, child]).at(-1), { kind: 'message', messageId: 'msg-in' });
});

test('selectors: a chip by its file id, a bubble by its message id', () => {
  assert.equal(fileOriginSelector({ kind: 'chip', fileId: 'abc-1' }), '[data-file-id="abc-1"]');
  assert.equal(fileOriginSelector({ kind: 'message', messageId: 'abc-2' }), '#message-abc-2');
});

// The pages of a child file on its labels (openspec `altshuler-file-split-by-fund`).
test('childPagesShort: a child with a page list reads as runs, a run as before', async () => {
  const { childPagesShort, childPagesOf, pageRuns } = await import('../web/src/components/childPages.js');
  const t = {
    splitPagesShort: (from: number, to: number) => `pages ${from}-${to}`,
    splitPagesList: (runs: string) => `pages ${runs}`,
    splitChildPages: (from: number, to: number, parent: string) => `pages ${from}-${to} of ${parent}`,
    splitChildPagesList: (runs: string, parent: string) => `pages ${runs} of ${parent}`,
  };
  assert.equal(pageRuns([1, 2, 5]), '1–2, 5');
  assert.equal(childPagesShort(t, { page_from: 1, page_to: 5, page_list: [1, 2, 5] }), 'pages 1–2, 5');
  assert.equal(childPagesShort(t, { page_from: 3, page_to: 4, page_list: null }), 'pages 3-4');
  assert.equal(childPagesOf(t, { page_from: 1, page_to: 5, page_list: [1, 2, 5] }, 'report.pdf'), 'pages 1–2, 5 of report.pdf');
});
