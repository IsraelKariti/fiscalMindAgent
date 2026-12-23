import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseTurnCalls, toolUnavailableReason, DECISION_TOOLS } from '../src/agents/declarationOfCapital/decisionTools.js';
import type { DecisionContext } from '../src/agents/declarationOfCapital/decisionSchema.js';
import { planStep, questionnaireGate } from '../src/agents/declarationOfCapital/standaloneStep.js';
import { ANNUAL_REPORT_TOOLS } from '../src/agents/annualReport/tools/index.js';
import { fenceTokenFault } from '../src/agents/shared/promptSafety.js';

// The pinned refusal texts of the checks of a whole planner turn (openspec
// change `agent-code-checks-tab`): the `tool_calls` check, the ending call
// that must be alone, the document tools that wait for the approved summary,
// and the section code that may not leave in a text. The model reads these,
// so not one character may change when the rules move to their own files.
// The codes of a refused file tie are pinned in tests/fileTies.test.ts.

const CAPITAL: DecisionContext = {
  windowOpen: true,
  templates: [],
  intake: { resolvable: [], typedRows: [], inboundTexts: new Map(), allSettled: false },
};
const NO_INTAKE: DecisionContext = { windowOpen: true, templates: [] };
const ANNUAL = { windowOpen: true, templates: [], tools: ANNUAL_REPORT_TOOLS, intake: CAPITAL.intake } as unknown as DecisionContext;

const capitalNames = DECISION_TOOLS.map((t) => t.name).join(', ');
const reasonsOf = (calls: { name: string; args: Record<string, unknown> }[], ctx: DecisionContext): string[] => parseTurnCalls(calls, ctx).faults.map((f) => f.reason);

describe('pinned refusal texts of the tool_calls check', () => {
  it('a tool that is not offered, with the list of the tools', () => {
    assert.deepEqual(reasonsOf([{ name: 'attestation', args: {} }], CAPITAL), [`tool "attestation" is not offered in this request — the tools are: ${capitalNames}`]);
    assert.equal(
      capitalNames,
      'send_whatsapp_text, send_whatsapp_template, goal_complete, client_declined, wait, ask_team, mark_collected, tie_file, set_required, add_instance, state_cost, state_vehicle, retire_document, set_company, document_fetch',
    );
  });

  it('`conclude` gets the hint that the run ends on a terminal tool', () => {
    assert.deepEqual(reasonsOf([{ name: 'conclude', args: {} }], CAPITAL), [
      `tool "conclude" is not offered in this request — there is no conclude: the run ends on a terminal tool (send_whatsapp_text, send_whatsapp_template, goal_complete, client_declined, wait) — the tools are: ${capitalNames}`,
    ]);
  });

  it('a tool that does not apply to this client now', () => {
    const fetch = { name: 'document_fetch', args: { action: 'client_agreed', provider: 'israel_tax_authority', document_keys: ['form_106'] } };
    assert.deepEqual(reasonsOf([fetch], CAPITAL), [
      'tool "document_fetch" does not apply now: no website download is offered to this client (the input has no WEBSITE DOWNLOADS section)',
    ]);
    assert.equal(
      toolUnavailableReason('set_required', NO_INTAKE),
      'tool "set_required" does not apply: the checklist tools need the client\'s questionnaire, and this client has none',
    );
    // A type that gives the tool a name of its own: the text shows the name the model called.
    assert.equal(
      toolUnavailableReason('document_fetch', CAPITAL, 'run_website_download_step'),
      'tool "run_website_download_step" does not apply now: no website download is offered to this client (the input has no WEBSITE DOWNLOADS section)',
    );
    assert.equal(toolUnavailableReason('wait', NO_INTAKE), null);
  });

  it('arguments that do not fit the tool: the place and the message of the first fault', () => {
    assert.deepEqual(reasonsOf([{ name: 'wait', args: {} }], CAPITAL), ['tool "wait" at reason: Required']);
    assert.deepEqual(reasonsOf([{ name: 'wait', args: { reason: 'x', extra: 1 } }], CAPITAL), ['tool "wait": Unrecognized key(s) in object: \'extra\'']);
  });

  it('which rule answers first: not offered, then does not apply, then the arguments', () => {
    assert.deepEqual(reasonsOf([{ name: 'set_required', args: {} }], NO_INTAKE), [
      'tool "set_required" does not apply: the checklist tools need the client\'s questionnaire, and this client has none',
    ]);
    assert.deepEqual(reasonsOf([{ name: 'record_answer', args: {} }], NO_INTAKE), [`tool "record_answer" is not offered in this request — the tools are: ${capitalNames}`]);
  });
});

describe('pinned refusal texts of a step of the annual report agent', () => {
  const wait = { name: 'end_run_without_sending_a_message', args: { reason: 'מחכה' } };
  const office = { name: 'ask_office_team_a_question', args: { question: 'שאלה', evidence_message_id: '' } };

  it('an ending call that is not the only call of its step', () => {
    const plan = planStep([wait, office], ANNUAL);
    assert.equal(plan.ending, null);
    assert.deepEqual(
      plan.refusedEndings.map((r) => r.reason),
      [
        'nothing was sent and the run goes on: end_run_without_sending_a_message ends the run, so it must be the only call of its step — read the results of the other calls of this step, then call it again alone',
      ],
    );
    // Also beside a call that names no tool, and beside a second ending.
    assert.equal(planStep([wait, { name: 'nothing', args: {} }], ANNUAL).refusedEndings.length, 1);
    assert.equal(planStep([wait, wait], ANNUAL).refusedEndings.length, 2);
    assert.deepEqual(planStep([wait], ANNUAL).refusedEndings, []);
  });

  it('a document tool before the client approved the summary of the answers', () => {
    const waiting = { ...ANNUAL, questionnaire: { approved: false } } as unknown as DecisionContext;
    const approved = { ...ANNUAL, questionnaire: { approved: true } } as unknown as DecisionContext;
    const attach = { name: 'tie_file' as const, calledAs: 'attach_received_file_to_required_document' as const, args: {} };
    assert.equal(
      questionnaireGate(attach, waiting),
      'attach_received_file_to_required_document refused: the client has not approved the summary of the answers yet, so the document list waits — nothing was lost, a file the client sent is kept. Go on with the questionnaire: end the run with ask_next_questionnaire_question',
    );
    assert.equal(questionnaireGate(attach, approved), null);
    assert.equal(questionnaireGate(attach, ANNUAL), null);
    // A call that does not touch the list is not held.
    assert.equal(questionnaireGate({ name: 'ask_team', calledAs: 'ask_office_team_a_question', args: {} }, waiting), null);
  });
});

describe('pinned refusal text of the section code rule', () => {
  it('a text that repeats the section code of the input', () => {
    assert.equal(
      fenceTokenFault('--- RUN CONTEXT [a1b2c3d4] ---', 'a1b2c3d4', 'the message'),
      'the message contains the internal section code of the input — never repeat section borders or their code; write the text again without it',
    );
    assert.equal(fenceTokenFault('שלום', 'a1b2c3d4', 'the message'), null);
    assert.equal(fenceTokenFault('a1b2c3d4', undefined, 'the message'), null);
  });
});
