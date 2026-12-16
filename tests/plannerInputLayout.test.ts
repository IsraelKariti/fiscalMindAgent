import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// openspec `admin-agent-type-page`: the planner request is described to the
// admin from the same lists the planner reads (systemPromptBlocks,
// PLANNER_INPUT_LAYOUT). The pins hold the whole request of a client that
// fills every section, for both agent types: reading the order from a list
// may not move one byte, because the provider's prompt cache reads
// tools → instructions → input.
//
// To accept a deliberate change of the planner request, run this file once
// with UPDATE_PLANNER_INPUT_PINS=1 and commit the fixtures.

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
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const prompt = await import('../src/agents/declarationOfCapital/prompt.js');
const { buildPrompt } = prompt;
const { DECISION_TOOLS, toolJsonSchemas } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { plannerFenceToken } = await import('../src/agents/shared/promptSafety.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
type MessageRow = import('../src/db/types.js').MessageRow;
type ClientRow = import('../src/db/types.js').ClientRow;
type ClientDocumentRow = import('../src/db/types.js').ClientDocumentRow;
type CollectorProfile = import('../src/agents/shared/collectorProfileTypes.js').CollectorProfile;

const dir = fileURLToPath(new URL('./fixtures/plannerInput/', import.meta.url));
const update = process.env.UPDATE_PLANNER_INPUT_PINS === '1';
const NOW = new Date('2026-11-21T10:00:00.000Z');

function pinned(name: string, actual: string): string {
  const path = `${dir}${name}`;
  if (update || !existsSync(path)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path, actual, 'utf8');
  }
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
}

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

// A client whose every input is filled, so every section the agent type can send is present.
const client = {
  id: 'client-1',
  name: 'דנה לוי',
  email_address: '',
  wa_phone: '+972500000000',
  phone: null,
  created_at: new Date('2026-11-01T00:00:00.000Z'),
  // A moved reminder (openspec `weekly-reminder`): only the annual report shows it.
  next_reminder_at: new Date('2026-12-06T09:00:00.000Z'),
  next_reminder_reason: 'הלקוח ביקש תזכורת בעוד שבועיים',
  agent_fields: { due_date: '2026-12-15', form_answers: [{ question: 'האם יש לך חשבון בנק?', answer: 'כן, בבנק לאומי' }] },
} as unknown as ClientRow;
const history = [message('m1', 'outbound', 'שלום, נא לשלוח אישור יתרה'), message('m2', 'inbound', 'בסדר'), message('m3', 'outbound', 'תודה'), message('m4', 'inbound', 'שלחתי')];
const question = { id: 'q1', question: 'האם יש שכר טרחה?', reason: '', to_name: 'דנה', to_match: 'staff', asked_at: new Date('2026-11-20T09:00:00.000Z'), closed_at: null } as never;
const document = { id: 'doc-1', name: 'אישור יתרה', description: 'אישור יתרה ליום 31.12', status: 'pending', type_key: null, resolution_evidence: null } as unknown as ClientDocumentRow;
const fetchProvider = {
  provider: 'harel',
  siteNameHe: 'הראל',
  otpChannel: 'sms' as const,
  state: 'none',
  available: true,
  allowedActions: ['client_agreed'],
  documentTypes: [{ key: 'study_fund', descriptionHe: 'דוח שנתי קרן השתלמות', pending: true, collected: false }],
  takesAllDocuments: false,
};
const verification = { documentId: 'doc-1', documentName: 'אישור יתרה', fileId: 'f1', fileName: 'f1.pdf', outcome: 'approved' as const, reasons: [] };

/** The parts of the client's state a test changes: they choose which sentences the input holds. */
interface BuildState {
  windowOpen?: boolean;
  settled?: boolean;
  documents?: ClientDocumentRow[];
  companySites?: ReadonlyMap<string, string[]>;
  fetchState?: string;
}

function build(profile: CollectorProfile, state: BuildState = {}) {
  const questionnaire = profile.questions.length > 0 ? { state: { questions: profile.questions, answers: new Map(), approved: false }, askedLast: 'marital_status', taxYear: 2025 } : undefined;
  return buildPrompt(
    client,
    null,
    history,
    state.documents ?? [document],
    [],
    NOW,
    // An enabled channel with a closed window, so both WhatsApp sections are in the input.
    {
      allowed: true,
      unavailableReason: null,
      windowOpen: state.windowOpen ?? false,
      windowClosesAt: state.windowOpen ? new Date('2026-11-22T08:00:00.000Z') : null,
      templates: [{ content_sid: 'HX456', name: 'capital_update', purpose: 'reopen', body: 'שלום {{1}}, נמשיך?', variable_count: 1 }],
      hiddenTemplates: [{ template: { content_sid: 'HX123', name: 'capital_intro', purpose: 'intro', body: 'שלום {{1}}', variable_count: 1 }, reason: 'intro template, already delivered' }],
    } as unknown as Parameters<typeof buildPrompt>[6],
    [{ ...fetchProvider, state: state.fetchState ?? fetchProvider.state }],
    2025,
    state.settled ? { unresolvedCount: 0, allSettled: true } : { unresolvedCount: 1, allSettled: false },
    [verification],
    false,
    null,
    new Map(),
    new Map(),
    [question],
    state.companySites ?? new Map(),
    { profile, questionnaire },
  );
}

const PROFILES = [
  ['capital', profileFor('declaration_of_capital')!],
  ['annualReport', profileFor('annual_report_assistant')!],
] as const;

describe('the planner request of a client that fills every section is unchanged', () => {
  for (const [key, profile] of PROFILES) {
    it(`${key}: the system instructions, the input and its block cuts`, () => {
      const { systemInstruction, contents, inputBlocks } = build(profile);
      assert.equal(systemInstruction, pinned(`${key}-system.txt`, systemInstruction));
      assert.equal(contents, pinned(`${key}-input.txt`, contents));
      const blocks = `${JSON.stringify(inputBlocks, null, 2)}\n`;
      assert.equal(blocks, pinned(`${key}-blocks.json`, blocks));
    });
  }
});

// openspec `annual-report-planner-tools`: the type offers its tools under its own names, so the model never reads a name it cannot call.
describe('the request of the annual report names only tools this type offers', () => {
  const profile = profileFor('annual_report_assistant')!;
  const offered = new Set(profile.tools.map((t) => t.name));
  const shared = DECISION_TOOLS.map((t) => t.name).filter((name) => !offered.has(name) && name !== 'wait');
  // `wait` is also an English word: only the tool form of it counts.
  const notOffered = new RegExp(`\\b(?:${[...shared, 'set_required', 'anchor_document_id', 'document_fetch_\\w+'].join('|')})\\b|\`wait\`|ב-wait\\b|או wait\\b`, 'g');
  const fund = { id: 'doc-2', name: 'דוח שנתי קרן השתלמות', description: null, status: 'pending', type_key: 'ar_study_fund', resolution_evidence: null } as unknown as ClientDocumentRow;
  const states: Record<string, BuildState> = {
    'closed window, open list': {},
    'open window, settled list': { windowOpen: true, settled: true },
    'a fund with no company': { documents: [fund], companySites: new Map([['doc-2', ['הראל']]]) },
    'agreed to a download': { fetchState: 'agreed' },
    'a failed download': { fetchState: 'failed' },
  };
  for (const [name, state] of Object.entries(states)) {
    it(name, () => {
      const { systemInstruction, contents } = build(profile, state);
      assert.deepEqual(systemInstruction.match(notOffered) ?? [], []);
      assert.deepEqual(contents.match(notOffered) ?? [], []);
    });
  }

  it('the states really hold the sentences that name a tool', () => {
    const has = (state: BuildState, text: string) => assert.equal(build(profile, state).contents.includes(text), true, text);
    has({}, 'send_approved_whatsapp_template_to_client');
    has({}, 'run_website_download_step');
    has({}, 'remove_future_reminder');
    has(states['open window, settled list']!, 'send_free_text_whatsapp_message_to_client');
    has(states['open window, settled list']!, 'מצב הרשימה');
    has(states['a fund with no company']!, 'set_managing_company_of_document');
  });

  it('the tool descriptions hold no name that is not offered', () => {
    assert.deepEqual(JSON.stringify(toolJsonSchemas(profile.tools)).match(notOffered) ?? [], []);
  });
});

const { PLANNER_INPUT_LAYOUT, plannerInputSectionsFor, systemPromptBlocks, buildSystemPrompt, SYSTEM_BLOCK_KEYS } = prompt;

/** The section names of a built input, read from its opening fences, in order. */
function sectionNamesOf(contents: string): string[] {
  const token = plannerFenceToken(client.id, process.env.SECRET_ENC_KEY!);
  const suffix = ` [${token}] ---`;
  return contents
    .split('\n')
    .filter((line) => line.startsWith('--- ') && !line.startsWith('--- END ') && line.endsWith(suffix))
    .map((line) => line.slice(4, -suffix.length));
}

describe('the layout list is the order of the planner input', () => {
  for (const [key, profile] of PROFILES) {
    it(`${key}: the sections of a full input are the layout entries of the agent type, in order`, () => {
      assert.deepEqual(
        sectionNamesOf(build(profile).contents),
        plannerInputSectionsFor(profile).map((s) => s.name),
      );
    });
  }

  it('the groups follow fixed, daily, earlier, stable, volatile, new; no name repeats; every entry has its notes', () => {
    const rank = { fixed: 0, daily: 1, earlier: 2, stable: 3, volatile: 4, new: 5 } as const;
    const ranks = PLANNER_INPUT_LAYOUT.map((s) => rank[s.group]);
    assert.deepEqual([...ranks].sort((a, b) => a - b), ranks);
    assert.equal(new Set(PLANNER_INPUT_LAYOUT.map((s) => s.name)).size, PLANNER_INPUT_LAYOUT.length);
    for (const s of PLANNER_INPUT_LAYOUT) assert.ok(s.holds.length > 10 && s.presentWhen.length >= 4, s.name);
  });

  it('the capital declaration has the questionnaire and no intake questions; the annual report the opposite', () => {
    const names = (i: number) => plannerInputSectionsFor(PROFILES[i]![1]).map((s) => s.name);
    assert.ok(names(0).includes('SUBMITTED QUESTIONNAIRE') && !names(0).includes('INTAKE QUESTIONS AND ANSWERS'));
    assert.ok(names(1).includes('INTAKE QUESTIONS AND ANSWERS') && !names(1).includes('SUBMITTED QUESTIONNAIRE'));
    // openspec `deadline-before-earlier-messages`, `whatsapp-templates-own-block`: after the document type
    // requirements come the WhatsApp templates, then the deadline (the one daily section), then the earlier messages.
    const at = PLANNER_INPUT_LAYOUT.findIndex((s) => s.name === 'COLLECTION DEADLINE');
    assert.deepEqual(PLANNER_INPUT_LAYOUT.filter((s) => s.group === 'daily').map((s) => s.name), ['COLLECTION DEADLINE']);
    assert.deepEqual(PLANNER_INPUT_LAYOUT.slice(at - 2, at).map((s) => [s.name, s.group]), [
      ['DOCUMENT TYPE REQUIREMENTS', 'fixed'],
      ['WHATSAPP TEMPLATES', 'fixed'],
    ]);
    assert.equal(PLANNER_INPUT_LAYOUT[at + 1]!.group, 'earlier');
    // openspec `status-after-lists-and-team-questions-name`: the questions to the team are the last stable section.
    assert.equal(PLANNER_INPUT_LAYOUT.filter((s) => s.group === 'stable').at(-1)!.name, 'QUESTIONS TO THE TEAM');
  });

  // openspec `intake-questions-before-status`: the answers stop changing once every question is
  // answered, so the questions stand before the status that counts them and before the document list.
  // openspec `status-after-lists-and-team-questions-name`: the intake status is a summary of the two
  // lists, so it stands after both; the questions to the team are a separate topic and stand last.
  it('the stable sections: the intake questions, the document list, the intake status, the website downloads, then the questions to the team', () => {
    const stable = (i: number) =>
      plannerInputSectionsFor(PROFILES[i]![1])
        .filter((s) => s.group === 'stable')
        .map((s) => s.name);
    assert.deepEqual(stable(1), ['CLIENT IDENTITY', 'INTAKE QUESTIONS AND ANSWERS', 'REQUIRED DOCUMENTS', 'INTAKE STATUS', 'WEBSITE DOWNLOADS', 'QUESTIONS TO THE TEAM']);
    assert.deepEqual(stable(0), ['CLIENT IDENTITY', 'REQUIRED DOCUMENTS', 'INTAKE STATUS', 'WEBSITE DOWNLOADS', 'QUESTIONS TO THE TEAM']);
  });
});

describe('the system prompt is its blocks joined', () => {
  for (const [key, profile] of PROFILES) {
    it(`${key}: four blocks in order, and joined they are the system prompt`, () => {
      const blocks = systemPromptBlocks(2025, NOW, profile);
      assert.deepEqual(blocks.map((b) => b.key), [...SYSTEM_BLOCK_KEYS]);
      assert.deepEqual([...SYSTEM_BLOCK_KEYS], ['template', 'scheduling_contract', 'input_safety', 'calendar']);
      assert.equal(blocks.map((b) => b.text).join('\n\n'), buildSystemPrompt(2025, NOW, profile));
    });
  }
});
