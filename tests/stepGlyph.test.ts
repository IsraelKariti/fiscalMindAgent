import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ANNUAL_REPORT_TOOL_STEPS, isPlannerToolStep, PLANNER_TOOL_STEP_LABELS, stepGlyph } from '../web/src/components/stepGlyph.js';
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
