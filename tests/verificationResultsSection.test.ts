import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrompt,
  buildVerificationResultsSection,
  type VerificationResultPromptInput,
} from '../src/agents/declarationOfCapital/prompt.js';
import { promptResultsAwaitingDelivery } from '../src/agents/declarationOfCapital/verifyBatchRules.js';
import type { ClientDocumentRow, ClientRow, MessageRow } from '../src/db/types.js';

const TOKEN = 'tok123';
const result = (overrides: Partial<VerificationResultPromptInput>): VerificationResultPromptInput => ({
  documentId: 'doc-1',
  documentName: 'אישור יתרות בנק דיסקונט',
  fileId: 'file-1',
  fileName: 'whatsapp-media-1.pdf',
  outcome: 'approved',
  reasons: [],
  ...overrides,
});

describe('FILE CONTENT VERIFICATION RESULTS prompt section (buildVerificationResultsSection)', () => {
  it('is empty when no verdict just landed', () => {
    assert.equal(buildVerificationResultsSection(TOKEN, []), '');
  });

  it('in the follow-up cycle with an empty batch it says nothing was verified and forbids collecting', () => {
    const section = buildVerificationResultsSection(TOKEN, [], true);
    assert.ok(section.startsWith(`--- FILE CONTENT VERIFICATION RESULTS [${TOKEN}] ---`), section);
    assert.match(section, /no file of this turn was verified/);
    assert.match(section, /may not collect/);
    assert.doesNotMatch(section, /\[document id:/);
  });

  it('with results, the follow-up flag changes nothing', () => {
    assert.equal(buildVerificationResultsSection(TOKEN, [result({})], true), buildVerificationResultsSection(TOKEN, [result({})]));
  });

  it('names the document, the checked file and the approved verdict', () => {
    const section = buildVerificationResultsSection(TOKEN, [result({})]);
    assert.ok(section.startsWith(`--- FILE CONTENT VERIFICATION RESULTS [${TOKEN}] ---`), section);
    assert.ok(section.endsWith(`--- END FILE CONTENT VERIFICATION RESULTS [${TOKEN}] ---`), section);
    assert.match(section, /\[document id: doc-1\] אישור יתרות בנק דיסקונט/);
    assert.match(section, /file checked: \[file_id: file-1\] whatsapp-media-1\.pdf/);
    assert.doesNotMatch(section, /just received|in this turn/);
    assert.match(section, /result: APPROVED/);
  });

  it('says that the client has not heard the results and that every line must be reported', () => {
    const intro = buildVerificationResultsSection(TOKEN, [result({})]).split('\n')[1]!;
    assert.match(intro, /finished after your last delivered message/);
    assert.match(intro, /The client has not heard these results yet/);
    assert.match(intro, /Report every line below in your message/);
  });

  it('a rejected file carries its reasons and is said not to count as received', () => {
    const section = buildVerificationResultsSection(TOKEN, [
      result({ outcome: 'reopened', reasons: ['השם במסמך אינו תואם לשם הלקוח', 'התאריך אינו 31.12.2025'] }),
    ]);
    assert.match(section, /result: REJECTED: השם במסמך אינו תואם לשם הלקוח; התאריך אינו 31\.12\.2025/);
    assert.match(section, /does NOT count as received/);
  });

  it('a stalled file is handed to the office', () => {
    assert.match(buildVerificationResultsSection(TOKEN, [result({ outcome: 'stalled' })]), /result: HANDED TO THE OFFICE/);
  });

  it('a skipped or failed verification is "not verified yet", never approved or rejected', () => {
    for (const outcome of ['skipped', 'error'] as const) {
      const section = buildVerificationResultsSection(TOKEN, [result({ outcome })]);
      assert.match(section, /result: NOT VERIFIED YET/);
      assert.doesNotMatch(section, /result: (APPROVED|REJECTED)/);
    }
  });

  it('keeps one line per document and sanitizes names and reasons to one line', () => {
    const section = buildVerificationResultsSection(TOKEN, [
      result({ documentName: 'שורה\nשבורה', outcome: 'reopened', reasons: ['סיבה\nעם שבירה'] }),
      result({ documentId: 'doc-2', fileId: 'file-2' }),
    ]);
    const lines = section.split('\n').filter((l) => l.startsWith('[document id:'));
    assert.equal(lines.length, 2);
  });

  it('sits before the message thread in the built prompt, and is absent without results', () => {
    const client = {
      id: 'c1',
      name: 'ישראל ישראלי',
      email_address: 'wa-972500000002@wa.invalid',
      phone: null,
      wa_phone: '+972500000002',
      agent_fields: {},
      created_at: new Date('2026-09-01T00:00:00Z'),
    } as unknown as ClientRow;
    const now = new Date('2026-09-19T10:00:00Z');
    const withResults = buildPrompt(client, null, [], [], [], now, undefined, [], 2025, undefined, [result({})]).contents;
    assert.ok(withResults.indexOf('--- FILE CONTENT VERIFICATION RESULTS [') > -1);
    assert.ok(withResults.indexOf('--- FILE CONTENT VERIFICATION RESULTS [') < withResults.indexOf('MESSAGE THREAD - NEW MESSAGES'));
    const without = buildPrompt(client, null, [], [], [], now, undefined, [], 2025).contents;
    assert.equal(without.includes('VERIFICATION RESULTS'), false);
  });
});

// openspec `verification-reply`, "A file check result stays in the input until a message is delivered".
describe('the results a planner run lists (promptResultsAwaitingDelivery → buildPrompt)', () => {
  const client = {
    id: 'c1',
    name: 'ישראל ישראלי',
    email_address: 'wa-972500000002@wa.invalid',
    phone: null,
    wa_phone: '+972500000002',
    agent_fields: {},
    created_at: new Date('2026-09-01T00:00:00Z'),
  } as unknown as ClientRow;
  const now = new Date('2026-09-19T10:00:00Z');
  const message = (id: string, direction: 'inbound' | 'outbound', at: string | null): MessageRow =>
    ({
      id,
      direction,
      status: direction === 'inbound' ? 'received' : at ? 'sent' : 'draft',
      channel: 'whatsapp',
      subject: '',
      body: id,
      review_status: null,
      blocked: null,
      screen_pending: false,
      sent_at: at ? new Date(at) : null,
      created_at: new Date(at ?? '2026-09-18T21:00:00Z'),
    }) as unknown as MessageRow;
  const document = (id: string, name: string, verification: Record<string, unknown> | null): ClientDocumentRow =>
    ({ id, name, description: null, status: verification?.['passed'] === true ? 'approved' : 'pending', type_key: null, resolution_evidence: null, verification }) as unknown as ClientDocumentRow;
  const rejected = (verifiedAt: string) => ({ passed: false, reasons: ['המסמך הוא לשנת 2024'], file_id: 'f1', verified_at: verifiedAt, attempts: 1 });
  const files = [{ id: 'f1', label: null, filename: 'balance.pdf' }];
  // The agent's last delivered message is from 18.9 at 09:00; the client wrote twice after it.
  const history = [message('out1', 'outbound', '2026-09-18T09:00:00Z'), message('in1', 'inbound', '2026-09-18T20:00:00Z'), message('in2', 'inbound', '2026-09-19T07:00:00Z')];
  const contentsOf = (documents: ClientDocumentRow[], hint: Parameters<typeof promptResultsAwaitingDelivery>[3] = []) =>
    buildPrompt(client, null, history, documents, [], now, undefined, [], 2025, undefined, promptResultsAwaitingDelivery(documents, files, history, hint)).contents;
  const sectionOf = (contents: string): string | null => contents.match(/--- FILE CONTENT VERIFICATION RESULTS \[[0-9a-f]{8}\] ---\n([\s\S]*?)\n--- END FILE CONTENT VERIFICATION RESULTS /)?.[1] ?? null;

  it('a file rejected after the last delivered message is listed in a run that has no hint', () => {
    const section = sectionOf(contentsOf([document('doc-1', 'אישור יתרות בנק', rejected('2026-09-18T20:01:00Z'))]));
    assert.ok(section, 'the section is in the input');
    assert.match(section!, /\[document id: doc-1\] אישור יתרות בנק \| file checked: \[file_id: f1\] balance\.pdf \| result: REJECTED: המסמך הוא לשנת 2024/);
  });

  it('a file rejected before the last delivered message is not listed', () => {
    assert.equal(sectionOf(contentsOf([document('doc-1', 'אישור יתרות בנק', rejected('2026-09-18T08:00:00Z'))])), null);
  });

  it('a reply that was not delivered does not remove the result', () => {
    const withDraft = [...history, message('draft1', 'outbound', null)];
    const results = promptResultsAwaitingDelivery([document('doc-1', 'אישור יתרות בנק', rejected('2026-09-18T20:01:00Z'))], files, withDraft);
    assert.deepEqual(results.map((r) => [r.documentId, r.outcome]), [['doc-1', 'reopened']]);
  });

  it('results of two runs wait together, the older one first', () => {
    const approved = { passed: true, reasons: [], file_id: 'f2', verified_at: '2026-09-19T07:01:00Z', attempts: 1 };
    const section = sectionOf(contentsOf([document('doc-2', 'דוח פנסיה', approved), document('doc-1', 'אישור יתרות בנק', rejected('2026-09-18T20:01:00Z'))]))!;
    const lines = section.split('\n').filter((l) => l.startsWith('[document id:'));
    assert.deepEqual(lines.map((l) => l.slice(0, 20)), ['[document id: doc-1]', '[document id: doc-2]']);
    assert.match(lines[1]!, /result: APPROVED/);
  });

  it('a file whose verification could not run is listed only through the hint of the run that follows it', () => {
    const documents = [document('doc-3', 'אישור מס', null)];
    assert.equal(sectionOf(contentsOf(documents)), null);
    assert.match(sectionOf(contentsOf(documents, [{ documentId: 'doc-3', fileId: 'f1', outcome: 'error' }]))!, /result: NOT VERIFIED YET/);
  });
});
