import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `planner-static-type-requirements`: the requirements paragraph of
// every document type of the catalog sits once in the DOCUMENT TYPE
// REQUIREMENTS section, before the earlier conversation, where the provider's
// prompt cache serves it. The section depends on the tax year only, so it is
// the same on every call of a client, and the system instructions do not
// change because of it.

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

const { plannerFenceToken } = await import('../src/agents/shared/promptSafety.js');
const { CAPITAL_DOCUMENT_CATALOG, getCatalogType } = await import('../src/agents/declarationOfCapital/catalog.js');
const { buildPrompt, buildTypeRequirementsSection, typeRequirementsReference, THREAD_SECTIONS, TYPE_REQUIREMENTS_SECTION } = await import('../src/agents/declarationOfCapital/prompt.js');
const { splitInputBlocks } = await import('../src/llm/wireRequest.js');
type MessageRow = import('../src/db/types.js').MessageRow;
type ClientRow = import('../src/db/types.js').ClientRow;
type ClientDocumentRow = import('../src/db/types.js').ClientDocumentRow;

const TOKEN = 'tok12345';
const TAX_YEAR = 2025;
const STORED = 'תיאור שנשמר בשורה';

const catalogText = (typeKey: string): string => {
  const type = getCatalogType(typeKey);
  assert.ok(type, `catalog type ${typeKey} exists`);
  return type.descriptionHe.replaceAll('{{tax_year}}', String(TAX_YEAR));
};

const doc = (id: string, typeKey: string, overrides: Partial<ClientDocumentRow> = {}): ClientDocumentRow =>
  ({
    id,
    client_id: 'client-1',
    name: `מסמך ${id}`,
    description: STORED,
    status: 'pending',
    type_key: typeKey,
    paper_key: null,
    verification: null,
    resolution_evidence: null,
    created_at: new Date('2026-10-01T00:00:00Z'),
    updated_at: new Date('2026-10-09T00:00:00Z'),
    ...overrides,
  }) as ClientDocumentRow;

describe('DOCUMENT TYPE REQUIREMENTS section (buildTypeRequirementsSection)', () => {
  const section = buildTypeRequirementsSection(TOKEN, TAX_YEAR);
  const lines = section.split('\n');

  it('is fenced and opens with the fixed line that names REQUIRED DOCUMENTS', () => {
    assert.equal(lines[0], `--- ${TYPE_REQUIREMENTS_SECTION} [${TOKEN}] ---`);
    assert.equal(lines[lines.length - 1], `--- END ${TYPE_REQUIREMENTS_SECTION} [${TOKEN}] ---`);
    assert.ok(lines[1]!.includes('REQUIRED DOCUMENTS'));
    assert.equal(lines[2], '');
  });

  it('holds one entry for every type of the catalog, in catalog order, with the tax year filled in', () => {
    const entries = lines.slice(3, -1);
    assert.deepEqual(
      entries,
      CAPITAL_DOCUMENT_CATALOG.map((type) => `[type: ${type.key}] ${catalogText(type.key)}`),
    );
    assert.ok(entries.length >= 17);
    assert.ok(!section.includes('{{tax_year}}'));
  });

  it('no tax year: no section', () => {
    assert.equal(buildTypeRequirementsSection(TOKEN, undefined), '');
  });

  it('two clients of one tax year: the sections differ only in the fence token', () => {
    const other = buildTypeRequirementsSection('othertok', TAX_YEAR);
    assert.equal(other.replaceAll('othertok', TOKEN), section);
  });
});

describe('the input of the planner with type requirements (buildPrompt)', () => {
  let clock = Date.parse('2026-11-20T08:00:00.000Z');
  const message = (id: string, direction: 'inbound' | 'outbound', body: string): MessageRow =>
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
    }) as unknown as MessageRow;

  const base = { id: 'client-1', name: 'דנה לוי', email_address: '', wa_phone: '+972500000000', phone: null, created_at: new Date('2026-11-01T00:00:00.000Z') };
  const plain = { ...base, agent_fields: {} } as unknown as ClientRow;
  const answered = { ...base, agent_fields: { form_answers: [{ question: 'האם יש לך רכב?', answer: 'כן' }] } } as unknown as ClientRow;
  const token = plannerFenceToken('client-1', process.env.SECRET_ENC_KEY!);
  const four = [message('in1', 'inbound', 'שלום'), message('out1', 'outbound', 'תשובה 1'), message('in2', 'inbound', 'עוד'), message('out2', 'outbound', 'תשובה 2')];
  const build = (client: ClientRow, history: MessageRow[], documents: ClientDocumentRow[], now: Date, taxYear: number | null = TAX_YEAR) =>
    buildPrompt(client, null, history, documents, [], now, undefined, [], taxYear ?? undefined, undefined, [], [], false, null, new Map(), new Map(), [], new Map());
  const now = new Date('2026-11-21T10:00:00.000Z');
  const open = `--- ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`;
  /** The cached start of an input: everything up to and including the last earlier message. */
  const startOf = (prompt: ReturnType<typeof build>): string => splitInputBlocks(prompt.contents, prompt.inputBlocks).slice(0, prompt.inputBlocks.cacheBoundaries[0]! + 1).join('');

  it('orders the start: questionnaire, type requirements, earlier conversation', () => {
    const { contents } = build(answered, four, [doc('d1', 'bank_balance')], now);
    const order = [`--- SUBMITTED QUESTIONNAIRE [${token}] ---`, open, `--- END ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`, `--- ${THREAD_SECTIONS.earlier} [${token}] ---`, '--- REQUIRED DOCUMENTS'].map((m) =>
      contents.indexOf(m),
    );
    assert.ok(order.every((at) => at >= 0), JSON.stringify(order));
    assert.deepEqual([...order].sort((a, b) => a - b), order);
    assert.equal(order[0], 0);
  });

  it('no questionnaire: the type requirements open the input, also for a client with no document', () => {
    assert.equal(build(plain, four, [doc('d1', 'bank_balance')], now).contents.split('\n')[0], open);
    assert.equal(build(plain, four, [], now).contents.split('\n')[0], open);
  });

  it('no tax year: no section, and the earlier conversation opens the input', () => {
    const { contents } = build(plain, four, [doc('d1', 'bank_balance')], now, null);
    assert.ok(!contents.includes(TYPE_REQUIREMENTS_SECTION));
    assert.equal(contents.split('\n')[0], `--- ${THREAD_SECTIONS.earlier} [${token}] ---`);
  });

  it('the paragraph appears once, in the section; both rows of the type point to it', () => {
    const { contents } = build(plain, four, [doc('d1', 'bank_balance'), doc('d2', 'bank_balance')], now);
    assert.equal(contents.split(catalogText('bank_balance')).length, 2);
    assert.ok(contents.indexOf(catalogText('bank_balance')) < contents.indexOf(`--- ${THREAD_SECTIONS.earlier}`));
    assert.equal(contents.split(typeRequirementsReference('bank_balance')).length, 3);
  });

  it('the section is one more block; the boundary is still the last earlier message', () => {
    const { contents, inputBlocks } = build(answered, four, [doc('d1', 'bank_balance')], now);
    const blocks = splitInputBlocks(contents, inputBlocks);
    assert.equal(blocks.join(''), contents);
    // questionnaire, type requirements, 4 messages, 2 stable sections, 2 volatile sections, the new messages.
    assert.equal(blocks.length, 11);
    assert.deepEqual(inputBlocks.cacheBoundaries, [5, 7]);
    assert.ok(blocks[1]!.startsWith(open));
    assert.ok(blocks[1]!.endsWith(`--- END ${TYPE_REQUIREMENTS_SECTION} [${token}] ---\n\n`));
    assert.ok(blocks[5]!.endsWith('תשובה 2'));
  });

  it('the system instructions do not name the section and do not depend on the documents', () => {
    const withDocuments = build(plain, four, [doc('d1', 'bank_balance')], now);
    const without = build(plain, four, [], now);
    assert.equal(withDocuments.systemInstruction, without.systemInstruction);
    assert.ok(!withDocuments.systemInstruction.includes(TYPE_REQUIREMENTS_SECTION));
  });

  it('constant: whatever the documents are, the start of the input is identical', () => {
    const start = startOf(build(answered, four, [], now));
    const variants: ClientDocumentRow[][] = [
      [doc('d1', 'bank_balance')],
      [doc('d0', 'contents_insurance'), doc('d1', 'bank_balance'), doc('d2', 'study_fund')],
      [doc('d1', 'bank_balance', { status: 'approved' }), doc('d2', 'study_fund', { status: 'not_required' })],
    ];
    for (const documents of variants) {
      assert.equal(startOf(build(answered, four, documents, new Date('2026-11-21T11:30:00.000Z'))), start);
    }
  });

  it('byte-stable: a first document of a new type and one more exchange leave the start of the first input in place', () => {
    const first = build(answered, four, [doc('d1', 'bank_balance')], now);
    const later = build(
      answered,
      [...four, message('in3', 'inbound', 'חדש'), message('out3', 'outbound', 'תשובה 3')],
      [doc('d0', 'contents_insurance'), doc('d1', 'bank_balance', { status: 'approved' })],
      new Date('2026-11-21T12:00:00.000Z'),
    );
    assert.ok(later.contents.startsWith(startOf(first)), 'the questionnaire, the type requirements and the earlier messages of the first run open the later input');
  });
});
