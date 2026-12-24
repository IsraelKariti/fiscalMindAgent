import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// openspec `planner-answer-tools`, "The declaration of capital planner offers
// its tools under names that say what they do": the name list, the request
// (no text the model reads names a tool by its shared name), a call by a long
// name, a call by an old name, and the refusals.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const { CAPITAL_TOOL_NAMES, inCapitalToolNames } = await import('../src/agents/declarationOfCapital/toolNames.js');
const { CAPITAL_TOOLS } = await import('../src/agents/declarationOfCapital/capitalTools.js');
const { CAPITAL_PROFILE } = await import('../src/agents/declarationOfCapital/profile.js');
const { ANNUAL_REPORT_TOOL_NAMES } = await import('../src/agents/annualReport/tools/names.js');
const { DECISION_TOOLS, assembleCalls, calledName, endingCorrectionNote, offeredName, parseTurnCalls, terminalToolNames, toolJsonSchemas, toolParametersJsonSchema } = await import(
  '../src/agents/declarationOfCapital/decisionTools.js'
);
const { judgeChecklistUnits, judgeDecline, judgeWait, freshRunState } = await import('../src/agents/declarationOfCapital/decisionJudge.js');
const { buildSystemPrompt } = await import('../src/agents/declarationOfCapital/prompt.js');
const { checkOfRefusal } = await import('../src/agents/shared/checkFailure.js');
const { describeAgentType } = await import('../src/agents/shared/agentTypeDescription.js');
import type { DecisionContext } from '../src/agents/declarationOfCapital/decisionSchema.js';
import type { ParsedToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';

const NOW = new Date('2026-03-01T10:00:00Z');
const OFFERED = Object.keys(CAPITAL_TOOL_NAMES);
const SHARED = Object.values(CAPITAL_TOOL_NAMES) as string[];

/** The shared names a text writes as a name of its own (never as part of a longer name). */
function sharedNamesIn(text: string, names: readonly string[] = SHARED): string[] {
  return names.filter((name) => new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(text));
}

describe('the name list of the declaration of capital', () => {
  it('fifteen tools in the order of the shared list, each with the parameters of its shared tool', () => {
    assert.equal(CAPITAL_TOOLS.length, 15);
    assert.deepEqual(
      CAPITAL_TOOLS.map((t) => t.name),
      OFFERED,
    );
    assert.deepEqual(
      CAPITAL_TOOLS.map((t) => t.sharedName),
      DECISION_TOOLS.map((t) => t.name),
    );
    assert.deepEqual(
      DECISION_TOOLS.map((t) => t.name),
      SHARED,
    );
    CAPITAL_TOOLS.forEach((tool, i) => {
      assert.deepEqual(toolParametersJsonSchema(tool), toolParametersJsonSchema(DECISION_TOOLS[i]!), tool.name);
      assert.equal(tool.doesHe, DECISION_TOOLS[i]!.doesHe, tool.name);
    });
    assert.equal(CAPITAL_PROFILE.tools, CAPITAL_TOOLS);
  });

  it('a name has at most 64 characters, lower case with underscores, and is no shared name', () => {
    for (const name of OFFERED) {
      assert.ok(name.length <= 64, name);
      assert.match(name, /^[a-z]+(_[a-z]+)+$/, name);
      assert.equal(SHARED.includes(name), false, name);
    }
    assert.equal(new Set(OFFERED).size, 15);
  });

  it('a tool of both agent types has the same name in both; three tools are the capital declaration alone', () => {
    const annual = new Map(Object.entries(ANNUAL_REPORT_TOOL_NAMES).map(([offered, shared]) => [shared as string, offered]));
    const same: string[] = [];
    const own: string[] = [];
    for (const [offered, shared] of Object.entries(CAPITAL_TOOL_NAMES)) {
      // `set_required` is in both lists under two names: the annual report's tool only marks a type as not required.
      if (annual.get(shared) === offered) same.push(shared);
      else own.push(offered);
    }
    assert.equal(same.length, 12);
    assert.deepEqual(own, ['decide_if_document_type_is_required', 'record_property_purchase_cost_stated_by_client', 'record_vehicle_details_stated_by_client']);
    for (const name of own) assert.equal(name in ANNUAL_REPORT_TOOL_NAMES, false, name);
  });

  it('the endings are the first five, and the corrective note names them', () => {
    assert.deepEqual(terminalToolNames(CAPITAL_TOOLS), OFFERED.slice(0, 5));
    const note = endingCorrectionNote(CAPITAL_TOOLS);
    for (const name of OFFERED.slice(0, 5)) assert.ok(note.includes(name), name);
    assert.deepEqual(sharedNamesIn(note), []);
    assert.match(note, /with the full message and its send_at/);
  });
});

describe('the request of a declaration of capital client names no shared name', () => {
  const tools = toolJsonSchemas(CAPITAL_TOOLS);

  it('the tool list: the names, and every description', () => {
    assert.deepEqual(
      tools.map((t) => t.name),
      OFFERED,
    );
    for (const tool of tools) assert.deepEqual(sharedNamesIn(JSON.stringify(tool)), [], tool.name);
    const decide = tools.find((t) => t.name === 'decide_if_document_type_is_required')!;
    // openspec `planner-answer-tools`, "The decision tool says that its items come in the same turn".
    assert.match(decide.description, /A required decision is sent in the same turn as one add_required_document_to_client_list call for each concrete item of the row: sent alone, with no add_required_document_to_client_list call in its turn, it is refused\./);
    assert.equal(decide.description.includes('(then '), false);
  });

  it('the clarify action says that the decision and the calls of its items go in the same turn', () => {
    const prompt = buildSystemPrompt(2025, NOW);
    const required = prompt.split('\n').find((line) => line.startsWith('- **`required`**'))!;
    assert.match(required, /\*\*באותו תור עצמו\*\*, יחד עם קריאת ההכרעה, קרא גם ל-`add_required_document_to_client_list` פעם אחת לכל מופע קונקרטי/);
    assert.match(required, /הכרעת required שנשלחת לבדה נדחית/);
    assert.equal(required.includes('ואז קרא ל-`add_required_document_to_client_list`'), false);
  });

  it('a description of a shared tool that names the wait tool would not be renamed: none does', () => {
    // `inCapitalToolNames` leaves `wait` alone (an English word too), so a description may not name that tool.
    for (const tool of DECISION_TOOLS) assert.deepEqual(sharedNamesIn(tool.description, ['wait']), [], tool.name);
    assert.equal(inCapitalToolNames('then add_instance, never document_fetch_action'), 'then add_required_document_to_client_list, never document_fetch_action');
  });

  it('the system instructions', () => {
    const system = buildSystemPrompt(2025, NOW, CAPITAL_PROFILE);
    assert.deepEqual(sharedNamesIn(system), []);
    for (const name of OFFERED) assert.ok(system.includes(name), `the instructions never name ${name}`);
  });

  it('the whole request of a client that fills every section (the pinned request)', () => {
    for (const file of ['capital-system.txt', 'capital-input.txt']) {
      const text = readFileSync(new URL(`./fixtures/plannerInput/${file}`, import.meta.url), 'utf8');
      assert.deepEqual(sharedNamesIn(text), [], file);
      assert.equal(text.includes('document_fetch_'), false, file);
    }
  });

  it('what the admin screen shows for the agent type is the same list', () => {
    const description = describeAgentType('declaration_of_capital', NOW, '1h')!;
    assert.deepEqual(
      description.tools.map((t) => t.name),
      OFFERED,
    );
    const texts = [...description.systemBlocks.flatMap((b) => b.sections.map((s) => s.text)), ...description.inputBlocks.map((b) => b.text ?? '')].join('\n');
    assert.deepEqual(sharedNamesIn(texts), []);
  });
});

const intake = {
  resolvable: [{ id: 'doc-bank', status: 'unresolved' as const, typeKey: 'bank_balance', multiInstance: true }],
  typedRows: [
    { id: 'row-cost', status: 'pending', typeKey: 'real_estate', multiInstance: true, paperKey: 'cost_declaration' },
    { id: 'row-car', status: 'pending', typeKey: 'vehicle', multiInstance: true, paperKey: 'vehicle_declaration' },
  ],
  inboundTexts: new Map([['msg-1', 'יש לי חשבון בנק בהפועלים, שילמתי 85,000']]),
  allSettled: false,
};
const CTX = { windowOpen: true, templates: [], intake, tools: CAPITAL_TOOLS } as unknown as DecisionContext;
const EVIDENCE = { evidence_message_id: 'msg-1', evidence_quote: 'יש לי חשבון בנק בהפועלים' };

describe('a call of a declaration of capital client', () => {
  it('a call by the long name runs the shared tool and keeps the name it was called by', () => {
    const { accepted, faults } = parseTurnCalls([{ name: 'decide_if_document_type_is_required', args: { document_id: 'doc-bank', resolution: 'required', ...EVIDENCE, proven_by_file_id: '' } }], CTX);
    assert.deepEqual(faults, []);
    assert.equal(accepted[0]!.name, 'set_required');
    assert.equal(accepted[0]!.calledAs, 'decide_if_document_type_is_required');
    assert.equal(calledName(accepted[0]!), 'decide_if_document_type_is_required');
  });

  it('a call by the old name is refused as a tool that is not offered, and the refusal names the offered tools', () => {
    const { accepted, faults } = parseTurnCalls([{ name: 'set_required', args: { document_id: 'doc-bank', resolution: 'required', ...EVIDENCE, proven_by_file_id: '' } }], CTX);
    assert.equal(accepted.length, 0);
    assert.equal(faults[0]!.tool, null);
    assert.match(faults[0]!.reason, /tool "set_required" is not offered in this request/);
    assert.ok(faults[0]!.reason.includes('decide_if_document_type_is_required'));
  });

  it('"required" with no item: the refusal names the tool that adds an item, by its long name', () => {
    const { accepted } = parseTurnCalls([{ name: 'decide_if_document_type_is_required', args: { document_id: 'doc-bank', resolution: 'required', ...EVIDENCE, proven_by_file_id: '' } }], CTX);
    const judged = judgeChecklistUnits(accepted, CTX, { changesBefore: false });
    assert.equal(judged.accepted.length, 0);
    assert.equal(
      judged.refused[0]!.reason,
      'decide_if_document_type_is_required (resolution required) for document doc-bank was NOT applied: a required row needs at least one concrete item. Send this call again, and in the same turn call add_required_document_to_client_list once for each item with anchor_document_id = doc-bank',
    );
    assert.deepEqual(sharedNamesIn(judged.refused[0]!.reason), []);
  });

  // openspec `code-gates`, "A refusal that another call fixes names that call": the production case of two turns.
  const ADD = (name: string) => ({
    name: 'add_required_document_to_client_list',
    args: { anchor_document_id: 'doc-bank', name, description: '', already_provided: false, file_ids: [], paper_key: '', ...EVIDENCE, proven_by_file_id: '' },
  });
  const DECIDE = { name: 'decide_if_document_type_is_required', args: { document_id: 'doc-bank', resolution: 'required', ...EVIDENCE, proven_by_file_id: '' } };

  it('items added under a row that is not decided: every add call is told to send the decision call in the same turn', () => {
    const { accepted, faults } = parseTurnCalls([ADD('חשבון בבנק הפועלים'), ADD('חשבון בבנק לאומי')], CTX);
    assert.deepEqual(faults, []);
    const judged = judgeChecklistUnits(accepted, CTX, { changesBefore: false });
    assert.equal(judged.accepted.length, 0);
    assert.equal(judged.refused.length, 2);
    for (const refused of judged.refused) {
      assert.equal(
        refused.reason,
        'add_required_document_to_client_list: document doc-bank is not marked required yet, so nothing was added. In the same turn as these calls, also call decide_if_document_type_is_required with document_id = doc-bank and resolution "required"',
      );
      assert.equal(checkOfRefusal(refused.reason), 'add_instance_anchor_is_resolved_row');
      assert.deepEqual(sharedNamesIn(refused.reason), []);
    }
  });

  it('an anchor that is no row of the client: no advice to send a decision call', () => {
    const call = ADD('חשבון');
    const { accepted } = parseTurnCalls([{ ...call, args: { ...call.args, anchor_document_id: 'doc-nope' } }], CTX);
    const judged = judgeChecklistUnits(accepted, CTX, { changesBefore: false });
    assert.equal(
      judged.refused[0]!.reason,
      'add_required_document_to_client_list: document doc-nope is not a catalog row of the list of this client — anchor_document_id must be the id of a row of the list that has a document type',
    );
    assert.equal(checkOfRefusal(judged.refused[0]!.reason), 'add_instance_anchor_is_resolved_row');
  });

  it('the decision call and its add calls in one turn are accepted', () => {
    const { accepted, faults } = parseTurnCalls([DECIDE, ADD('חשבון בבנק הפועלים'), ADD('חשבון בבנק לאומי')], CTX);
    assert.deepEqual(faults, []);
    const judged = judgeChecklistUnits(accepted, CTX, { changesBefore: false });
    assert.deepEqual(judged.refused, []);
    // One unit: the decision with the two items under it.
    assert.equal(judged.accepted.length, 1);
    assert.equal(judged.accepted[0]!.calls.length, 3);
    assert.equal(judged.merged.resolutions[0]!.resolution, 'required');
  });

  it('the refusals between the calls of one turn name the tools as they were called', () => {
    const parsed = (name: string, shared: ParsedToolCall['name'], args: Record<string, unknown>): ParsedToolCall => ({ name: shared, calledAs: name as ParsedToolCall['calledAs'], args });
    const messageOf = (calls: ParsedToolCall[]): string => {
      try {
        assembleCalls(calls, CAPITAL_TOOLS);
      } catch (err) {
        return (err as Error).message;
      }
      return assert.fail('the calls were accepted');
    };
    const decide = parsed('decide_if_document_type_is_required', 'set_required', { document_id: 'doc-bank', resolution: 'required' });
    const cost = (args: Record<string, unknown>) => parsed('record_property_purchase_cost_stated_by_client', 'state_cost', { document_id: '', instance_name: '', amount: 85000, currency: 'ILS', ...args });
    const texts = [messageOf([decide, decide]), messageOf([cost({})]), messageOf([cost({ instance_name: 'דירה' })])];
    assert.equal(texts[0], 'decide_if_document_type_is_required was called twice for document doc-bank in this turn — resolve each row once');
    assert.match(texts[1]!, /^record_property_purchase_cost_stated_by_client names exactly one target/);
    assert.match(texts[2]!, /but no add_required_document_to_client_list call of this turn has that name/);
    for (const text of texts) assert.deepEqual(sharedNamesIn(text), [], text);
  });

  it('a cost stated on the vehicle item, and a second call on one row: both name the long names', () => {
    const cost = { name: 'record_property_purchase_cost_stated_by_client', args: { document_id: 'row-car', instance_name: '', amount: 85000, currency: 'ILS', evidence_message_id: 'msg-1', evidence_quote: 'שילמתי 85,000' } };
    const judged = judgeChecklistUnits(parseTurnCalls([cost, cost], CTX).accepted, CTX, { changesBefore: false });
    const reasons = judged.refused.map((r) => r.reason);
    assert.ok(reasons.some((r) => r.includes('a vehicle is stated with record_vehicle_details_stated_by_client, not record_property_purchase_cost_stated_by_client')), reasons.join(' | '));
    assert.ok(reasons.some((r) => r === 'record_property_purchase_cost_stated_by_client targets document row-car twice in this turn — one call per row'), reasons.join(' | '));
    for (const reason of reasons) assert.deepEqual(sharedNamesIn(reason), [], reason);
  });

  it('the endings refuse by the long name, in words that name no other tool', () => {
    const decline: ParsedToolCall = { name: 'client_declined', calledAs: 'stop_collection_because_client_declined', args: { reasoning: 'x' } };
    const wait: ParsedToolCall = { name: 'wait', calledAs: 'end_run_without_sending_a_message', args: { reason: '' } };
    const declined = judgeDecline(decline, { ...freshRunState(), fetchSet: true });
    const waited = judgeWait(wait, freshRunState());
    const asked = judgeWait({ ...wait, args: { reason: 'ממתין למשרד' } }, { ...freshRunState(), asked: true });
    const reasons = [declined, waited, asked].map((j) => (j.ok ? '' : j.refusal));
    assert.equal(reasons[0], 'stop_collection_because_client_declined is the whole run — this run already made a website download step; end it with a message instead');
    assert.equal(reasons[1], 'end_run_without_sending_a_message: the reason is empty — say in one short sentence why no message is needed');
    assert.equal(reasons[2], 'end_run_without_sending_a_message refused: this run asked the team — first tell the client that the office is being consulted; you may end without a message in a later run');
    for (const reason of reasons) assert.deepEqual(sharedNamesIn(reason), [], reason);
  });

  it('the annual report agent keeps its own names for the same shared tools', () => {
    assert.equal(offeredName('set_required', CAPITAL_TOOLS), 'decide_if_document_type_is_required');
    assert.equal(offeredName('add_instance', CAPITAL_TOOLS), 'add_required_document_to_client_list');
    assert.equal(offeredName('set_required'), 'set_required');
  });
});
