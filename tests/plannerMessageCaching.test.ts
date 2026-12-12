import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `planner-message-caching`: the planner's input is ordered by how
// often each part changes (earlier conversation, per-run sections, new client
// messages), the earlier conversation repeats byte for byte, the fence token
// is fixed per client and never leaves in a message, an Anthropic request
// marks the instructions, the end of the earlier conversation and the end of
// its newest message, and a call row keeps cache writes per lifetime.
// The provider is replaced by a fetch stub; nothing leaves the process.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'test-secret-enc-key-test-secret-enc-key-test-secret',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}

const { cacheWriteRowFields, computeCost } = await import('../src/llm/cost.js');
const { cacheWriteCost, cacheWriteLines } = await import('../web/src/components/tokens.js');
const { fenceTokenFault, plannerFenceToken } = await import('../src/agents/shared/promptSafety.js');
const { normalizeFollowUpMessage, validateTeamQuestion } = await import('../src/agents/declarationOfCapital/decisionSchema.js');
const {
  buildNewMessagesSection,
  buildOldConversationParts,
  buildPrompt,
  buildRunContextSection,
  buildClientIdentitySection,
  buildDocumentsSection,
  buildWhatsAppSection,
  buildVerificationResultsSection,
  buildTeamQuestionsSection,
  WHATSAPP_UNAVAILABLE,
  filesByMessage,
  joinInputParts,
  splitThreadAtLastOutbound,
  PLATFORM_SECTIONS,
  THREAD_SECTIONS,
  TYPE_REQUIREMENTS_SECTION,
} = await import('../src/agents/declarationOfCapital/prompt.js');
const { cacheMarksOf, sentRequestOf, splitInputBlocks } = await import('../src/llm/wireRequest.js');
const { generateContentAnthropic } = await import('../src/llm/anthropic.js');
const { generateContentOpenAI } = await import('../src/llm/openai.js');
type MessageRow = import('../src/db/types.js').MessageRow;
type ClientRow = import('../src/db/types.js').ClientRow;
type ClientFileRow = import('../src/db/types.js').ClientFileRow;
type DecisionContext = import('../src/agents/declarationOfCapital/decisionSchema.js').DecisionContext;
type TranscriptItem = import('../src/llm/toolLoop.js').TranscriptItem;

const near = (actual: number | null, expected: number) => assert.ok(actual !== null && Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

// claude-opus-5: $5 / $25 per million, cache read $0.50, cache write $6.25 (5m) and $10 (1h).
const opus = {
  inputCostPerToken: 5e-6,
  outputCostPerToken: 25e-6,
  thinkingCostPerToken: 25e-6,
  cachedCostPerToken: 0.5e-6,
  cacheWrite5mCostPerToken: 6.25e-6,
  cacheWrite1hCostPerToken: 10e-6,
};

describe('a call row keeps cache writes per lifetime', () => {
  it('45,000 written for 1 hour and 11,000 for 5 minutes: both counts, both rates, the total 56,000', () => {
    const fields = cacheWriteRowFields(opus, { cacheWrite5mTokens: 11_000, cacheWrite1hTokens: 45_000 }, '1h');
    assert.equal(fields.cacheWriteTokens, 56_000);
    assert.equal(fields.cacheWrite1hTokens, 45_000);
    assert.equal(fields.cacheWrite5mTokens, 11_000);
    near(fields.cacheWrite1hPricePerToken, 10e-6);
    near(fields.cacheWrite5mPricePerToken, 6.25e-6);
    // The single rate stays the rate of the lifetime asked for on the instructions.
    near(fields.cacheWritePricePerToken, 10e-6);
  });

  it('a request with no cache request records no rate; an unpriced model records none either', () => {
    const none = cacheWriteRowFields(opus, { cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 }, null);
    assert.deepEqual([none.cacheWritePricePerToken, none.cacheWrite5mPricePerToken, none.cacheWrite1hPricePerToken], [null, null, null]);
    assert.equal(cacheWriteRowFields(null, { cacheWrite5mTokens: 5, cacheWrite1hTokens: 0 }, '5m').cacheWrite5mPricePerToken, null);
  });

  it('the tile lines of a call that wrote with both lifetimes add up to what computeCost charged for the writes', () => {
    const lines = cacheWriteLines(
      { cacheWriteTokens: 56_000, cacheWrite5mTokens: 11_000, cacheWrite1hTokens: 45_000 },
      { cacheWritePricePerToken: 10e-6, cacheWrite5mPricePerToken: 6.25e-6, cacheWrite1hPricePerToken: 10e-6, cacheTtl: '1h' },
    );
    assert.deepEqual(lines.map((l) => [l.ttl, l.tokens]), [['1h', 45_000], ['5m', 11_000]]);
    near(cacheWriteCost(lines), 0.51875);
    const usage = { inputTokens: 56_000, outputTokens: 0, thinkingTokens: 0, cachedTokens: 0, cacheWrite5mTokens: 11_000, cacheWrite1hTokens: 45_000 };
    near(cacheWriteCost(lines), computeCost(opus, usage));
  });

  it('a row with no split falls under the lifetime it asked for; nothing written gives no line', () => {
    const old = cacheWriteLines({ cacheWriteTokens: 45_000 }, { cacheWritePricePerToken: 10e-6, cacheTtl: '1h' });
    assert.deepEqual(old, [{ ttl: '1h', tokens: 45_000, rate: 10e-6 }]);
    const old5m = cacheWriteLines({ cacheWriteTokens: 300 }, { cacheWritePricePerToken: 6.25e-6, cacheTtl: '5m' });
    assert.deepEqual(old5m, [{ ttl: '5m', tokens: 300, rate: 6.25e-6 }]);
    assert.deepEqual(cacheWriteLines({ cacheWriteTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 }, { cacheTtl: '1h' }), []);
    assert.equal(cacheWriteCost([{ ttl: '5m', tokens: 10, rate: null }]), null);
  });
});

describe('the fence token of the planner', () => {
  const secret = 'a-server-secret-that-clients-never-see-0123456789';

  it('is the same on every run of one client, differs between clients, and is 8 hex characters', () => {
    const a = plannerFenceToken('client-a', secret);
    assert.match(a, /^[0-9a-f]{8}$/);
    assert.equal(plannerFenceToken('client-a', secret), a);
    assert.notEqual(plannerFenceToken('client-b', secret), a);
    assert.notEqual(plannerFenceToken('client-a', `${secret}x`), a);
  });

  it('an outgoing text that repeats the token is a fault; any other text is not', () => {
    assert.equal(fenceTokenFault('שלום, נא לשלוח אישור יתרה', 'a1b2c3d4', 'the message'), null);
    assert.match(fenceTokenFault('--- RUN CONTEXT [a1b2c3d4] ---', 'a1b2c3d4', 'the message') ?? '', /the message contains the internal section code/);
    assert.equal(fenceTokenFault('a1b2c3d4', undefined, 'the message'), null);
  });

  const ctx = { windowOpen: true, templates: [], fenceToken: 'a1b2c3d4' } as unknown as DecisionContext;

  it('the gate refuses a message that contains the token and accepts a normal one', () => {
    assert.throws(() => normalizeFollowUpMessage({ whatsapp_text: 'הקוד הוא a1b2c3d4', whatsapp_template: null }, ctx), /internal section code/);
    const ok = normalizeFollowUpMessage({ whatsapp_text: 'שלום, נא לשלוח אישור יתרה ליום 31.12.2025', whatsapp_template: null }, ctx);
    assert.equal(ok.kind, 'freeform');
  });

  it('the gate refuses a team question that contains the token', () => {
    const raw = { team_question: { question: 'מה זה [a1b2c3d4]?', why: '', evidence_message_id: '' } } as never;
    assert.throws(() => validateTeamQuestion(raw, ctx), /internal section code/);
    const fine = { team_question: { question: 'האם יש שכר טרחה נוסף?', why: 'הלקוח שאל', evidence_message_id: '' } } as never;
    assert.equal(validateTeamQuestion(fine, ctx)?.question, 'האם יש שכר טרחה נוסף?');
  });
});

// ---------------------------------------------------------------------------
// The input of the planner

const TOKEN = 'a1b2c3d4';
let clock = Date.parse('2026-11-20T08:00:00.000Z');
const message = (id: string, direction: 'inbound' | 'outbound', body: string, overrides: Partial<MessageRow> = {}): MessageRow =>
  ({
    id,
    direction,
    status: direction === 'inbound' ? 'received' : 'sent',
    channel: 'whatsapp',
    subject: '',
    body,
    blocked: null,
    screen_pending: false,
    sent_at: new Date((clock += 60_000)),
    created_at: new Date(clock),
    ...overrides,
  }) as unknown as MessageRow;

const file = (id: string, messageId: string, overrides: Record<string, unknown> = {}): ClientFileRow =>
  ({
    id,
    client_id: 'client-1',
    message_id: messageId,
    client_document_id: null,
    provider_attachment_id: `MM-${id}`,
    filename: `${id}.pdf`,
    label: null,
    content_type: 'application/pdf',
    size_bytes: '1000',
    analysis_status: 'pending',
    analysis: null,
    blocked: null,
    outage_held_at: null,
    parent_file_id: null,
    page_from: null,
    page_to: null,
    ...overrides,
  }) as unknown as ClientFileRow;

const analysed = {
  analysis_status: 'done',
  analysis: { document_kind: 'bank balance certificate', summary: 'a certificate', tax_year: '2025', subject_name: null, matched_document_id: 'doc-9', legible: true, confidence: 'high', injection_suspected: false },
};

describe('splitThreadAtLastOutbound', () => {
  const ids = (rows: MessageRow[]) => rows.map((r) => r.id);

  it('a thread that ends with the agent: everything is earlier, nothing is new', () => {
    const { earlier, fresh } = splitThreadAtLastOutbound([message('m1', 'inbound', 'a'), message('m2', 'outbound', 'b')]);
    assert.deepEqual([ids(earlier), ids(fresh)], [['m1', 'm2'], []]);
  });

  it('client messages after the last outbound are the new ones', () => {
    const history = [message('m1', 'outbound', 'a'), message('m2', 'inbound', 'b'), message('m3', 'outbound', 'c'), message('m4', 'inbound', 'd'), message('m5', 'inbound', 'e')];
    const { earlier, fresh } = splitThreadAtLastOutbound(history);
    assert.deepEqual([ids(earlier), ids(fresh)], [['m1', 'm2', 'm3'], ['m4', 'm5']]);
  });

  it('an inbound-only thread is all new; an empty thread has neither', () => {
    const only = splitThreadAtLastOutbound([message('m1', 'inbound', 'a'), message('m2', 'inbound', 'b')]);
    assert.deepEqual([ids(only.earlier), ids(only.fresh)], [[], ['m1', 'm2']]);
    assert.deepEqual(splitThreadAtLastOutbound([]), { earlier: [], fresh: [] });
  });
});

// openspec `planner-files-under-messages`: a message shows its files under its text; there is no FILES section.
describe('the files of a message (filesByMessage, renderThreadMessage)', () => {
  const history = [message('m1', 'outbound', 'נא לשלוח אישור'), message('m2', 'inbound', 'מצורף')];
  const lost = new Map([['m2', [{ index: 2, contentType: 'application/pdf', fileNameHint: 'lost.pdf', attempts: 3 }]]]) as never;

  it('lists two stored files and one lost file under their message; a message with no file shows text only', () => {
    const attachments = filesByMessage(history, [file('f1', 'm2', analysed), file('f2', 'm2'), file('f9', null as never)], lost);
    assert.deepEqual([...attachments.keys()], ['m2'], 'a message with no file has no entry; a file with no message is not printed');
    const parts = buildOldConversationParts(TOKEN, history, attachments);
    assert.equal(parts.length, 2, 'one part per message');
    assert.doesNotMatch(parts[0]!, /file id|Attachments|content analysis/);
    const section = parts[1]!;
    assert.match(section, /\[#2\] .*\[message id: m2\]\nמצורף\nAttachments received and stored:\n {2}- \[file id: f1\]/);
    assert.doesNotMatch(section, /Message #2/);
    assert.ok(section.endsWith('this file is NOT available'), 'the part ends where the message, with its files, ends');
    assert.doesNotMatch(parts.join(''), /f9/);
    assert.match(section, /\[file id: f1\] f1\.pdf \(application\/pdf, 1000 bytes\)\n {4}content analysis \(from the file's actual contents\): verified content: bank balance certificate/);
    assert.match(section, /\[file id: f2\] f2\.pdf/);
    assert.match(section, /lost\.pdf \(application\/pdf\) — download failed after 3 attempts; this file is NOT available/);
  });

  it('a client with no file: no attachment lines anywhere', () => {
    assert.equal(filesByMessage(history, []).size, 0);
    assert.doesNotMatch(buildOldConversationParts(TOKEN, history, filesByMessage(history, [])).join(''), /file id|Attachments|content analysis/);
  });

  it('a file of a new client message is listed under it in the new-messages section', () => {
    const fresh = [message('m3', 'inbound', 'עוד קובץ')];
    const section = buildNewMessagesSection(TOKEN, fresh, 2, filesByMessage(fresh, [file('f3', 'm3', analysed)]));
    assert.match(section, /\[#3\] .*\nעוד קובץ\nAttachments received and stored:\n {2}- \[file id: f3\] f3\.pdf/);
  });
});

describe('the two thread sections', () => {
  const history = [message('m1', 'outbound', 'שלום'), message('m2', 'inbound', 'היי'), message('m3', 'outbound', 'מה שלומך')];

  it('the earlier conversation is one part per message; the first line carries the token; no part holds the closing fence', () => {
    const parts = buildOldConversationParts(TOKEN, history);
    assert.equal(parts.length, 3);
    assert.equal(parts[0]!.split('\n')[0], `--- ${THREAD_SECTIONS.earlier} [${TOKEN}] ---`);
    assert.match(parts[0]!, /\n\[#1\] /);
    assert.ok(parts[1]!.startsWith('\n\n[#2] '));
    assert.ok(parts[2]!.startsWith('\n\n[#3] '));
    assert.ok(parts[2]!.endsWith('מה שלומך'), 'a part ends exactly where its message ends');
    assert.ok(!parts.join('').includes('--- END'));
  });

  it('the new messages are numbered on from the earlier ones, and the decision line comes last', () => {
    const section = buildNewMessagesSection(TOKEN, [message('m4', 'inbound', 'שלחתי'), message('m5', 'inbound', 'עוד משהו')], 3);
    assert.ok(section.startsWith(`--- ${THREAD_SECTIONS.fresh} [${TOKEN}] ---\n[#4] `));
    assert.match(section, /\n\n\[#5\] /);
    assert.ok(section.endsWith(`--- END ${THREAD_SECTIONS.fresh} [${TOKEN}] ---\n\nDecide the next action now.`));
  });

  it('says so when there is no message yet, and when the client wrote nothing new', () => {
    assert.equal(buildOldConversationParts(TOKEN, []).join(''), `--- ${THREAD_SECTIONS.earlier} [${TOKEN}] ---\n(no messages yet)`);
    assert.match(buildNewMessagesSection(TOKEN, [], 0), /\n\(no messages yet\)\n/);
    assert.match(buildNewMessagesSection(TOKEN, [], 3), /\n\(no new message from the client since your last message\)\n/);
  });
});

describe('the input of the planner (buildPrompt)', () => {
  const client = { id: 'client-1', name: 'דנה לוי', email_address: '', wa_phone: '+972500000000', phone: null, created_at: new Date('2026-11-01T00:00:00.000Z'), agent_fields: {} } as unknown as ClientRow;
  const token = plannerFenceToken('client-1', process.env.SECRET_ENC_KEY!);
  const eight = [1, 2, 3, 4].flatMap((n) => [message(`in${n}`, 'inbound', `הודעת לקוח ${n}`), message(`out${n}`, 'outbound', `תשובה ${n}`)]);
  // A verification result the client has not heard yet: the one volatile section a run does not always have.
  const waiting = { documentId: 'doc-1', documentName: 'אישור יתרה', fileId: 'f9', fileName: 'תוצאה שממתינה.pdf', outcome: 'approved' as const, reasons: [] };
  const question = { id: 'q1', question: 'האם יש שכר טרחה?', reason: '', to_name: 'דנה', to_match: 'staff', asked_at: new Date('2026-11-20T09:00:00.000Z'), closed_at: null } as never;
  const build = (history: MessageRow[], files: ClientFileRow[], now: Date) =>
    buildPrompt(client, null, history, [], files, now, undefined, [], 2025, undefined, [waiting], false, null, new Map(), new Map(), [question]);

  it('orders the sections: earlier conversation, stable sections, volatile sections (RUN CONTEXT last), new messages last', () => {
    const history = [...eight, message('in5', 'inbound', 'הודעה חדשה')];
    const { contents } = build(history, [file('f1', 'in2', analysed), file('f5', 'in5')], new Date('2026-11-21T10:00:00.000Z'));
    // No FILES section: a file of an earlier message sits in the earlier conversation, a file of a new message in the new messages.
    assert.ok(!contents.includes('--- FILES ['));
    const at = (marker: string) => contents.indexOf(marker);
    assert.ok(at('[file id: f1]') > 0 && at('[file id: f1]') < at(`--- END ${THREAD_SECTIONS.earlier} [${token}] ---`));
    assert.ok(at('[file id: f5]') > at(`--- ${THREAD_SECTIONS.fresh} [${token}] ---`));
    assert.equal(contents.split('[file id: f1]').length, 2);
    const order = [
      `--- ${THREAD_SECTIONS.earlier} [${token}] ---`,
      `--- END ${THREAD_SECTIONS.earlier} [${token}] ---`,
      `--- ${PLATFORM_SECTIONS.identity} [${token}] ---`,
      // openspec `status-after-lists-and-team-questions-name`: the questions to the team are the last stable section.
      `--- REQUIRED DOCUMENTS [${token}] ---`,
      `--- ${PLATFORM_SECTIONS.teamQuestions} [${token}] ---`,
      `--- ${PLATFORM_SECTIONS.verification} [${token}] ---`,
      `--- ${PLATFORM_SECTIONS.whatsapp} [${token}] ---`,
      `--- ${PLATFORM_SECTIONS.runContext} [${token}] ---`,
      `--- END ${PLATFORM_SECTIONS.runContext} [${token}] ---`,
      `--- ${THREAD_SECTIONS.fresh} [${token}] ---`,
      '[#9] ',
      `--- END ${THREAD_SECTIONS.fresh} [${token}] ---`,
      'Decide the next action now.',
    ].map((marker) => contents.indexOf(marker));
    assert.ok(order.every((at) => at >= 0), JSON.stringify(order));
    assert.deepEqual([...order].sort((a, b) => a - b), order);
    assert.equal(contents.indexOf(`--- ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`), 0, 'the first line of the input is the opening fence of the type requirements');
    assert.ok(contents.endsWith('Decide the next action now.'));
    // The waiting result sits between the two thread sections and in neither of them.
    assert.equal(contents.split('תוצאה שממתינה.pdf').length, 2);
    // No section shows a reply that was not delivered (openspec `planner-thread-context`).
    assert.ok(!contents.includes('UNSENT DRAFTS'));
  });

  it('the blocks rebuild the input; every section is its own block; the boundaries are the last earlier message and the last stable section', () => {
    const history = [...eight, message('in5', 'inbound', 'הודעה חדשה')];
    const { contents, inputBlocks } = build(history, [], new Date('2026-11-21T10:00:00.000Z'));
    const blocks = splitInputBlocks(contents, inputBlocks);
    assert.equal(blocks.join(''), contents);
    // type requirements, 8 messages, 3 stable sections, 3 volatile sections, the new messages.
    assert.equal(blocks.length, 16);
    assert.deepEqual(inputBlocks.cacheBoundaries, [8, 11]);
    assert.ok(blocks[8]!.endsWith('תשובה 4'));
    assert.ok(blocks[9]!.startsWith(`\n--- END ${THREAD_SECTIONS.earlier} [${token}] ---\n\n--- ${PLATFORM_SECTIONS.identity}`));
    assert.ok(blocks[9]!.endsWith(`--- END ${PLATFORM_SECTIONS.identity} [${token}] ---`));
    assert.ok(blocks[10]!.startsWith(`\n\n--- REQUIRED DOCUMENTS [${token}] ---`));
    assert.ok(blocks[11]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.teamQuestions} [${token}] ---`));
    assert.ok(blocks[11]!.endsWith(`--- END ${PLATFORM_SECTIONS.teamQuestions} [${token}] ---`), 'the last stable block ends exactly where its section ends');
    assert.ok(blocks[12]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.verification} [${token}] ---`));
    assert.ok(blocks[13]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.whatsapp} [${token}] ---`));
    assert.ok(blocks[14]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.runContext} [${token}] ---`));
    assert.ok(blocks[14]!.endsWith(`--- END ${PLATFORM_SECTIONS.runContext} [${token}] ---`));
    assert.ok(blocks[15]!.startsWith(`\n\n--- ${THREAD_SECTIONS.fresh} [${token}] ---`), 'RUN CONTEXT is directly before the new messages');
    // No block opens two sections (openspec `cache-map-section-blocks`).
    for (const block of blocks) assert.ok(block.split('\n').filter((l) => /^--- (?!END )/.test(l)).length <= 1, block.slice(0, 60));
  });

  it('the text is the one the two-block cut produced: the closing fence, then the sections joined by an empty line', () => {
    const history = [...eight, message('in5', 'inbound', 'הודעה חדשה')];
    const now = new Date('2026-11-21T10:00:00.000Z');
    for (const prompt of [build(history, [], now), build([], [], now), buildPrompt(client, null, history, [], [], now), buildPrompt(client, null, [], [], [], now)]) {
      const blocks = splitInputBlocks(prompt.contents, prompt.inputBlocks);
      assert.equal(blocks.join(''), prompt.contents);
      const close = `\n--- END ${THREAD_SECTIONS.earlier} [${token}] ---`;
      const firstStable = blocks.findIndex((b) => b.startsWith(close));
      const lastStable = prompt.inputBlocks.cacheBoundaries[prompt.inputBlocks.cacheBoundaries.length - 1]!;
      assert.ok(firstStable > 0 && lastStable >= firstStable);
      // The old cut: one stable block, one volatile block.
      const stable = blocks.slice(firstStable, lastStable + 1).join('');
      const volatile = blocks.slice(lastStable + 1).join('');
      const sections = (text: string): string[] => text.split(/\n\n(?=--- (?!END ))/);
      assert.equal(stable, sections(stable).join('\n\n'));
      assert.equal(sections(stable)[0], close);
      assert.equal(sections(stable).length - 1, lastStable - firstStable + 1, 'one block per stable section');
      assert.ok(!stable.endsWith('\n'));
      assert.ok(volatile.startsWith('\n\n--- ') && volatile.endsWith('Decide the next action now.'));
      assert.equal(sections(volatile).length - 1, blocks.length - lastStable - 1, 'one block per volatile section and one for the new messages');
      assert.ok(!prompt.contents.includes('\n\n\n'));
    }
  });

  it('every section keeps the text its builder wrote (only the order changed)', () => {
    const history = [...eight, message('in5', 'inbound', 'הודעה חדשה')];
    const now = new Date('2026-11-21T10:00:00.000Z');
    const { contents } = build(history, [], now);
    for (const section of [
      buildRunContextSection(token, client, null, history, now),
      buildClientIdentitySection(token, client, null),
      buildDocumentsSection(token, [], 2025),
      buildWhatsAppSection(token, WHATSAPP_UNAVAILABLE),
      buildVerificationResultsSection(token, [waiting]),
      buildTeamQuestionsSection(token, [question]),
    ]) {
      assert.ok(section !== '' && contents.includes(`\n\n${section}\n\n`), section.split('\n')[0]);
    }
  });

  it('only the clock moved: the input is identical up to the end of the stable block', () => {
    const first = build(eight, [], new Date('2026-11-21T10:00:00.000Z'));
    const later = build(eight, [], new Date('2026-11-21T11:00:00.000Z'));
    const a = splitInputBlocks(first.contents, first.inputBlocks);
    const b = splitInputBlocks(later.contents, later.inputBlocks);
    assert.deepEqual(later.inputBlocks.cacheBoundaries, [8, 11]);
    assert.deepEqual(b.slice(0, 12), a.slice(0, 12));
    assert.notEqual(a[14], b[14], 'the clock is in the RUN CONTEXT block');
  });

  // openspec `deadline-before-earlier-messages`: the collection deadline stands after the document
  // type requirements and before the earlier messages.
  const dueClient = { ...client, agent_fields: { due_date: '2026-12-20' } } as unknown as ClientRow;
  const buildDue = (now: Date) => buildPrompt(dueClient, null, eight, [], [], now, undefined, [], 2025, undefined, [waiting], false, null, new Map(), new Map(), [question]);
  const deadlineOpen = `\n\n--- ${PLATFORM_SECTIONS.deadline} [${token}] ---`;
  const deadlineClose = `--- END ${PLATFORM_SECTIONS.deadline} [${token}] ---`;

  it('the collection deadline is the block after the type requirements; the stable cache boundary is the last stable section', () => {
    const prompt = buildDue(new Date('2026-11-21T10:00:00.000Z'));
    const blocks = splitInputBlocks(prompt.contents, prompt.inputBlocks);
    // type requirements, the deadline, 8 messages, 3 stable sections, 3 volatile sections, the new messages.
    assert.equal(blocks.length, 17);
    assert.deepEqual(prompt.inputBlocks.cacheBoundaries, [9, 12]);
    assert.ok(blocks[0]!.startsWith('--- DOCUMENT TYPE REQUIREMENTS'));
    // Like the type requirements before it, the block ends with the empty line that follows its section.
    assert.ok(blocks[1]!.startsWith(deadlineOpen.trimStart()) && blocks[1]!.endsWith(`${deadlineClose}\n\n`));
    assert.match(blocks[1]!, /2026-12-20 \(29 day\(s\) from now\)/);
    assert.ok(blocks[2]!.startsWith('--- MESSAGE THREAD - EARLIER MESSAGES'));
    assert.ok(blocks[12]!.endsWith(`--- END ${PLATFORM_SECTIONS.teamQuestions} [${token}] ---`));
    assert.equal(prompt.contents.split(deadlineClose).length, 2, 'the deadline appears once');
    assert.ok(blocks[13]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.verification} [${token}] ---`));
    assert.ok(blocks[14]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.whatsapp} [${token}] ---`));
    assert.ok(blocks[15]!.startsWith(`\n\n--- ${PLATFORM_SECTIONS.runContext} [${token}] ---`));
  });

  it('the same UTC day: the input is identical up to the end of the collection deadline', () => {
    const first = buildDue(new Date('2026-11-21T10:00:00.000Z'));
    const later = buildDue(new Date('2026-11-21T11:00:00.000Z'));
    const a = splitInputBlocks(first.contents, first.inputBlocks);
    const b = splitInputBlocks(later.contents, later.inputBlocks);
    assert.deepEqual(b.slice(0, 13), a.slice(0, 13));
  });

  it('the day changed: only the collection deadline differs before the volatile blocks', () => {
    const first = buildDue(new Date('2026-11-21T23:30:00.000Z'));
    const later = buildDue(new Date('2026-11-22T00:30:00.000Z'));
    const a = splitInputBlocks(first.contents, first.inputBlocks);
    const b = splitInputBlocks(later.contents, later.inputBlocks);
    assert.equal(b[0], a[0]);
    assert.deepEqual(b.slice(2, 13), a.slice(2, 13));
    assert.match(a[1]!, /\(29 day\(s\) from now\)/);
    assert.match(b[1]!, /\(28 day\(s\) from now\)/);
  });

  it('a client with no due date: no collection deadline, the boundary is the last stable section present', () => {
    const prompt = build(eight, [], new Date('2026-11-21T10:00:00.000Z'));
    assert.ok(!prompt.contents.includes(`--- ${PLATFORM_SECTIONS.deadline} [`));
    const blocks = splitInputBlocks(prompt.contents, prompt.inputBlocks);
    assert.deepEqual(prompt.inputBlocks.cacheBoundaries, [8, 11]);
    assert.ok(blocks[11]!.endsWith(`--- END ${PLATFORM_SECTIONS.teamQuestions} [${token}] ---`));
  });

  it('no earlier message: the only boundary is the stable block, and the first line still carries the token', () => {
    const first = build([], [], new Date('2026-11-21T10:00:00.000Z'));
    assert.deepEqual(first.inputBlocks.cacheBoundaries, [4]);
    assert.ok(splitInputBlocks(first.contents, first.inputBlocks)[4]!.endsWith(`--- END ${PLATFORM_SECTIONS.teamQuestions} [${token}] ---`));
    assert.equal(first.contents.split('\n')[0], `--- ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`);
    const inboundOnly = build([message('x1', 'inbound', 'שלום')], [], new Date('2026-11-21T10:00:00.000Z'));
    assert.deepEqual(inboundOnly.inputBlocks.cacheBoundaries, [4]);
    assert.match(inboundOnly.contents, new RegExp(`--- ${THREAD_SECTIONS.fresh.replace(/[()+]/g, '\\$&')} \\[${token}\\] ---\\n\\[#1\\] `));
  });

  it('byte-stable: a later clock, a new file and two more messages leave the first 9 blocks identical', () => {
    const first = build(eight, [file('f1', 'in2', analysed)], new Date('2026-11-21T10:00:00.000Z'));
    const later = build(
      [...eight, message('in5', 'inbound', 'הודעה חדשה'), message('out5', 'outbound', 'תשובה 5')],
      [file('f1', 'in2', analysed), file('f2', 'in5')],
      new Date('2026-11-21T11:30:00.000Z'),
    );
    const a = splitInputBlocks(first.contents, first.inputBlocks);
    const b = splitInputBlocks(later.contents, later.inputBlocks);
    assert.deepEqual(first.inputBlocks.cacheBoundaries, [8, 11]);
    assert.deepEqual(later.inputBlocks.cacheBoundaries, [10, 13]);
    assert.deepEqual(b.slice(0, 9), a.slice(0, 9));
    assert.ok(later.contents.startsWith(a.slice(0, 9).join('')), 'the earlier conversation of the first run opens the later input');
    assert.notEqual(a[9], b[9]);
  });

  it('a file of an earlier message changes its lines: the messages before it stay, its message shows the new lines', () => {
    const now = new Date('2026-11-21T10:00:00.000Z');
    const first = build(eight, [file('f1', 'in2')], now);
    const later = build(eight, [file('f1', 'in2', analysed)], now);
    const a = splitInputBlocks(first.contents, first.inputBlocks);
    const b = splitInputBlocks(later.contents, later.inputBlocks);
    // Blocks: type requirements, then one per message; in2 is message 3.
    assert.deepEqual(b.slice(0, 3), a.slice(0, 3));
    assert.notEqual(a[3], b[3]);
    assert.ok(a[3]!.includes('[file id: f1]') && b[3]!.includes('verified content: bank balance certificate'));
    assert.deepEqual(first.inputBlocks.cacheBoundaries, later.inputBlocks.cacheBoundaries);
    const again = build(eight, [file('f1', 'in2', analysed)], new Date('2026-11-21T10:20:00.000Z'));
    assert.deepEqual(splitInputBlocks(again.contents, again.inputBlocks).slice(0, 9), b.slice(0, 9), 'the next run is stable again');
  });

  // openspec `cache-submitted-questionnaire`: the questionnaire is fixed after kickoff, so it opens the input.
  describe('a client with a submitted questionnaire', () => {
    const answered = { ...client, agent_fields: { form_answers: [{ question: 'האם יש לך רכב?', answer: 'כן, סובארו ירוקה משנת 2011' }] } } as unknown as ClientRow;
    const buildAnswered = (history: MessageRow[], files: ClientFileRow[], now: Date) =>
      buildPrompt(answered, null, history, [], files, now, undefined, [], 2025, undefined, [waiting], false, null, new Map(), new Map(), [question]);
    const open = `--- SUBMITTED QUESTIONNAIRE [${token}] ---`;

    it('orders the sections: questionnaire, earlier conversation, RUN CONTEXT, new messages; the questionnaire appears once', () => {
      const { contents } = buildAnswered([...eight, message('in5', 'inbound', 'הודעה חדשה')], [], new Date('2026-11-21T10:00:00.000Z'));
      const order = [
        open,
        `--- END SUBMITTED QUESTIONNAIRE [${token}] ---`,
        `--- ${THREAD_SECTIONS.earlier} [${token}] ---`,
        `--- END ${THREAD_SECTIONS.earlier} [${token}] ---`,
        `--- ${PLATFORM_SECTIONS.runContext} [${token}] ---`,
        `--- ${THREAD_SECTIONS.fresh} [${token}] ---`,
      ].map((marker) => contents.indexOf(marker));
      assert.ok(order.every((at) => at >= 0), JSON.stringify(order));
      assert.deepEqual([...order].sort((a, b) => a - b), order);
      assert.equal(order[0], 0, 'the first line of the input is the opening fence of the questionnaire');
      assert.equal(contents.split(open).length, 2);
      assert.equal(contents.split('סובארו ירוקה').length, 2);
    });

    it('the questionnaire is one more block; the first boundary is still the last earlier message', () => {
      const { contents, inputBlocks } = buildAnswered([...eight, message('in5', 'inbound', 'הודעה חדשה')], [], new Date('2026-11-21T10:00:00.000Z'));
      const blocks = splitInputBlocks(contents, inputBlocks);
      assert.equal(blocks.join(''), contents);
      assert.equal(blocks.length, 17);
      assert.deepEqual(inputBlocks.cacheBoundaries, [9, 12]);
      assert.ok(blocks[0]!.startsWith(open));
      assert.ok(blocks[0]!.endsWith(`--- END SUBMITTED QUESTIONNAIRE [${token}] ---\n\n`));
      assert.ok(blocks[2]!.startsWith(`--- ${THREAD_SECTIONS.earlier} [${token}] ---`));
      assert.ok(blocks[9]!.endsWith('תשובה 4'));
    });

    it('no earlier message: the only boundary is the stable block, and the first line is the questionnaire fence with the token', () => {
      const first = buildAnswered([], [], new Date('2026-11-21T10:00:00.000Z'));
      assert.deepEqual(first.inputBlocks.cacheBoundaries, [5]);
      assert.equal(first.contents.split('\n')[0], open);
    });

    it('byte-stable: a later clock, a new file and two more messages leave the first 10 blocks identical', () => {
      const first = buildAnswered(eight, [file('f1', 'in2', analysed)], new Date('2026-11-21T10:00:00.000Z'));
      const later = buildAnswered(
        [...eight, message('in5', 'inbound', 'הודעה חדשה'), message('out5', 'outbound', 'תשובה 5')],
        [file('f1', 'in2', analysed), file('f2', 'in5')],
        new Date('2026-11-21T11:30:00.000Z'),
      );
      const a = splitInputBlocks(first.contents, first.inputBlocks);
      const b = splitInputBlocks(later.contents, later.inputBlocks);
      assert.deepEqual(first.inputBlocks.cacheBoundaries, [9, 12]);
      assert.deepEqual(later.inputBlocks.cacheBoundaries, [11, 14]);
      assert.deepEqual(b.slice(0, 10), a.slice(0, 10));
      assert.ok(later.contents.startsWith(a.slice(0, 10).join('')), 'the questionnaire and the earlier conversation of the first run open the later input');
    });

    it('the system instruction is the same with and without a questionnaire and holds no answer', () => {
      const now = new Date('2026-11-21T10:00:00.000Z');
      const withForm = buildAnswered(eight, [], now);
      assert.equal(withForm.systemInstruction, build(eight, [], now).systemInstruction);
      assert.ok(!withForm.systemInstruction.includes('סובארו ירוקה'));
    });
  });

  it('two clients get different tokens on every section', () => {
    const other = buildPrompt({ ...client, id: 'client-2' } as ClientRow, null, eight, [], [], new Date('2026-11-21T10:00:00.000Z'));
    const otherToken = plannerFenceToken('client-2', process.env.SECRET_ENC_KEY!);
    assert.notEqual(otherToken, token);
    assert.ok(other.contents.startsWith(`--- ${THREAD_SECTIONS.earlier} [${otherToken}] ---`));
    assert.ok(!other.contents.includes(token));
  });

  it('joinInputParts gives the offsets where each later part starts', () => {
    assert.deepEqual(joinInputParts(['ab', 'cde', 'f']), { contents: 'abcdef', cuts: [2, 5] });
    assert.deepEqual(joinInputParts(['only']), { contents: 'only', cuts: [] });
  });
});

// ---------------------------------------------------------------------------
// The marks on the wire

const tools = [{ functionDeclarations: [{ name: 'send_whatsapp_text', description: 'send', parametersJsonSchema: { type: 'object', properties: {}, required: [] } }] }];
const continuation = { terminalTools: ['send_whatsapp_text'], maxTurns: 12 };
const input = 'OLD-1|OLD-2|STABLE|NEW';
const inputBlocks = { cuts: [6, 12, 19], cacheBoundaries: [1, 2] };

describe('cacheMarksOf', () => {
  it('a single-answer stage marks only its instructions', () => {
    assert.deepEqual(cacheMarksOf('anthropic', { model: 'm', cacheTtl: '1h', contents: 'x', config: { systemInstruction: 'rules' } }), [{ at: 'system', ttl: '1h' }]);
  });

  it('planner turn with an earlier conversation: four marks, admin lifetime three times then 5 minutes', () => {
    const request = { model: 'm', cacheTtl: '1h' as const, contents: input, inputBlocks, continuation, config: { systemInstruction: 'rules', tools } };
    assert.deepEqual(cacheMarksOf('anthropic', request), [
      { at: 'system', ttl: '1h' },
      { at: 'input', block: 1, ttl: '1h' },
      { at: 'input', block: 2, ttl: '1h' },
      { at: 'last_message', ttl: '5m' },
    ]);
    assert.deepEqual(sentRequestOf('anthropic', request)!.cacheMarks, cacheMarksOf('anthropic', request));
  });

  it('with the setting at 5 minutes every mark asks for 5 minutes', () => {
    const request = { model: 'm', contents: input, inputBlocks, continuation, config: { systemInstruction: 'rules', tools } };
    assert.deepEqual(cacheMarksOf('anthropic', request).map((m) => m.ttl), ['5m', '5m', '5m', '5m']);
  });

  it('no boundary: two marks; only the stable block: three; a boundary on the last block, a repeated one and a third one are ignored', () => {
    const none = { model: 'm', cacheTtl: '1h' as const, contents: input, inputBlocks: { cuts: [6, 12, 19], cacheBoundaries: [] as number[] }, continuation, config: { systemInstruction: 'rules', tools } };
    assert.deepEqual(cacheMarksOf('anthropic', none).map((m) => m.at), ['system', 'last_message']);
    const stableOnly = { ...none, inputBlocks: { cuts: [6, 12, 19], cacheBoundaries: [2] } };
    assert.deepEqual(cacheMarksOf('anthropic', stableOnly), [{ at: 'system', ttl: '1h' }, { at: 'input', block: 2, ttl: '1h' }, { at: 'last_message', ttl: '5m' }]);
    const last = { ...none, inputBlocks: { cuts: [6, 12, 19], cacheBoundaries: [3] } };
    assert.deepEqual(cacheMarksOf('anthropic', last).map((m) => m.at), ['system', 'last_message']);
    const tooMany = { ...none, inputBlocks: { cuts: [6, 12, 19], cacheBoundaries: [0, 0, 1, 2] } };
    assert.deepEqual(cacheMarksOf('anthropic', tooMany).map((m) => m.block ?? m.at), ['system', 0, 1, 'last_message']);
  });

  it('a longer lifetime never follows a shorter one, and there are never more than four marks', () => {
    for (const cacheTtl of ['5m', '1h'] as const) {
      const marks = cacheMarksOf('anthropic', { model: 'm', cacheTtl, contents: input, inputBlocks, continuation, config: { systemInstruction: 'rules', tools } });
      assert.ok(marks.length <= 4);
      const rank = marks.map((m) => (m.ttl === '1h' ? 1 : 0));
      assert.deepEqual([...rank].sort((a, b) => b - a), rank);
    }
  });

  it('other providers carry no mark', () => {
    const request = { model: 'm', cacheTtl: '1h' as const, contents: input, inputBlocks, continuation, config: { systemInstruction: 'rules', tools } };
    assert.deepEqual(cacheMarksOf('openai', request), []);
    assert.deepEqual(cacheMarksOf('gemini', request), []);
    assert.equal(sentRequestOf('openai', request)!.cacheMarks, undefined);
  });

  it('splitInputBlocks ignores cuts that would make an empty block', () => {
    assert.deepEqual(splitInputBlocks('abcdef', { cuts: [0, 2, 2, 6, 9], cacheBoundaries: [] }), ['ab', 'cdef']);
    assert.deepEqual(splitInputBlocks('abc', undefined), ['abc']);
  });
});

describe('the marks on the wire', () => {
  const captured: { url: string; body: Record<string, unknown> }[] = [];
  let reply: unknown = {};
  const realFetch = globalThis.fetch;
  before(() => {
    globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
      captured.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
      return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
  });
  after(() => {
    globalThis.fetch = realFetch;
  });

  const anthropicReply = {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'm',
    content: [{ type: 'tool_use', id: 'tu_1', name: 'send_whatsapp_text', input: {} }],
    stop_reason: 'tool_use',
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  };
  type Block = { type: string; text?: string; cache_control?: { type: string; ttl: string } };
  type Message = { role: string; content: Block[] | string };
  const marksOf = (body: Record<string, unknown>): string[] => {
    const found: string[] = [];
    for (const block of body.system as Block[]) if (block.cache_control) found.push(`system:${block.cache_control.ttl}`);
    (body.messages as Message[]).forEach((m, i) => {
      if (typeof m.content === 'string') return;
      m.content.forEach((block, j) => {
        if (block.cache_control) found.push(`m${i}.b${j}:${block.cache_control.ttl}`);
      });
    });
    return found;
  };
  const request = { model: 'm', cacheTtl: '1h' as const, contents: input, inputBlocks, continuation, config: { systemInstruction: 'the fixed rules', tools, httpOptions: { timeout: 60_000 } } };

  it('Anthropic turn 1: the input is four text blocks; marks on the instructions, the end of the earlier conversation, the stable block and the last block', async () => {
    captured.length = 0;
    reply = anthropicReply;
    await generateContentAnthropic(request as never);
    const body = captured[0]!.body;
    const messages = body.messages as Message[];
    assert.equal(messages.length, 1);
    assert.deepEqual((messages[0]!.content as Block[]).map((b) => b.text), ['OLD-1|', 'OLD-2|', 'STABLE|', 'NEW']);
    assert.deepEqual(marksOf(body), ['system:1h', 'm0.b1:1h', 'm0.b2:1h', 'm0.b3:5m']);
  });

  it('Anthropic turn 3: the moving mark sits on the newest tool results only; the earlier marks stay', async () => {
    captured.length = 0;
    reply = anthropicReply;
    const transcript: TranscriptItem[] = [
      { kind: 'model', turn: 1, calls: [{ id: 'tu_1', name: 'tie_file', args: {} }], text: '' },
      { kind: 'results', turn: 1, results: [{ id: 'tu_1', name: 'tie_file', output: 'APPROVED' }] },
      { kind: 'model', turn: 2, calls: [{ id: 'tu_2', name: 'tie_file', args: {} }, { id: 'tu_3', name: 'tie_file', args: {} }], text: '' },
      { kind: 'results', turn: 2, results: [{ id: 'tu_2', name: 'tie_file', output: 'APPROVED' }, { id: 'tu_3', name: 'tie_file', output: 'APPROVED' }] },
    ];
    await generateContentAnthropic({ ...request, transcript } as never);
    const body = captured[0]!.body;
    assert.equal((body.messages as Message[]).length, 5);
    assert.deepEqual(marksOf(body), ['system:1h', 'm0.b1:1h', 'm0.b2:1h', 'm4.b1:5m']);
    assert.ok(marksOf(body).length <= 4);
  });

  it('Anthropic single-answer stage: the input stays a plain string and only the instructions are marked', async () => {
    captured.length = 0;
    reply = { ...anthropicReply, content: [{ type: 'text', text: '{}' }], stop_reason: 'end_turn' };
    await generateContentAnthropic({ model: 'm', cacheTtl: '1h', contents: 'one file', config: { systemInstruction: 'the fixed rules', httpOptions: { timeout: 60_000 } } } as never);
    const body = captured[0]!.body;
    assert.deepEqual(body.messages, [{ role: 'user', content: 'one file' }]);
    assert.deepEqual(marksOf(body), ['system:1h']);
  });

  it('OpenAI gets the same text in one piece and no extra field', async () => {
    captured.length = 0;
    reply = { id: 'resp_1', output: [], usage: { input_tokens: 5, output_tokens: 1 } };
    await generateContentOpenAI(request as never);
    const body = captured[0]!.body;
    assert.deepEqual(body.input, [{ role: 'user', content: [{ type: 'input_text', text: input }] }]);
    assert.equal(JSON.stringify(body).includes('inputBlocks'), false);
    assert.equal(JSON.stringify(body).includes('cache_control'), false);
  });
});
