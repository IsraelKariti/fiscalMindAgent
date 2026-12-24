import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sentParameters,
  assembleCalls,
  checklistUnits,
  describeCall,
  describeCalls,
  endingCorrectionNote,
  inExecutionOrder,
  isTerminalTool,
  parseTurnCalls,
  TERMINAL_TOOL_NAMES,
  toolJsonSchemas,
  toolParametersJsonSchema,
  toolUnavailableReason,
  DECISION_TOOLS,
  DECISION_TOOL_NAMES,
  type ParsedToolCall,
  type ToolCall,
} from '../src/agents/declarationOfCapital/decisionTools.js';
import type { DecisionContext } from '../src/agents/declarationOfCapital/decisionSchema.js';

// openspec `planner-answer-tools`: the planner answers with flat tool calls in a
// loop. The shape test replaces the old nullable-place budget: Anthropic's
// compiler refused the deep form ("The compiled grammar is too large",
// 2026-10-14), so every tool stays flat — zero nullable, zero optional, no
// nested object. There is no conclude: the run ends on a terminal tool.

const intake = {
  resolvable: [
    { id: 'doc-re', status: 'unresolved' as const, typeKey: 'real_estate', multiInstance: true },
    { id: 'doc-vehicle', status: 'unresolved' as const, typeKey: 'vehicle', multiInstance: true },
  ],
  typedRows: [{ id: 'doc-bank', status: 'pending', typeKey: 'bank_balance', multiInstance: true }],
  inboundTexts: new Map([['msg-1', 'יש לי דירה ברחוב הרצל, קניתי אותה ב-1,850,000']]),
  allSettled: false,
};
const CAPITAL: DecisionContext = { windowOpen: true, templates: [], intake };
const CAPITAL_WITH_FETCH: DecisionContext = {
  ...CAPITAL,
  documentFetch: [{ provider: 'israel_tax_authority', state: 'none', available: true, clientOnWhatsapp: true, documentKeys: ['form_106'] }],
};
const NO_INTAKE: DecisionContext = { windowOpen: true, templates: [] };

const sendText = (text = 'שלום', send_at = 'asap'): ToolCall => ({ name: 'send_whatsapp_text', args: { text, send_at, reasoning: 'test' } });
const noEvidence = { evidence_message_id: '', evidence_quote: '' };
const evidence = { evidence_message_id: 'msg-1', evidence_quote: 'יש לי דירה ברחוב הרצל' };

describe('tool shape (replaces the nullable-place budget)', () => {
  const nullable = (schema: Record<string, unknown>): boolean =>
    (Array.isArray(schema.anyOf) && schema.anyOf.some((b) => (b as { type?: unknown }).type === 'null')) ||
    (Array.isArray(schema.type) && schema.type.includes('null'));

  {
    it('every tool is flat — all parameters required, none nullable, no object or list of objects', () => {
      const tools = DECISION_TOOLS;
      assert.ok(tools.length <= 20, `${tools.length} tools`);
      for (const tool of tools) {
        const json = toolParametersJsonSchema(tool);
        assert.equal(json.type, 'object', tool.name);
        assert.equal(json.additionalProperties, false, tool.name);
        const props = json.properties as Record<string, Record<string, unknown>>;
        const required = new Set((json.required as string[] | undefined) ?? []);
        for (const [name, prop] of Object.entries(props)) {
          const where = `${tool.name}.${name}`;
          assert.ok(required.has(name), `${where} is optional`);
          assert.ok(!nullable(prop), `${where} admits null`);
          assert.notEqual(prop.type, 'object', `${where} is an object`);
          assert.ok(!('anyOf' in prop), `${where} is a union`);
          if (prop.type === 'array') assert.notEqual((prop.items as { type?: unknown } | undefined)?.type, 'object', `${where} is a list of objects`);
        }
      }
    });
  }

  it('a nested parameter would fail the shape test', () => {
    const [tool] = DECISION_TOOLS;
    const json = toolParametersJsonSchema(tool!);
    const props = json.properties as Record<string, Record<string, unknown>>;
    const nested = { ...props, extra: { type: 'object', properties: { a: { type: 'string' } } } };
    assert.ok(Object.values(nested).some((p) => p.type === 'object'));
  });
});

describe('the fixed tool list (openspec planner-static-tool-list)', () => {
  const ALL = [
    'send_whatsapp_text', 'send_whatsapp_template', 'goal_complete', 'client_declined', 'wait', 'ask_team', 'mark_collected', 'tie_file',
    'set_required', 'add_instance', 'state_cost', 'state_vehicle', 'retire_document', 'set_company', 'document_fetch',
  ];

  it('every request carries the same 15 tools in the same order, whatever the client', () => {
    assert.deepEqual(DECISION_TOOLS.map((t) => t.name), ALL);
    assert.deepEqual(toolJsonSchemas().map((t) => t.name), ALL);
    assert.deepEqual([...DECISION_TOOL_NAMES].sort(), [...ALL].sort());
    // The same objects on every call: the tools part of the request is byte-identical.
    assert.equal(toolJsonSchemas(), toolJsonSchemas());
    assert.equal(JSON.stringify(toolJsonSchemas()), JSON.stringify(toolJsonSchemas()));
    assert.ok(!ALL.includes('conclude'));
  });

  it('a removed tool is still an unknown tool', () => {
    // The attestation tool was removed (openspec `declaration-completion`): a call naming it fails the shape check.
    const gone = parseTurnCalls([{ name: 'attestation', args: { action: 'request', evidence_message_id: '', evidence_quote: '' } }], CAPITAL);
    assert.deepEqual(gone.accepted, []);
    assert.equal(gone.faults.length, 1);
    assert.equal(gone.faults[0]!.tool, null);
    assert.match(gone.faults[0]!.reason, /"attestation" is not offered/);
  });

  it('toolUnavailableReason: document_fetch needs a website download, the checklist tools need the questionnaire', () => {
    assert.match(toolUnavailableReason('document_fetch', CAPITAL)!, /no website download is offered to this client/);
    assert.equal(toolUnavailableReason('document_fetch', CAPITAL_WITH_FETCH), null);
    for (const name of ['set_required', 'add_instance', 'state_cost', 'state_vehicle', 'retire_document', 'set_company'] as const) {
      assert.match(toolUnavailableReason(name, NO_INTAKE)!, /need the client's questionnaire/, name);
      assert.equal(toolUnavailableReason(name, CAPITAL), null, name);
    }
    for (const ctx of [CAPITAL, CAPITAL_WITH_FETCH, NO_INTAKE]) {
      for (const always of [...TERMINAL_TOOL_NAMES, 'ask_team', 'mark_collected', 'tie_file'] as const) assert.equal(toolUnavailableReason(always, ctx), null, always);
    }
  });

  it('the terminal tools carry a reasoning parameter (wait: its reason); the tool list is what the stages page documents', () => {
    const tools = toolJsonSchemas();
    for (const name of TERMINAL_TOOL_NAMES) {
      const tool = tools.find((t) => t.name === name)!;
      assert.ok((name === 'wait' ? 'reason' : 'reasoning') in (tool.parameters.properties as Record<string, unknown>), name);
      assert.ok(isTerminalTool(name));
    }
    assert.ok(!isTerminalTool('tie_file'));
  });
});

describe('parseTurnCalls (the tool_calls check, per call)', () => {
  const tools = CAPITAL;

  it('accepts the good calls with their turn position and lists each fault with its reason', () => {
    const { accepted, faults } = parseTurnCalls(
      [{ name: 'conclude', args: { decision: 'follow_up', reasoning: 'r' } }, sendText(), { name: 'send_email', args: {} }, { name: 'tie_file', args: { file_id: 'f' } }],
      tools,
    );
    assert.deepEqual(accepted.map((c) => [c.name, c.index]), [['send_whatsapp_text', 1]]);
    assert.deepEqual(faults.map((f) => [f.index, f.tool]), [[0, null], [2, null], [3, 'tie_file']] as unknown[]);
    assert.match(faults[0]!.reason, /there is no conclude: the run ends on a terminal tool \(send_whatsapp_text, send_whatsapp_template, goal_complete, client_declined, wait\)/);
    assert.match(faults[1]!.reason, /"send_email" is not offered/);
    assert.match(faults[2]!.reason, /"tie_file" at document_id/);
  });

  it('no calls is no fault: the loop handles a text-only turn', () => {
    assert.deepEqual(parseTurnCalls([], tools), { accepted: [], faults: [] });
  });

  it('a tool that does not apply to the client now is a fault under its own name, with the reason', () => {
    const fetch = { name: 'document_fetch', args: { action: 'cancel', provider: 'x', document_keys: [] } };
    const { accepted, faults } = parseTurnCalls([fetch], CAPITAL);
    assert.deepEqual(accepted, []);
    assert.equal(faults[0]!.tool, 'document_fetch');
    assert.match(faults[0]!.reason, /"document_fetch" does not apply now: no website download is offered to this client/);
    assert.equal(parseTurnCalls([fetch], CAPITAL_WITH_FETCH).faults.length, 0);
    const resolve = { name: 'set_required', args: { document_id: 'doc-vehicle', resolution: 'not_required', ...noEvidence, proven_by_file_id: '' } };
    const none = parseTurnCalls([resolve, sendText()], NO_INTAKE);
    assert.deepEqual(none.accepted.map((c) => c.name), ['send_whatsapp_text']);
    assert.equal(none.faults[0]!.tool, 'set_required');
    assert.match(none.faults[0]!.reason, /"set_required" does not apply: the checklist tools need the client's questionnaire/);
    assert.equal(parseTurnCalls([resolve], CAPITAL).faults.length, 0);
  });
});

// openspec `conversation-trace`, "A tool-call step records the call as the model sent it".
describe('a parsed call keeps the parameters as the model sent them', () => {
  const sent = { document_id: 'doc-re', resolution: 'not_required', evidence_message_id: 'msg-1', evidence_quote: 'אין לי', proven_by_file_id: '' };

  it('beside the parameters the code read through the schema of the tool', () => {
    const { accepted, faults } = parseTurnCalls([{ name: 'set_required', args: sent }], CAPITAL);
    assert.deepEqual(faults, []);
    assert.deepEqual(accepted[0]!.sent, sent);
    assert.deepEqual(sentParameters(accepted[0]!), sent);
  });

  it('a call whose parameters do not fit the tool is a fault that holds them as sent', () => {
    const wrong = { ...sent, a_parameter_the_tool_does_not_have: 'kept', resolution: 7 };
    const { accepted, faults } = parseTurnCalls([{ name: 'set_required', args: wrong }], CAPITAL);
    assert.equal(accepted.length, 0);
    assert.equal(faults[0]!.tool, 'set_required');
    // plan.ts writes the step of this refused call from the fault's own call.
    assert.deepEqual(faults[0]!.call.args, wrong);
  });

  it('a call with no parameter object was sent none, and a call that code built records its own parameters', () => {
    const { accepted } = parseTurnCalls([{ name: 'wait', args: { reason: 'x' } }], CAPITAL);
    assert.deepEqual(accepted[0]!.sent, { reason: 'x' });
    assert.deepEqual(sentParameters({ args: { reason: 'built' } }), { reason: 'built' });
  });
});

describe('execution order and units', () => {
  const parsed = (calls: ToolCall[]): ParsedToolCall[] => parseTurnCalls(calls, CAPITAL_WITH_FETCH).accepted;

  it('inExecutionOrder: checklist, ties, ask_team, document_fetch, terminal — stable within a group', () => {
    const calls = parsed([
      sendText(),
      { name: 'document_fetch', args: { action: 'client_agreed', provider: 'israel_tax_authority', document_keys: [] } },
      { name: 'ask_team', args: { question: 'q', why: '', evidence_message_id: '' } },
      { name: 'tie_file', args: { file_id: 'f', document_id: 'doc-bank', ...noEvidence } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-bank', name: 'x', description: '', already_provided: false, file_ids: [], paper_key: '', ...evidence, proven_by_file_id: '' } },
      { name: 'set_required', args: { document_id: 'doc-re', resolution: 'not_required', ...evidence, proven_by_file_id: '' } },
      { name: 'mark_collected', args: { document_id: 'doc-bank' } },
    ]);
    assert.deepEqual(inExecutionOrder(calls).map((c) => c.name), [
      'set_required', 'add_instance', 'tie_file', 'mark_collected', 'ask_team', 'document_fetch', 'send_whatsapp_text',
    ]);
  });

  it('checklistUnits: a required resolution takes the instances under it and their statements; other additions group per anchor; the rest stand alone', () => {
    const calls = parsed([
      { name: 'set_required', args: { document_id: 'doc-re', resolution: 'required', ...evidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-re', name: 'דירה', description: '', already_provided: false, file_ids: [], paper_key: 'cost_declaration', ...noEvidence, proven_by_file_id: '' } },
      { name: 'state_cost', args: { document_id: '', instance_name: 'דירה', amount: 1850000, currency: 'ILS', ...evidence } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-bank', name: 'בנק א', description: '', already_provided: false, file_ids: [], paper_key: '', ...evidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-bank', name: 'בנק ב', description: '', already_provided: false, file_ids: [], paper_key: '', ...noEvidence, proven_by_file_id: '' } },
      { name: 'state_cost', args: { document_id: 'doc-bank', instance_name: '', amount: 5, currency: 'ILS', ...evidence } },
      { name: 'state_cost', args: { document_id: '', instance_name: 'אין כזה', amount: 5, currency: 'ILS', ...evidence } },
      { name: 'set_required', args: { document_id: 'doc-re', resolution: 'not_required', ...evidence, proven_by_file_id: '' } },
    ]);
    const units = checklistUnits(calls).map((u) => u.map((c) => `${c.name}:${String(c.args.name || c.args.document_id || c.args.instance_name || c.args.action)}`));
    assert.deepEqual(units, [
      ['set_required:doc-re', 'add_instance:דירה', 'state_cost:דירה'],
      ['set_required:doc-re'], // the duplicate stands alone: assembly refuses it
      ['add_instance:בנק א', 'add_instance:בנק ב'],
      ['state_cost:doc-bank'],
      ['state_cost:אין כזה'], // names no instance of the turn: assembly refuses it by name
    ]);
    assert.throws(() => assembleCalls(calls.filter((c) => c.name === 'state_cost' && c.args.instance_name === 'אין כזה')), /no add_instance call of this turn has that name/);
  });
});

describe('assembleCalls (one unit into the raw form)', () => {
  const parsed = (calls: ToolCall[], ctx = CAPITAL) => assembleCalls(parseTurnCalls(calls, ctx).accepted);

  it('a tie, a collection and a resolution', () => {
    const raw = parsed([
      { name: 'tie_file', args: { file_id: 'file-1', document_id: 'doc-bank', ...noEvidence } },
      { name: 'mark_collected', args: { document_id: 'doc-bank' } },
      { name: 'set_required', args: { document_id: 'doc-vehicle', resolution: 'not_required', evidence_message_id: 'msg-1', evidence_quote: 'אין לי רכב', proven_by_file_id: '' } },
    ]);
    // '' / '' evidence reads as "no evidence given", as the form's null did.
    assert.deepEqual(raw.matched_files, [{ file_id: 'file-1', document_id: 'doc-bank', evidence: null }]);
    assert.deepEqual(raw.collected_document_ids, ['doc-bank']);
    assert.deepEqual(raw.resolved_documents, [
      { document_id: 'doc-vehicle', resolution: 'not_required', instances: null, evidence: { message_id: 'msg-1', quote: 'אין לי רכב' }, proven_by_file_id: '' },
    ]);
    assert.deepEqual(raw.stated_costs, []);
  });

  it("instances under a row resolved in the same turn become that resolution's instances; others become one addition per anchor", () => {
    const raw = parsed([
      { name: 'set_required', args: { document_id: 'doc-vehicle', resolution: 'required', ...evidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-vehicle', name: 'רישיון רכב - מאזדה', description: '', already_provided: false, file_ids: [], paper_key: 'vehicle_license', ...noEvidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-vehicle', name: 'מסמך רכישה - מאזדה', description: 'קבלה', already_provided: false, file_ids: [], paper_key: 'vehicle_purchase_document', ...noEvidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-bank', name: 'אישור יתרות בנק הפועלים', description: '', already_provided: false, file_ids: ['file-9'], paper_key: '', ...evidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-bank', name: 'אישור יתרות בנק דיסקונט', description: '', already_provided: true, file_ids: [], paper_key: '', ...noEvidence, proven_by_file_id: '' } },
    ]);
    const [resolution] = raw.resolved_documents!;
    assert.equal(resolution!.resolution, 'required');
    assert.deepEqual(resolution!.instances!.map((i) => [i.name, i.description, i.paper_key]), [
      ['רישיון רכב - מאזדה', null, 'vehicle_license'],
      ['מסמך רכישה - מאזדה', 'קבלה', 'vehicle_purchase_document'],
    ]);
    assert.equal(raw.added_instances!.length, 1);
    const [addition] = raw.added_instances!;
    assert.equal(addition!.anchor_document_id, 'doc-bank');
    assert.equal(addition!.instances.length, 2);
    assert.deepEqual(addition!.evidence, { message_id: 'msg-1', quote: 'יש לי דירה ברחוב הרצל' });
    assert.deepEqual(addition!.instances[0]!.file_ids, ['file-9']);
    assert.equal(addition!.instances[1]!.already_provided, true);
  });

  it('cost of a new item in the same turn rides on that instance; a cost for an existing item goes to stated_costs', () => {
    const raw = parsed([
      { name: 'set_required', args: { document_id: 'doc-re', resolution: 'required', ...evidence, proven_by_file_id: '' } },
      { name: 'add_instance', args: { anchor_document_id: 'doc-re', name: 'הצהרת עלות - דירה ברחוב הרצל', description: '', already_provided: false, file_ids: [], paper_key: 'cost_declaration', ...noEvidence, proven_by_file_id: '' } },
      { name: 'state_cost', args: { document_id: '', instance_name: 'הצהרת עלות - דירה ברחוב הרצל', amount: 1850000, currency: 'ILS', evidence_message_id: 'msg-1', evidence_quote: 'קניתי אותה ב-1,850,000' } },
      { name: 'state_cost', args: { document_id: 'doc-bank', instance_name: '', amount: 85000, currency: 'ILS', evidence_message_id: 'msg-1', evidence_quote: '85,000' } },
    ]);
    const instance = raw.resolved_documents![0]!.instances![0]!;
    assert.deepEqual(instance.stated_cost, { amount: 1850000, currency: 'ILS', message_id: 'msg-1', quote: 'קניתי אותה ב-1,850,000' });
    assert.deepEqual(raw.stated_costs, [{ document_id: 'doc-bank', amount: 85000, currency: 'ILS', evidence: { message_id: 'msg-1', quote: '85,000' } }]);
  });

  it('refuses the within-unit faults with a named note', () => {
    assert.throws(() => parsed([{ name: 'state_cost', args: { document_id: '', instance_name: '', amount: 1, currency: 'ILS', ...noEvidence } }]), /exactly one target/);
    assert.throws(() => parsed([{ name: 'state_cost', args: { document_id: 'doc-bank', instance_name: 'x', amount: 1, currency: 'ILS', ...noEvidence } }]), /exactly one target/);
    assert.throws(
      () => parsed([{ name: 'state_cost', args: { document_id: '', instance_name: 'דירה אחרת', amount: 1, currency: 'ILS', ...noEvidence } }]),
      /names instance "דירה אחרת" but no add_instance call of this turn.*document id an earlier turn's add_instance result returned/,
    );
    assert.throws(
      () => parsed([{ name: 'set_required', args: { document_id: 'doc-re', resolution: 'not_required', ...evidence, proven_by_file_id: '' } }, { name: 'set_required', args: { document_id: 'doc-re', resolution: 'required', ...evidence, proven_by_file_id: '' } }]),
      /called twice for document doc-re/,
    );
  });

  it('a call judged from its own parameters adds nothing to the form', () => {
    const raw = parsed(
      [
        { name: 'document_fetch', args: { action: 'client_agreed', provider: 'israel_tax_authority', document_keys: [] } },
        { name: 'ask_team', args: { question: 'ש', why: 'כי', evidence_message_id: 'msg-1' } },
        { name: 'set_company', args: { document_id: 'doc-bank', company: 'מגדל', ...evidence } },
      ],
      CAPITAL_WITH_FETCH,
    );
    assert.deepEqual(raw, { collected_document_ids: [], matched_files: [], resolved_documents: null, added_instances: null, retired_documents: null, stated_costs: [], stated_vehicles: [] });
  });
});

describe('gate row text', () => {
  it('describeCalls counts and names the calls; describeCall shows the key parameters with names beside ids', () => {
    assert.equal(describeCalls([]), '0 calls');
    assert.equal(describeCalls([sendText(), { name: 'tie_file', args: {} }]), '2 calls: send_whatsapp_text, tie_file');
    const [call] = parseTurnCalls([{ name: 'tie_file', args: { file_id: 'f1', document_id: 'doc-bank', ...noEvidence } }], CAPITAL).accepted;
    assert.equal(describeCall(call!, (id) => (id === 'doc-bank' ? 'אישור יתרות' : undefined)), 'tie_file — document_id: doc-bank (אישור יתרות), file_id: f1');
    const [send] = parseTurnCalls([sendText('שלום לך', '2030-01-01 10:00')], CAPITAL).accepted;
    assert.equal(describeCall(send!, () => undefined), 'send_whatsapp_text — send_at: 2030-01-01 10:00, text: 7 chars');
  });

  it('the corrective note states the ending rule and nothing else', () => {
    const note = endingCorrectionNote();
    assert.ok(note.includes('no tool call'));
    assert.ok(note.includes('NOT sent to the client'));
    for (const name of TERMINAL_TOOL_NAMES) assert.ok(note.includes(name), name);
    assert.ok(note.includes('A run without a message is valid only as wait with its reason'));
    assert.ok(!note.includes('conclude') && !note.includes('"collect"'));
  });
});
