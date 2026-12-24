import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ANNUAL_REPORT_TOOL_STEPS, isPlannerToolStep, PLANNER_TOOL_STEP_LABELS, stepGlyph, stepKind, toolRefusalOf } from '../web/src/components/stepGlyph.js';
import { stepSummaryOf } from '../web/src/components/stepSummary.js';
import { ANNUAL_REPORT_TOOL_NAMES } from '../src/agents/annualReport/tools/names.js';
import { ALL_TOOL_NAMES } from '../src/agents/declarationOfCapital/decisionTools.js';
import type { AuditAction } from '../src/audit/audit.js';

// openspec `conversation-trace`: a tool-call step shows a tool, a check a shield, a code-only step a gear.
test('tool-call steps get the tool icon; checks the shield; code-only and legacy apply rows the gear', () => {
  assert.equal(stepGlyph({ action: 'validate_message', severity: 'info' }), '🛡️');
  assert.equal(stepGlyph({ action: 'document.collected', severity: 'info' }), '🛡️');
  for (const tool of ['tie_file', 'mark_collected', 'conclude', 'send_whatsapp_text', 'set_required']) {
    assert.equal(stepGlyph({ action: tool, severity: 'info' }), '🛠️', tool);
    assert.equal(isPlannerToolStep(tool), true);
  }
  assert.equal(stepGlyph({ action: 'send_closing', severity: 'info' }), '⚙️');
  assert.equal(stepGlyph({ action: 'apply_collections', severity: 'info' }), '⚙️');
  assert.equal(stepGlyph({ action: 'send_reply', severity: 'info' }), '⚙️');
  assert.equal(stepGlyph({ action: 'withhold_reply', severity: 'info' }), '⚙️');
  for (const step of ['record_tapped_answer', 'send_questionnaire_message', 'approve_questionnaire']) assert.equal(stepGlyph({ action: step, severity: 'info' }), '⚙️', step);
  assert.equal(isPlannerToolStep('apply_collections'), false);
});

// The tooltip of the icon: a check and a recorded event share the shield, and the kind tells them apart.
test('stepKind: a tool call, a check, a recorded event, a code action, an email, a critical row', () => {
  assert.equal(stepKind({ action: 'set_required', severity: 'info', detail: { tool: 'set_required', turn: 1 } }), 'tool_call');
  assert.equal(stepKind({ action: 'conclude', severity: 'info' }), 'tool_call');
  assert.equal(stepKind({ action: 'validate_message', severity: 'warning', detail: { result: false } }), 'check');
  assert.equal(stepKind({ action: 'validate_message_judge', severity: 'info', detail: { result: true } }), 'check');
  assert.equal(stepKind({ action: 'injection_detection_regex', severity: 'info', detail: { result: true } }), 'check');
  // A check row whose detail was not loaded is still a check, by its name.
  assert.equal(stepKind({ action: 'verify_extraction', severity: 'info' }), 'check');
  assert.equal(stepKind({ action: 'document.resolved', severity: 'info', detail: {} }), 'event');
  assert.equal(stepKind({ action: 'wa.template_sent', severity: 'info' }), 'event');
  assert.equal(stepKind({ action: 'send_closing', severity: 'info' }), 'code_action');
  assert.equal(stepKind({ action: 'email.accountant_sent', severity: 'info' }, true), 'accountant_email');
  assert.equal(stepKind({ action: 'tie_file', severity: 'critical' }), 'critical');
  // The icon is the icon of the kind: a check and an event keep the shield.
  assert.equal(stepGlyph({ action: 'document.resolved', severity: 'info' }), stepGlyph({ action: 'validate_message', severity: 'info' }));
});

// A tool call the code refused gets a red "refused" pill on its trace row, and the reason without the prefix.
test('toolRefusalOf: the reason of a refused tool call, null for a call that ran and for other rows', () => {
  const refused = { tool: 'set_required', applied: false, refused: true, refusal: 'required resolution needs at least one instance', reason: 'refused: required resolution needs at least one instance' };
  assert.equal(toolRefusalOf({ action: 'set_required', detail: refused }), 'required resolution needs at least one instance');
  // An older row without the bare text: the prefix of the reason is cut.
  assert.equal(toolRefusalOf({ action: 'tie_file', detail: { refused: true, reason: 'refused: the papers differ' } }), 'the papers differ');
  assert.equal(toolRefusalOf({ action: 'set_required', detail: { tool: 'set_required', applied: true } }), null);
  assert.equal(toolRefusalOf({ action: 'conclude' }), null);
  // A check row is not a tool call: its own result badge says it failed.
  assert.equal(toolRefusalOf({ action: 'validate_message', detail: { result: false, refused: true } }), null);
});

test('a critical row and an accountant email keep their own marks', () => {
  assert.equal(stepGlyph({ action: 'tie_file', severity: 'critical' }), '⛔');
  assert.equal(stepGlyph({ action: 'email.accountant_sent', severity: 'info' }, true), '✉️');
});

// openspec `annual-report-planner-tools`: the annual report agent writes its steps under its own tool names; the old rows keep the shared ones.
test('every tool name of both agent types has an action type, a label, the tool icon and a summary', () => {
  const ownNames = Object.keys(ANNUAL_REPORT_TOOL_NAMES) as (keyof typeof ANNUAL_REPORT_TOOL_NAMES)[];
  // Typed as AuditAction: a tool name the trace does not know fails the type check.
  const names: AuditAction[] = [...ALL_TOOL_NAMES, ...ownNames];
  for (const name of names) {
    assert.equal(typeof PLANNER_TOOL_STEP_LABELS[name], 'string', name);
    assert.equal(stepGlyph({ action: name, severity: 'info' }), '🛠️', name);
    assert.deepEqual(stepSummaryOf(name, { tool: name, applied: true }).map((row) => row.key), ['applied'], name);
  }
  const shared = new Set<string>(ALL_TOOL_NAMES);
  assert.deepEqual([...ANNUAL_REPORT_TOOL_STEPS].sort(), ownNames.filter((name) => !shared.has(name)).sort());
});
