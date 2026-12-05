import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `planner-static-type-requirements`: the requirements paragraph of
// each document type sits once in the DOCUMENT TYPE REQUIREMENTS section,
// before the earlier conversation, where the provider's prompt cache serves
// it. The section only grows at its end, and the system instructions do not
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
const { getCatalogType } = await import('../src/agents/declarationOfCapital/catalog.js');
const { buildPrompt, buildTypeRequirementsSection, nextShownTypeKeys, typeRequirementsReference, THREAD_SECTIONS, TYPE_REQUIREMENTS_SECTION } = await import(
  '../src/agents/declarationOfCapital/prompt.js'
);
const { splitInputBlocks } = await import('../src/gemini/wireRequest.js');
type EmailRow = import('../src/db/types.js').EmailRow;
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

describe('nextShownTypeKeys: the list only grows at its end', () => {
  it('an empty start lists every type a document line needs, in document order, once', () => {
    const keys = nextShownTypeKeys([], [doc('d1', 'bank_balance'), doc('d2', 'study_fund'), doc('d3', 'bank_balance')], TAX_YEAR);
    assert.deepEqual(keys, ['bank_balance', 'study_fund']);
  });

  it('a second document of a known type adds nothing', () => {
    assert.deepEqual(nextShownTypeKeys(['bank_balance'], [doc('d1', 'bank_balance'), doc('d2', 'bank_balance')], TAX_YEAR), ['bank_balance']);
  });

  it('a new type is added after the stored ones, whatever the document order', () => {
    const keys = nextShownTypeKeys(['study_fund', 'bank_balance'], [doc('d0', 'contents_insurance'), doc('d1', 'bank_balance'), doc('d2', 'study_fund')], TAX_YEAR);
    assert.deepEqual(keys, ['study_fund', 'bank_balance', 'contents_insurance']);
  });

  it('a not_required or retired document adds nothing and removes nothing', () => {
    const documents = [doc('d1', 'bank_balance', { status: 'not_required' }), doc('d2', 'study_fund', { status: 'retired' }), doc('d3', 'contents_insurance', { status: 'not_required' })];
    assert.deepEqual(nextShownTypeKeys(['bank_balance', 'study_fund'], documents, TAX_YEAR), ['bank_balance', 'study_fund']);
    assert.deepEqual(nextShownTypeKeys([], documents, TAX_YEAR), []);
  });

  it('a document whose description equals the catalog text, a document with no type, and an unknown tax year add nothing', () => {
    assert.deepEqual(nextShownTypeKeys([], [doc('d1', 'bank_balance', { description: catalogText('bank_balance') })], TAX_YEAR), []);
    assert.deepEqual(nextShownTypeKeys([], [doc('d1', 'bank_balance', { type_key: null })], TAX_YEAR), []);
    assert.deepEqual(nextShownTypeKeys([], [doc('d1', 'no_such_type')], TAX_YEAR), []);
    assert.deepEqual(nextShownTypeKeys([], [doc('d1', 'bank_balance')], undefined), []);
  });

  it('does not change the stored list it was given', () => {
    const stored = ['bank_balance'];
    nextShownTypeKeys(stored, [doc('d1', 'study_fund')], TAX_YEAR);
    assert.deepEqual(stored, ['bank_balance']);
  });
});

describe('DOCUMENT TYPE REQUIREMENTS section (buildTypeRequirementsSection)', () => {
  it('is fenced, opens with the fixed line, and holds one entry per key in the given order', () => {
    const section = buildTypeRequirementsSection(TOKEN, ['study_fund', 'bank_balance'], TAX_YEAR);
    const lines = section.split('\n');
    assert.equal(lines[0], `--- ${TYPE_REQUIREMENTS_SECTION} [${TOKEN}] ---`);
    assert.equal(lines[lines.length - 1], `--- END ${TYPE_REQUIREMENTS_SECTION} [${TOKEN}] ---`);
    assert.ok(lines[1]!.includes('REQUIRED DOCUMENTS'));
    assert.equal(lines[2], '');
    assert.deepEqual(lines.slice(3, -1), [`[type: study_fund] ${catalogText('study_fund')}`, `[type: bank_balance] ${catalogText('bank_balance')}`]);
  });

  it('no key, only unknown keys, or no tax year: no section', () => {
    assert.equal(buildTypeRequirementsSection(TOKEN, [], TAX_YEAR), '');
    assert.equal(buildTypeRequirementsSection(TOKEN, ['no_such_type'], TAX_YEAR), '');
    assert.equal(buildTypeRequirementsSection(TOKEN, ['bank_balance'], undefined), '');
  });

  it('skips a key the catalog no longer has and keeps the others', () => {
    const section = buildTypeRequirementsSection(TOKEN, ['bank_balance', 'no_such_type', 'study_fund'], TAX_YEAR);
    assert.ok(!section.includes('no_such_type'));
    assert.ok(section.indexOf('[type: bank_balance]') < section.indexOf('[type: study_fund]'));
  });

  it('adding a key leaves every earlier line unchanged', () => {
    const before = buildTypeRequirementsSection(TOKEN, ['bank_balance'], TAX_YEAR).split('\n').slice(0, -1);
    const after = buildTypeRequirementsSection(TOKEN, ['bank_balance', 'study_fund'], TAX_YEAR).split('\n');
    assert.deepEqual(after.slice(0, before.length), before);
  });
});

describe('the input of the planner with type requirements (buildPrompt)', () => {
  let clock = Date.parse('2026-11-20T08:00:00.000Z');
  const message = (id: string, direction: 'inbound' | 'outbound', body: string): EmailRow =>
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
    }) as unknown as EmailRow;

  const base = { id: 'client-1', name: 'דנה לוי', email_address: '', wa_phone: '+972500000000', phone: null, created_at: new Date('2026-11-01T00:00:00.000Z') };
  const plain = { ...base, agent_fields: {} } as unknown as ClientRow;
  const answered = { ...base, agent_fields: { form_answers: [{ question: 'האם יש לך רכב?', answer: 'כן' }] } } as unknown as ClientRow;
  const token = plannerFenceToken('client-1', process.env.SECRET_ENC_KEY!);
  const four = [message('in1', 'inbound', 'שלום'), message('out1', 'outbound', 'תשובה 1'), message('in2', 'inbound', 'עוד'), message('out2', 'outbound', 'תשובה 2')];
  const build = (client: ClientRow, history: EmailRow[], documents: ClientDocumentRow[], now: Date, shown: readonly string[]) =>
    buildPrompt(client, null, history, documents, [], now, undefined, [], TAX_YEAR, undefined, [], [], false, null, new Map(), new Map(), [], new Map(), shown);
  const now = new Date('2026-11-21T10:00:00.000Z');
  const open = `--- ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`;

  it('orders the start: questionnaire, type requirements, earlier conversation', () => {
    const documents = [doc('d1', 'bank_balance')];
    const { contents } = build(answered, four, documents, now, nextShownTypeKeys([], documents, TAX_YEAR));
    const order = [`--- SUBMITTED QUESTIONNAIRE [${token}] ---`, open, `--- END ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`, `--- ${THREAD_SECTIONS.earlier} [${token}] ---`, '--- REQUIRED DOCUMENTS'].map((m) =>
      contents.indexOf(m),
    );
    assert.ok(order.every((at) => at >= 0), JSON.stringify(order));
    assert.deepEqual([...order].sort((a, b) => a - b), order);
    assert.equal(order[0], 0);
  });

  it('no questionnaire: the type requirements open the input; no entry: the earlier conversation does', () => {
    const documents = [doc('d1', 'bank_balance')];
    assert.equal(build(plain, four, documents, now, ['bank_balance']).contents.split('\n')[0], open);
    const none = build(plain, four, [], now, []);
    assert.ok(!none.contents.includes(TYPE_REQUIREMENTS_SECTION));
    assert.equal(none.contents.split('\n')[0], `--- ${THREAD_SECTIONS.earlier} [${token}] ---`);
  });

  it('the paragraph appears once, in the section; both rows of the type point to it', () => {
    const documents = [doc('d1', 'bank_balance'), doc('d2', 'bank_balance')];
    const { contents } = build(plain, four, documents, now, nextShownTypeKeys([], documents, TAX_YEAR));
    assert.equal(contents.split(catalogText('bank_balance')).length, 2);
    assert.ok(contents.indexOf(catalogText('bank_balance')) < contents.indexOf(`--- ${THREAD_SECTIONS.earlier}`));
    assert.equal(contents.split(typeRequirementsReference('bank_balance')).length, 3);
  });

  it('the section is one more block; the boundary is still the last earlier message', () => {
    const documents = [doc('d1', 'bank_balance')];
    const { contents, inputBlocks } = build(answered, four, documents, now, ['bank_balance']);
    const blocks = splitInputBlocks(contents, inputBlocks);
    assert.equal(blocks.join(''), contents);
    // questionnaire, type requirements, 4 messages, the per-run part.
    assert.equal(blocks.length, 7);
    assert.equal(inputBlocks.cacheBoundary, 5);
    assert.ok(blocks[1]!.startsWith(open));
    assert.ok(blocks[1]!.endsWith(`--- END ${TYPE_REQUIREMENTS_SECTION} [${token}] ---\n\n`));
    assert.ok(blocks[5]!.endsWith('תשובה 2'));
  });

  it('the system instructions are the same with and without the section', () => {
    const documents = [doc('d1', 'bank_balance')];
    const withSection = build(plain, four, documents, now, ['bank_balance']);
    const without = build(plain, four, [], now, []);
    assert.equal(withSection.systemInstruction, without.systemInstruction);
    assert.ok(!withSection.systemInstruction.includes(TYPE_REQUIREMENTS_SECTION));
  });

  it('byte-stable: a status change, a later clock and one more exchange leave the start of the input identical', () => {
    const documents = [doc('d1', 'bank_balance'), doc('d2', 'study_fund')];
    const shown = nextShownTypeKeys([], documents, TAX_YEAR);
    const first = build(answered, four, documents, now, shown);
    const laterDocuments = [doc('d1', 'bank_balance', { status: 'approved' }), doc('d2', 'study_fund', { status: 'not_required' })];
    const laterShown = nextShownTypeKeys(shown, laterDocuments, TAX_YEAR);
    assert.deepEqual(laterShown, shown);
    const later = build(answered, [...four, message('in3', 'inbound', 'חדש'), message('out3', 'outbound', 'תשובה 3')], laterDocuments, new Date('2026-11-21T11:30:00.000Z'), laterShown);
    const a = splitInputBlocks(first.contents, first.inputBlocks);
    const start = a.slice(0, first.inputBlocks.cacheBoundary! + 1).join('');
    assert.ok(start.includes(catalogText('study_fund')), 'the entry of a type that is no longer required stays');
    assert.ok(later.contents.startsWith(start), 'the questionnaire, the type requirements and the earlier messages of the first run open the later input');
  });

  it('a first document of a new type adds its entry last and leaves the earlier entries unchanged', () => {
    const documents = [doc('d1', 'bank_balance'), doc('d2', 'study_fund')];
    const shown = nextShownTypeKeys([], documents, TAX_YEAR);
    const first = build(answered, four, documents, now, shown);
    const more = [doc('d0', 'contents_insurance'), ...documents];
    const moreShown = nextShownTypeKeys(shown, more, TAX_YEAR);
    assert.deepEqual(moreShown, ['bank_balance', 'study_fund', 'contents_insurance']);
    const second = build(answered, four, more, now, moreShown);
    const close = `--- END ${TYPE_REQUIREMENTS_SECTION} [${token}] ---`;
    const untilClose = first.contents.slice(0, first.contents.indexOf(close));
    assert.ok(second.contents.startsWith(untilClose), 'the questionnaire and the earlier entries are unchanged');
    assert.ok(second.contents.slice(untilClose.length).startsWith(`[type: contents_insurance] ${catalogText('contents_insurance')}\n${close}`));
    // The run after it starts with the same bytes as this one.
    const third = build(answered, [...four, message('in3', 'inbound', 'חדש'), message('out3', 'outbound', 'תשובה 3')], more, new Date('2026-11-21T12:00:00.000Z'), nextShownTypeKeys(moreShown, more, TAX_YEAR));
    const b = splitInputBlocks(second.contents, second.inputBlocks);
    assert.ok(third.contents.startsWith(b.slice(0, second.inputBlocks.cacheBoundary! + 1).join('')));
  });
});
