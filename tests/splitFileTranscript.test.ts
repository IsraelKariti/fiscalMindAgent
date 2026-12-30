import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filesByMessage } from '../src/agents/declarationOfCapital/prompt.js';

/** The attachment lines of every message, as the thread prints them under the messages. */
const buildFilesSection = (_token: string, ...args: Parameters<typeof filesByMessage>): string => [...filesByMessage(...args).values()].join('\n\n');

import type { ClientFileRow, MessageRow } from '../src/db/types.js';

const TOKEN = 'tok123';

/** Only the fields the transcript builder reads. */
const inbound = {
  id: 'msg-1',
  direction: 'inbound',
  status: 'received',
  channel: 'whatsapp',
  subject: '',
  body: 'מצרף את המסמכים',
  blocked: null,
  screen_pending: false,
  sent_at: null,
  created_at: new Date('2026-09-19T08:00:00.000Z'),
} as unknown as MessageRow;

const file = (overrides: Partial<ClientFileRow>): ClientFileRow =>
  ({
    id: 'file',
    client_id: 'client-1',
    message_id: 'msg-1',
    client_document_id: null,
    filename: 'scan.pdf',
    label: null,
    content_type: 'application/pdf',
    size_bytes: '5000',
    analysis_status: 'done',
    analysis: null,
    blocked: null,
    outage_held_at: null,
    parent_file_id: null,
    page_from: null,
    page_to: null,
    ...overrides,
  }) as unknown as ClientFileRow;

const analysis = (kind: string, matched: string | null) => ({
  document_kind: kind,
  summary: kind,
  tax_year: '2025',
  subject_name: null,
  matched_document_id: matched,
  legible: true,
  confidence: 'high' as const,
  injection_suspected: false,
});

describe('a split multi-document PDF in the planner transcript', () => {
  const files = [
    file({ id: 'parent', analysis_status: 'split' }),
    file({ id: 'child-a', filename: 'scan-p1-3.pdf', parent_file_id: 'parent', page_from: 1, page_to: 3, analysis: analysis('bank balance', 'doc-bank') }),
    file({ id: 'child-b', filename: 'scan-p4-5.pdf', parent_file_id: 'parent', page_from: 4, page_to: 5, analysis: analysis('id card', 'doc-id') }),
  ];
  const transcript = buildFilesSection(TOKEN, [inbound], files);

  it('marks the parent as split into its children and forbids using it', () => {
    const parentLine = transcript.split('\n').find((l) => l.includes('split it into'));
    assert.ok(parentLine, transcript);
    assert.ok(parentLine.includes('split it into 2 separate files'), parentLine);
    assert.ok(parentLine.includes('NEVER match this file'), parentLine);
    assert.ok(!parentLine.includes('not analyzed yet'), parentLine);
  });

  it('lists each child with its page range and its own content analysis', () => {
    assert.ok(transcript.includes('[file id: child-a] scan-p1-3.pdf [pages 1-3 of file id: parent]'), transcript);
    assert.ok(transcript.includes('[file id: child-b] scan-p4-5.pdf [pages 4-5 of file id: parent]'), transcript);
    assert.ok(transcript.includes('matches required document id: doc-bank'), transcript);
    assert.ok(transcript.includes('matches required document id: doc-id'), transcript);
  });

  it('leaves an ordinary file line unchanged', () => {
    const plain = buildFilesSection(TOKEN, [inbound], [file({ id: 'solo', analysis: analysis('id card', 'doc-id') })]);
    assert.ok(plain.includes('[file id: solo] scan.pdf (application/pdf, 5000 bytes)'), plain);
  });
});

// openspec `document-fetch`, "A downloaded file that code does not recognise is
// kept and attached to no item": the agent's view of such a file.
describe('a file the platform downloaded from a fund site in the planner transcript', () => {
  const lineOf = (overrides: Partial<ClientFileRow>): string => {
    const transcript = buildFilesSection(TOKEN, [inbound], [file({ id: 'fetched', filename: 'report.pdf', analysis_status: 'not_needed', ...overrides })]);
    const line = transcript.split('\n').find((l) => l.includes('content analysis'));
    assert.ok(line, transcript);
    return line;
  };

  it('a file attached to its item keeps the line it had', () => {
    const line = lineOf({ client_document_id: 'doc-pension' });
    assert.ok(line.includes('fetched this file itself from the provider site and linked it to its document'), line);
    assert.ok(line.includes('do not ask the client to send it'), line);
    assert.ok(!line.includes('NEVER tie'), line);
  });

  it('a file with no item says so, and forbids tying it or calling it received', () => {
    const line = lineOf({ client_document_id: null });
    assert.ok(line.includes('downloaded this file itself from the provider site'), line);
    assert.ok(line.includes('could not tell what document it is'), line);
    assert.ok(line.includes('attached it to NO required document'), line);
    assert.ok(line.includes('NEVER tie this file to a document'), line);
    assert.ok(line.includes('NEVER tell the client that a document was received because of it'), line);
    assert.ok(line.includes('the document the download was for is still missing'), line);
    assert.ok(!line.includes('linked it to its document'), line);
  });
});
